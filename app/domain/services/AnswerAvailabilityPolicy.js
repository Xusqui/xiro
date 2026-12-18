/**
 * @fileoverview Disponibilidad de respuesta al reconectar o al pedir el estado: la misma regla para el móvil,
 * el presentador, el mando y get-current-state. Regla pura, sin E/S.
 *
 * Nadie responde a una pregunta revelada, cerrada (canAnswer === false), en revisión o con la partida
 * terminada o terminando en otro worker; el jugador que ya respondió tampoco. Sale solo del estado de la
 * partida, que se sincroniza entre workers: la máquina de estados de cada worker no (los que reciben un avance
 * no pasan a «answering»), así que no cuenta.
 */

'use strict';

const { isGameFinishing } = require('./GameLifecyclePolicy');

const CLOSED = Object.freeze({ canAcceptAnswers: false, canAnswer: false });

/**
 * @param {Object} game - Partida en memoria (activeGames)
 * @returns {boolean} true si la pregunta en pantalla ya no admite respuestas
 */
function isCurrentQuestionClosed(game) {
    return (
        isGameFinishing(game) ||
        Boolean(game.reviewMode) ||
        Boolean(game.revealedQuestions?.[game.currentIndex]) ||
        game.canAnswer === false
    );
}

/**
 * @param {Object|undefined} game - Partida en memoria
 * @param {{ hasAnswered?: boolean }} [context] - hasAnswered: el jugador ya respondió
 * @returns {{ canAcceptAnswers: boolean, canAnswer: boolean }} canAcceptAnswers: la sala admite respuestas
 *   (presentador, mando, get-current-state); canAnswer: este jugador puede responder
 */
function answerAvailability(game, { hasAnswered = false } = {}) {
    if (!game || isCurrentQuestionClosed(game)) return { ...CLOSED };
    return { canAcceptAnswers: true, canAnswer: !hasAnswered };
}

module.exports = { answerAvailability };
