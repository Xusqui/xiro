/**
 * @fileoverview Límite de intentos de POST /api/launch-unlock (contraseña de lanzamiento): 10 fallos
 * cada 15 minutos por IP y PIN. Los aciertos no cuentan, así un aula detrás de una misma IP no se
 * bloquea al lanzar varios juegos. Redis cuando está disponible; memoria si no.
 */

'use strict';

const rateLimit = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');
const { getRedisClient, isRedisAvailable } = require('../config/redis');
const logger = require('../config/logger');
const { getRateLimitIp } = require('./client-ip');

const LAUNCH_UNLOCK_WINDOW_MINUTES = 15;

const launchUnlockLimiterConfig = {
    windowMs: LAUNCH_UNLOCK_WINDOW_MINUTES * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    message: {
        error: 'Demasiados intentos',
        message: 'Has superado los intentos de contraseña de este juego. Inténtalo de nuevo en 15 minutos.',
        code: 'LAUNCH_UNLOCK_RATE_LIMITED',
        params: { minutes: LAUNCH_UNLOCK_WINDOW_MINUTES }
    },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => {
        // El cuerpo aún no está validado: convertir un objeto a texto podría lanzar un error
        const rawPin = typeof req.body?.pin === 'string' ? req.body.pin : '';
        const pin = rawPin.toUpperCase().slice(0, 20);
        return `${getRateLimitIp(req)}:${pin}`;
    }
};

const memoryLaunchUnlockLimiter = rateLimit(launchUnlockLimiterConfig);
let redisLaunchUnlockLimiter = null;

if (process.env.NODE_ENV !== 'test') {
    void getRedisClient()
        .then(client => {
            redisLaunchUnlockLimiter = rateLimit({
                ...launchUnlockLimiterConfig,
                store: new RedisStore({
                    sendCommand: (...args) => client.sendCommand(args),
                    prefix: 'rl:launch-unlock:'
                })
            });
        })
        .catch(error => {
            logger.warn('Límite de la contraseña de lanzamiento sin Redis: se usa memoria', { error: error.message });
        });
}

/**
 * Middleware Express: límite de intentos fallidos de contraseña de lanzamiento.
 */
function launchUnlockLimiter(req, res, next) {
    if (redisLaunchUnlockLimiter && isRedisAvailable()) return redisLaunchUnlockLimiter(req, res, next);
    return memoryLaunchUnlockLimiter(req, res, next);
}

module.exports = { launchUnlockLimiter };
