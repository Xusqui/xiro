/**
 * @fileoverview Decisión y elección de cada paso de un juego con decisiones, en Redis.
 *
 * Se guardan una sola vez (SET NX): la primera manda, sea del worker que sea. Así un revelado que llega
 * por dos caminos, o dos mandos que eligen a la vez, nunca llevan la partida por dos sitios.
 */

'use strict';

const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');

// Igual que questionStartTime: lo que dura como mucho una partida
const DECISION_TTL_SECONDS = 7200;

const decisionKey = (roomId, index, gameStartTime) => `game:decision:${roomId}:${gameStartTime || 0}:${index}`;
const choiceKey = (roomId, index, gameStartTime) => `game:decision-choice:${roomId}:${gameStartTime || 0}:${index}`;

function parseDecision(raw, roomId, index) {
    if (typeof raw !== 'string' || raw === '') return null;
    try {
        return JSON.parse(raw);
    } catch (error) {
        logger.warn('Decisión guardada ilegible', { roomId, index, error: error.message });
        return null;
    }
}

/**
 * Guarda la decisión del paso si nadie lo hizo antes.
 * @param {string} roomId - ID de sesión
 * @param {number} index - Posición del paso
 * @param {Object} decision - Resultado de resolveBallot
 * @param {number} gameStartTime - Inicio de la partida en esta sala
 * @returns {Promise<Object|null>} La decisión que manda (la de otro worker si llegó antes). null si Redis no la
 *   confirma: una decisión solo local podría no coincidir con la de otro worker (el avance la recalcula)
 */
async function storeDecision(roomId, index, decision, gameStartTime) {
    try {
        const redis = await getRedisClient();
        const stored = await redis.set(decisionKey(roomId, index, gameStartTime), JSON.stringify(decision), {
            NX: true,
            EX: DECISION_TTL_SECONDS
        });
        if (stored === 'OK') return decision;
        return parseDecision(await redis.get(decisionKey(roomId, index, gameStartTime)), roomId, index);
    } catch (error) {
        logger.warn('Decisión sin guardar en Redis', { roomId, index, error: error.message });
        return null;
    }
}

/**
 * Lee la decisión de un paso (la pudo calcular otro worker al revelar).
 * @param {string} roomId
 * @param {number} index
 * @param {number} gameStartTime - Inicio de la partida en esta sala
 * @returns {Promise<Object|null>} null si no hay o Redis falla
 */
async function loadDecision(roomId, index, gameStartTime) {
    try {
        const redis = await getRedisClient();
        return parseDecision(await redis.get(decisionKey(roomId, index, gameStartTime)), roomId, index);
    } catch (error) {
        logger.warn('Decisión sin leer de Redis', { roomId, index, error: error.message });
        return null;
    }
}

/**
 * Reclama la elección del presentador en un paso. Sin Redis no vale: otro mando, en otro worker, podría
 * elegir otra opción y abrir otro camino. El presentador lo vuelve a intentar.
 * @param {string} roomId
 * @param {number} index
 * @param {number} option - Índice original de la opción elegida
 * @param {number} gameStartTime - Inicio de la partida en esta sala
 * @returns {Promise<'claimed'|'taken'|'unavailable'>}
 */
async function claimChoice(roomId, index, option, gameStartTime) {
    try {
        const redis = await getRedisClient();
        const stored = await redis.set(choiceKey(roomId, index, gameStartTime), String(option), {
            NX: true,
            EX: DECISION_TTL_SECONDS
        });
        return stored === 'OK' ? 'claimed' : 'taken';
    } catch (error) {
        logger.warn('Elección sin reclamar en Redis', { roomId, index, error: error.message });
        return 'unavailable';
    }
}

/**
 * Lee la opción que eligió el presentador en un paso.
 * @param {string} roomId
 * @param {number} index
 * @param {number} gameStartTime - Inicio de la partida en esta sala
 * @returns {Promise<number|null>} null si no hay o Redis falla
 */
async function loadChoice(roomId, index, gameStartTime) {
    try {
        const redis = await getRedisClient();
        const raw = await redis.get(choiceKey(roomId, index, gameStartTime));
        const option = typeof raw === 'string' && raw !== '' ? Number(raw) : NaN;
        return Number.isInteger(option) ? option : null;
    } catch (error) {
        logger.warn('Elección sin leer de Redis', { roomId, index, error: error.message });
        return null;
    }
}

module.exports = { storeDecision, loadDecision, claimChoice, loadChoice };
