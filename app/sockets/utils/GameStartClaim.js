/**
 * @fileoverview Reserva del arranque de una partida en Redis: dos «empezar» casi a la vez (doble clic, o presentador
 * y mando en workers distintos) arrancan una sola partida.
 */

'use strict';

const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');

// Cubre lo que tarda el arranque en llegar a los demás workers
const START_CLAIM_SECONDS = 10;

const startClaimKey = roomId => `game:start-claim:${roomId}`;

/**
 * @param {string} roomId - ID de sesión
 * @returns {Promise<boolean>} false si otro arranque está en curso; true si Redis falla
 */
async function claimGameStart(roomId) {
    try {
        const redis = await getRedisClient();
        const result = await redis.set(startClaimKey(roomId), String(process.pid), { NX: true, EX: START_CLAIM_SECONDS });
        return result !== null;
    } catch (error) {
        logger.warn('Game start claim unavailable', { roomId, error: error.message });
        return true;
    }
}

/**
 * Libera la reserva tras un arranque fallido, para poder reintentarlo enseguida.
 * @param {string} roomId - ID de sesión
 * @returns {Promise<void>} Nunca rechaza
 */
async function releaseGameStart(roomId) {
    try {
        const redis = await getRedisClient();
        await redis.del(startClaimKey(roomId));
    } catch (error) {
        logger.warn('Game start claim release failed', { roomId, error: error.message });
    }
}

module.exports = { claimGameStart, releaseGameStart };
