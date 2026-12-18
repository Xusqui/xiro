/**
 * @fileoverview Al revelar una encuesta que decide, la decisión se calcula una sola vez con el recuento de
 * Redis ya cerrado (DecisionResolution) y viaja en el payload del revelado (que llega a los demás workers).
 */

'use strict';

const { decisionRevealInfo } = require('./DecisionStepInfo');
const decisionResolution = require('./DecisionResolution');
const answerStatsStore = require('../../services/AnswerStatsStore');

/**
 * Si este worker puede revelar tras reclamarlo. Sin Redis, un juego con decisiones no revela: otro worker
 * podría hacerlo con otro recuento y abrir otro camino (el presentador puede volver a revelar).
 * @param {Object} game - Partida
 * @param {'claimed'|'taken'|'unavailable'} claimOutcome - Resultado de claimRevealAndClose
 * @returns {boolean}
 */
function mayReveal(game, claimOutcome) {
    if (claimOutcome === 'taken') return false;
    return claimOutcome === 'claimed' || !game?.decisionTree;
}

/**
 * Recuento con el que se revela. En un juego con decisiones los votos solo se suman con la pregunta abierta
 * (DecisionVoteStore), así que se vuelve a leer tras cerrarla: ese es el definitivo y decide el camino. La
 * encuesta múltiple lee también su clave propia (`<índice>:sm`). Sin recuento de Redis no se revela: un fallo
 * no puede pasar por una votación sin votos.
 * @param {Object} params
 * @param {Object} params.game - Partida
 * @param {string} params.roomId - ID de sesión
 * @param {number} params.revealIndex - Posición revelada
 * @param {Object} params.question - Pregunta revelada
 * @param {PromiseSettledResult<Object>} params.statsResult - Recuento leído antes de cerrar
 * @returns {Promise<{statsResult: Object, surveyMultipleStats?: Object}|null>} null: Redis no dio el recuento
 *   cerrado (se reintenta). statsResult.closed: el recuento es el de Redis aunque esté vacío
 */
async function statsAfterClose({ game, roomId, revealIndex, question, statsResult }) {
    if (!game?.decisionTree) return { statsResult };
    const isSurveyMultiple = question?.question_type === 'survey_multiple';
    const [closed, closedMultiple] = await Promise.all([
        answerStatsStore.readStats(roomId, revealIndex),
        isSurveyMultiple ? answerStatsStore.readStats(roomId, `${revealIndex}:sm`) : null
    ]);
    if (closed.status === 'unavailable' || closedMultiple?.status === 'unavailable') return null;
    return {
        statsResult: { status: 'fulfilled', value: closed.stats, closed: true },
        surveyMultipleStats: closedMultiple?.stats
    };
}

/**
 * Añade la decisión al paso revelado y al payload del presentador. Los juegos lineales y los pasos sin
 * votación no cambian.
 * @param {Object} params
 * @param {string} params.roomId - ID de sesión
 * @param {Object} params.game - Partida
 * @param {number} params.revealIndex - Posición revelada
 * @param {Object} params.presenterPayload - Payload del presentador (no se usan sus porcentajes: pueden venir del
 *   recuento local si Redis falló al leerlos)
 * @param {{resolveClosedDecision: Function}} [deps] - Cálculo de la decisión (Redis por defecto)
 * @returns {Promise<void>} Sin decisión confirmada en Redis el revelado va sin ella (el avance la recalcula)
 */
async function attachDecision({ roomId, game, revealIndex, presenterPayload }, deps = decisionResolution) {
    const step = game?.decisionTree ? game.decisionPath?.[revealIndex] : null;
    if (!step) return;
    const decision = await deps.resolveClosedDecision({ game, roomId, index: revealIndex });
    if (!decision) return;
    step.decision = decision;
    presenterPayload.decision = decision;
    Object.assign(presenterPayload, decisionRevealInfo(game, revealIndex));
}

module.exports = { attachDecision, mayReveal, statsAfterClose };
