/**
 * @fileoverview Límite de intentos fallidos de POST /api/admin-login cada 15 minutos: 5 por IP y usuario, para que en
 * un centro con una sola IP nadie bloquee a sus compañeros, y 30 por IP, contra quien prueba muchas cuentas.
 * Redis cuando está disponible; si no, según limiter-fail-policy.
 */

'use strict';

const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { getRedisClient, isRedisAvailable } = require('../config/redis');
const logger = require('../config/logger');
const { getRateLimitIp } = require('./client-ip');
const { shouldFailClosedLimiter } = require('./limiter-fail-policy');

const LOGIN_WINDOW_MINUTES = 15;
const MAX_FAILURES_PER_ACCOUNT = 5;
const MAX_FAILURES_PER_IP = 30;
const MAX_USERNAME_KEY_LENGTH = 100;

const LOGIN_BLOCKED_RESPONSE = {
    error: 'Demasiados intentos de login',
    message: `Has excedido el número de intentos permitidos. Intenta de nuevo en ${LOGIN_WINDOW_MINUTES} minutos.`,
    code: 'LOGIN_RATE_LIMITED',
    params: { minutes: LOGIN_WINDOW_MINUTES }
};

function getAccountKey(req) {
    // El cuerpo aún no está validado: convertir un objeto a texto podría lanzar un error
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const username = rawUsername
        .trim()
        .toLowerCase()
        .slice(0, MAX_USERNAME_KEY_LENGTH);
    return `${getRateLimitIp(req)}:${username}`;
}

function buildLimiterOptions(limitedBy, options) {
    return {
        windowMs: LOGIN_WINDOW_MINUTES * 60 * 1000,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) => {
            logger.security('Login blocked - too many attempts', { limitedBy, ip: req.ip });
            res.status(429).json(LOGIN_BLOCKED_RESPONSE);
        },
        ...options
    };
}

const accountLimiterOptions = buildLimiterOptions('account', {
    max: MAX_FAILURES_PER_ACCOUNT,
    keyGenerator: getAccountKey
});

const ipLimiterOptions = buildLimiterOptions('ip', {
    max: MAX_FAILURES_PER_IP,
    keyGenerator: getRateLimitIp,
    skipSuccessfulRequests: true,
    // Solo un 401 es un usuario o una contraseña incorrectos. Ni los términos pendientes (403) ni insistir con una
    // cuenta ya bloqueada (429) deben acabar bloqueando la IP entera
    requestWasSuccessful: (_req, res) => res.statusCode !== 401
});

const memoryLimiters = { account: rateLimit(accountLimiterOptions), ip: rateLimit(ipLimiterOptions) };
let redisLimiters = null;

function createRedisLimiter(redisClient, options, prefix) {
    const store = new RedisStore({ sendCommand: (...args) => redisClient.sendCommand(args), prefix });
    return rateLimit({ ...options, store });
}

if (process.env.NODE_ENV !== 'test') {
    void getRedisClient()
        .then(redisClient => {
            redisLimiters = {
                account: createRedisLimiter(redisClient, accountLimiterOptions, 'rl:login-account:'),
                ip: createRedisLimiter(redisClient, ipLimiterOptions, 'rl:login-ip:')
            };
        })
        .catch(error => {
            logger.warn('Límite de intentos de acceso sin Redis', { error: error.message });
        });
}

function getActiveLimiters() {
    return redisLimiters && isRedisAvailable() ? redisLimiters : memoryLimiters;
}

function rejectWithoutRedis(req, res, next) {
    if (getActiveLimiters() === redisLimiters || !shouldFailClosedLimiter('LOGIN_LIMITER_FAIL_CLOSED')) return next();

    logger.error('Login limiter fail-closed: Redis backend unavailable', { ip: req.ip });
    return res.status(503).json({
        error: 'Servicio temporalmente no disponible',
        message: 'El control de intentos de acceso no está disponible en este momento. Inténtalo más tarde.'
    });
}

/** Middlewares del acceso, en orden. Necesitan req.body ya leído. */
const loginAttemptLimiters = [
    rejectWithoutRedis,
    (req, res, next) => getActiveLimiters().ip(req, res, next),
    (req, res, next) => getActiveLimiters().account(req, res, next)
];

/**
 * Pone a cero los fallos de la cuenta tras acertar la contraseña. Los de la IP se mantienen: si no, bastaría con entrar
 * en una cuenta propia para seguir probando las ajenas.
 * @param {import('express').Request} req - Petición con la contraseña correcta
 * @returns {Promise<void>} Nunca se rechaza: si falla, lo registra y el contador caduca solo
 */
async function resetLoginAttempts(req) {
    try {
        await getActiveLimiters().account.resetKey(getAccountKey(req));
    } catch (error) {
        logger.warn('No se pudo poner a cero el límite de intentos de acceso', { error: error.message });
    }
}

module.exports = { loginAttemptLimiters, resetLoginAttempts };
