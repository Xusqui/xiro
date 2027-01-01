/**
 * @fileoverview Modo individual: decide si la pregunta solo espera a jugadores ausentes.
 */

'use strict';

const logger = require('../../config/logger');
const { areAllAbsent, presentNicknames } = require('./AbsentPlayers');
const { getPendingPlayers } = require('./AtomicAnswerCounter');
const { questionSlot } = require('./QuestionSlot');

function countPresentPlayers(players, roomId, game) {
    const present = presentNicknames(players, roomId);
    return (game.players || []).filter(nickname => nickname !== 'HOST' && present.has(nickname)).length;
}

/**
 * Indica si los únicos que faltan por responder están ausentes. Con el progreso de la respuesta descarta sin
 * consultar Redis el caso normal: aún faltan jugadores presentes.
 * @param {Object} params
 * @param {string} params.roomId - ID de sesión
 * @param {Object} params.game - Partida en memoria
 * @param {Map<string, Object>} params.players - Map global de jugadores
 * @param {{answeredCount: number}} [params.atomicProgress] - Progreso devuelto al registrar la respuesta
 * @returns {Promise<boolean>} false también si falla Redis: la pregunta se cierra con el temporizador
 */
async function isOnlyWaitingForAbsent({ roomId, game, players, atomicProgress = null }) {
    if (atomicProgress && atomicProgress.answeredCount < countPresentPlayers(players, roomId, game)) return false;
    try {
        const pending = await getPendingPlayers({ roomId, slot: questionSlot(game) });
        return pending !== null && pending.length > 0 && areAllAbsent(pending, players, roomId);
    } catch (error) {
        logger.warn('No se pudo leer quién falta por responder', { roomId, error: error.message });
        return false;
    }
}

module.exports = { isOnlyWaitingForAbsent };
