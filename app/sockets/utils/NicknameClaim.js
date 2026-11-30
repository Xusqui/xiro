/**
 * @fileoverview Reserva breve de un apodo en Redis. Serializa dos altas simultáneas con el
 * mismo apodo, también entre workers, mientras la lista del lobby se sincroniza.
 */

'use strict';

const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');

// Basta con cubrir lo que tarda el alta en propagarse entre workers
const CLAIM_TTL_SECONDS = 3;

const claimKey = (roomId, nickname) => `game:nickname-claim:${roomId}:${String(nickname).trim().toUpperCase()}`;

/**
 * Reserva el apodo para este socket. El mismo socket puede repetir su alta.
 * @param {string} roomId - ID de la sala
 * @param {string} nickname - Apodo pedido
 * @param {string} socketId - Socket que pide el alta
 * @returns {Promise<boolean>} false si otro socket lo reservó hace menos de CLAIM_TTL_SECONDS
 */
async function claimNickname(roomId, nickname, socketId) {
    const key = claimKey(roomId, nickname);
    const owner = String(socketId || '');
    try {
        const redis = await getRedisClient();
        if ((await redis.set(key, owner, { NX: true, EX: CLAIM_TTL_SECONDS })) === 'OK') {
            return true;
        }
        return (await redis.get(key)) === owner;
    } catch (error) {
        // Sin Redis decide solo la comprobación en memoria, como antes
        logger.warn('No se pudo reservar el apodo', { roomId, nickname, error: error.message });
        return true;
    }
}

module.exports = { claimNickname };
