/**
 * @fileoverview Reintento del revelado de un juego con decisiones cuando Redis no dio el recuento cerrado. La
 * votación sigue cerrada (Redis la cerró al reclamar el revelado) y la pregunta no se marca como revelada: al
 * rato se vuelve a revelar, mientras siga en pantalla sin revelar y la partida no termine. Tras varios intentos
 * se deja (queda en el registro) y el presentador puede volver a revelar.
 */

'use strict';

const logger = require('../../config/logger');
const { isGameFinishing } = require('../../domain/services/GameLifecyclePolicy');

const REVEAL_RETRY_DELAY_MS = 2000;
const MAX_REVEAL_RETRIES = 5;

// Intentos por pregunta en este worker; se borran al revelar o cuando ya no hace falta
const attemptsByQuestion = new Map();

const retryKey = (roomId, game, revealIndex) => `${roomId}:${game.gameStartTime || 0}:${revealIndex}`;

function isStillPending(game, revealIndex) {
    return !isGameFinishing(game) && game.currentIndex === revealIndex && !game.revealedQuestions?.[revealIndex];
}

async function runRetry({ key, roomId, game, revealIndex, reveal }) {
    if (!isStillPending(game, revealIndex)) {
        attemptsByQuestion.delete(key);
        return;
    }
    try {
        if (await reveal()) attemptsByQuestion.delete(key);
    } catch (error) {
        logger.error('Reintento de revelado fallido', { roomId, revealIndex, error: error.message });
    }
}

/**
 * @param {Object} params
 * @param {string} params.roomId - ID de sesión
 * @param {Object} params.game - Partida en memoria
 * @param {number} params.revealIndex - Pregunta que no se pudo revelar
 * @param {function(): Promise<boolean|undefined>} params.reveal - Vuelve a revelar (true si reveló)
 * @returns {boolean} false si ya se agotaron los intentos
 */
function scheduleRevealRetry({ roomId, game, revealIndex, reveal }) {
    const key = retryKey(roomId, game, revealIndex);
    const attempt = (attemptsByQuestion.get(key) || 0) + 1;
    if (attempt > MAX_REVEAL_RETRIES) {
        attemptsByQuestion.delete(key);
        logger.error('Revelado sin recuento de Redis tras varios intentos', { roomId, revealIndex });
        return false;
    }
    attemptsByQuestion.set(key, attempt);
    const timer = setTimeout(() => runRetry({ key, roomId, game, revealIndex, reveal }), REVEAL_RETRY_DELAY_MS);
    // No retiene el proceso al apagarse
    timer.unref?.();
    return true;
}

module.exports = { scheduleRevealRetry, REVEAL_RETRY_DELAY_MS, MAX_REVEAL_RETRIES };
