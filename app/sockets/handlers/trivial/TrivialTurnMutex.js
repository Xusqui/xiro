/**
 * @fileoverview Exclusión mutua de los pasos de un turno de Trivial (tirada, movimiento, categoría central). Cada paso
 * lee el estado de Redis, comprueba la fase y lo guarda: dos peticiones a la vez verían la misma fase y aplicarían
 * las dos.
 */

'use strict';

const { getRedisClient } = require('../../../config/redis');
const logger = require('../../../config/logger');

// Cubre el paso más lento (cargar la pregunta); se libera al terminar
const MUTEX_SECONDS = 10;

const mutexKey = roomId => `trivial:turn-mutex:${roomId}`;

async function acquire(roomId) {
    try {
        const redis = await getRedisClient();
        const result = await redis.set(mutexKey(roomId), String(process.pid), { NX: true, EX: MUTEX_SECONDS });
        return result !== null;
    } catch (error) {
        logger.warn('Trivial: cerrojo de turno no disponible', { roomId, error: error.message });
        return true;
    }
}

async function release(roomId) {
    try {
        const redis = await getRedisClient();
        await redis.del(mutexKey(roomId));
    } catch (error) {
        logger.warn('Trivial: no se pudo liberar el cerrojo de turno', { roomId, error: error.message });
    }
}

/**
 * Ejecuta un paso del turno si no hay otro en curso en la sala; si lo hay, descarta la petición (es un duplicado).
 * @param {string} roomId - ID de sesión
 * @param {Function} step - Paso asíncrono
 * @returns {Promise<*>} Resultado del paso, o undefined si se descartó
 */
async function withTurnMutex(roomId, step) {
    if (!roomId) {
        return step();
    }
    if (!(await acquire(roomId))) {
        logger.debug('Trivial: paso de turno descartado, hay otro en curso', { roomId });
        return undefined;
    }
    try {
        return await step();
    } finally {
        await release(roomId);
    }
}

module.exports = { withTurnMutex };
