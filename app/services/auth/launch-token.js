/**
 * @fileoverview Token de lanzamiento: lo emite POST /api/launch-unlock al acertar la contraseña de
 * lanzamiento y sirve, durante 10 minutos, para crear la sala de ese PIN. Se firma con una clave
 * derivada de JWT_SECRET: así nunca valida como token del panel (authenticateAdmin) ni al revés.
 */

'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../config/constants');
const logger = require('../../config/logger');

const LAUNCH_TOKEN_PURPOSE = 'launch';
const LAUNCH_TOKEN_TTL_SECONDS = 10 * 60;
const LAUNCH_TOKEN_ALGORITHM = 'HS256';
const LAUNCH_TOKEN_KEY_LABEL = 'xiro-launch-token-v1';

/** Clave propia de los tokens de lanzamiento, derivada de JWT_SECRET. */
function getLaunchTokenKey() {
    return crypto.createHmac('sha256', String(JWT_SECRET)).update(LAUNCH_TOKEN_KEY_LABEL).digest();
}

function normalizePin(pin) {
    return String(pin).toUpperCase();
}

/**
 * Emite un token de lanzamiento para un PIN.
 * @param {string} pin - PIN del juego
 * @returns {string} JWT firmado con la clave de lanzamiento, válido 10 minutos
 */
function issueLaunchToken(pin) {
    return jwt.sign({ purpose: LAUNCH_TOKEN_PURPOSE, pin: normalizePin(pin) }, getLaunchTokenKey(), {
        algorithm: LAUNCH_TOKEN_ALGORITHM,
        expiresIn: LAUNCH_TOKEN_TTL_SECONDS
    });
}

/**
 * ¿El token es un token de lanzamiento vigente para ese PIN?
 * @param {*} token - Token recibido del cliente
 * @param {string} pin - PIN del juego que se quiere lanzar
 * @returns {boolean}
 */
function isValidLaunchToken(token, pin) {
    if (typeof token !== 'string' || token === '') return false;
    try {
        const payload = jwt.verify(token, getLaunchTokenKey(), { algorithms: [LAUNCH_TOKEN_ALGORITHM] });
        return payload.purpose === LAUNCH_TOKEN_PURPOSE && payload.pin === normalizePin(pin);
    } catch (err) {
        // Caducado, manipulado o firmado con otra clave: no autoriza
        logger.debug('Token de lanzamiento rechazado', { reason: err.name });
        return false;
    }
}

module.exports = { issueLaunchToken, isValidLaunchToken, LAUNCH_TOKEN_TTL_SECONDS };
