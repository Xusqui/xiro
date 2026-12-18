/**
 * @fileoverview Juego con decisiones: el voto de una encuesta decide el camino, así que se cuenta en Redis
 * antes de tomar el cerrojo de la respuesta y de guardar nada del jugador: una sola vez por jugador y solo si
 * la pregunta sigue abierta (DecisionVoteStore). Un voto que no cuenta se rechaza de forma explícita: el
 * jugador no ve «enviado» si su voto no entró en el recuento, y puede reintentar sin sumar dos veces.
 * @module application/commands/submit-answer/decisionVote
 */

'use strict';

const { recordVotesWhileOpen, loadCountedSelection } = require('../../../sockets/utils/DecisionVoteStore');
const { normalizeSelection } = require('../../../domain/services/SurveyMultipleAnswerService');

const ANSWERS_FIELD = 'answers';
// Solo las encuestas deciden caminos: el resto de preguntas cuenta como siempre (y conserva su ventana tardía)
const VOTE_BY_TYPE = Object.freeze({
    survey: (payload, index) => ({
        statsSlot: index,
        selection: { index: payload.index },
        fields: [String(payload.index)]
    }),
    survey_multiple: (payload, index) => {
        const selectedIndices = normalizeSelection(payload.selectedIndices);
        return {
            statsSlot: `${index}:sm`,
            selection: { selectedIndices },
            fields: [ANSWERS_FIELD, ...selectedIndices.map(String)]
        };
    }
});
const NOT_APPLICABLE = Object.freeze({ isCounted: false, rejection: null, countedSelection: null });
// Rechazos tras los que un reintento puede tener ya su voto contado (respuesta de Redis perdida)
const RETRY_REJECTIONS = Object.freeze(['game-closed', 'stale-question']);

/**
 * Cuenta el voto si la partida es un juego con decisiones y la pregunta es una encuesta.
 * @param {Object} ctx - Contexto de la respuesta ya validada (game es la vista de la pregunta)
 * @returns {Promise<{isCounted: boolean, rejection: ({success: false, reason: string}|null),
 *   countedSelection: (Object|null)}>} isCounted si el voto está en el recuento; countedSelection es el voto que
 *   contó (el de ahora o el de un envío anterior), el que debe guardarse del jugador; rejection con game-closed
 *   o redis-unavailable
 */
async function countDecisionVote({ flags, payload, game, sPin, nickname }) {
    const voteFor = Object.prototype.hasOwnProperty.call(VOTE_BY_TYPE, flags?.questionType)
        ? VOTE_BY_TYPE[flags.questionType]
        : null;
    if (!game?.decisionTree || !voteFor) return NOT_APPLICABLE;

    const index = game.currentIndex;
    const vote = voteFor(payload || {}, index);
    const { outcome, selection } = await recordVotesWhileOpen({ roomId: sPin, slot: index, voter: nickname, ...vote });
    if (outcome === 'recorded' || outcome === 'already') {
        return { isCounted: true, rejection: null, countedSelection: selection };
    }
    const reason = outcome === 'closed' ? 'game-closed' : 'redis-unavailable';
    return { isCounted: false, rejection: { success: false, reason }, countedSelection: null };
}

/**
 * Reintento rechazado porque la pregunta cerró o la partida avanzó: si su voto ya contaba (se perdió la respuesta
 * de Redis del primer envío), el jugador lo ve aceptado. Así la respuesta nunca contradice el recuento.
 * @param {Object} input
 * @param {Object} input.liveGame - Partida en memoria
 * @param {Object} input.payload - Envío del jugador (questionIndex, si lo trae, es la pregunta a la que va)
 * @param {string} input.sPin - ID de sesión
 * @param {string} input.nickname - Apodo del jugador
 * @param {{success: false, reason: string}} input.rejection - Rechazo
 * @returns {Promise<Object>} { success: true, late: true }, redis-unavailable si no se puede comprobar, o el rechazo
 */
async function acknowledgeCountedRetry({ liveGame, payload, sPin, nickname, rejection }) {
    if (!liveGame?.decisionTree || !RETRY_REJECTIONS.includes(rejection?.reason)) return rejection;
    const slot = Number.isInteger(payload?.questionIndex) ? payload.questionIndex : liveGame.currentIndex;
    const { status } = await loadCountedSelection(sPin, slot, nickname);
    if (status === 'counted') return { success: true, late: true };
    return status === 'unavailable' ? { success: false, reason: 'redis-unavailable' } : rejection;
}

module.exports = { countDecisionVote, acknowledgeCountedRetry };
