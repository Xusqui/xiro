/**
 * @fileoverview Estado compartido (Redis) del ciclo de una pregunta: cierre al revelar y
 * reclamo del avance. Los workers que aún no han recibido el aviso por pub/sub lo leen aquí.
 */

'use strict';

const logger = require('../../config/logger');
const { getRedisClient } = require('../../config/redis');
const { questionSlot } = require('./QuestionSlot');

const CLOSURE_TTL_SECONDS = 2 * 60 * 60;
const ADVANCE_CLAIM_SECONDS = 5;

const closureKey = roomId => `game:closed:${roomId}`;
const revealClaimKey = (roomId, slot) => `game:reveal-claim:${roomId}:${slot}`;

/**
 * Marca la pregunta como cerrada. Debe llamarse antes de enviar la solución a los clientes.
 * @param {string} roomId - ID de sesión
 * @param {string|number} slot - Pregunta (ver QuestionSlot)
 * @param {string} trigger - 'timeout' o 'all-answered'
 * @returns {Promise<void>} Nunca rechaza: sin Redis queda la marca local del worker
 */
async function markQuestionClosed(roomId, slot, trigger) {
    try {
        const redis = await getRedisClient();
        await redis.set(closureKey(roomId), `${slot}|${trigger}`, { EX: CLOSURE_TTL_SECONDS });
    } catch (error) {
        logger.warn('Failed to persist question closure', { roomId, slot, error: error.message });
    }
}

/**
 * @param {string} roomId - ID de sesión
 * @param {Object} game - Partida (fija la pregunta que se consulta)
 * @returns {Promise<string|null>} Motivo del cierre, o null si sigue abierta o Redis falla
 */
async function readClosure(roomId, game) {
    try {
        const redis = await getRedisClient();
        const value = await redis.get(closureKey(roomId));
        if (!value) return null;
        const [slot, trigger] = String(value).split('|');
        return slot === String(questionSlot(game)) ? trigger : null;
    } catch (error) {
        logger.warn('Failed to read question closure', { roomId, error: error.message });
        return null;
    }
}

/**
 * Reclama el paso desde una pregunta: solo un avance por pregunta entre todos los workers.
 * @param {string} roomId - ID de sesión
 * @param {number} fromIndex - Pregunta desde la que se avanza
 * @returns {Promise<boolean>} false si otro avance ya la reclamó; true si Redis falla
 */
async function claimAdvance(roomId, fromIndex) {
    try {
        const redis = await getRedisClient();
        const key = `game:advance-lock:${roomId}:${fromIndex}`;
        const result = await redis.set(key, String(process.pid), { NX: true, EX: ADVANCE_CLAIM_SECONDS });
        return result === 'OK';
    } catch (error) {
        logger.warn('Advance claim unavailable', { roomId, fromIndex, error: error.message });
        return true;
    }
}

/**
 * Reclama el revelado de una pregunta: lo hace un solo worker y un solo camino (tiempo agotado, «todos respondieron» o
 * el presentador). La clave se borra al abrir de nuevo esa pregunta (ver AtomicAnswerCounter).
 * @param {string} roomId - ID de sesión
 * @param {string|number} slot - Pregunta (ver QuestionSlot)
 * @returns {Promise<boolean>} false si ya se reveló; true si Redis falla
 */
async function claimReveal(roomId, slot) {
    try {
        const redis = await getRedisClient();
        const result = await redis.set(revealClaimKey(roomId, slot), String(process.pid), {
            NX: true,
            EX: CLOSURE_TTL_SECONDS
        });
        return result !== null;
    } catch (error) {
        logger.warn('Reveal claim unavailable', { roomId, slot, error: error.message });
        return true;
    }
}

module.exports = { markQuestionClosed, readClosure, claimAdvance, claimReveal, revealClaimKey };
