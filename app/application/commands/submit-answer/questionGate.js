/**
 * @fileoverview Fija la pregunta a la que va una respuesta y decide si aún puede aplicarse.
 * @module application/commands/submit-answer/questionGate
 */

'use strict';

const { readPause } = require('../../../sockets/utils/QuestionPause');
const { readClosure } = require('../../../sockets/utils/QuestionClosure');

const PINNED_FIELDS = Object.freeze(['currentIndex', 'questionStartTime', 'trivialQuestionEpoch']);

/**
 * Vista de la partida que conserva la pregunta vigente al llegar la respuesta aunque la
 * partida avance mientras se procesa. El resto de lecturas y escrituras van a la partida.
 * @param {Object} game - Partida en memoria
 * @returns {{view: Object, isStale: function(): boolean}}
 */
function createQuestionView(game) {
    const pinned = Object.fromEntries(PINNED_FIELDS.map(field => [field, game[field]]));
    const view = new Proxy(game, {
        get: (target, key) => (Object.prototype.hasOwnProperty.call(pinned, key) ? pinned[key] : target[key])
    });
    const isStale = () =>
        game.currentIndex !== pinned.currentIndex || game.trivialQuestionEpoch !== pinned.trivialQuestionEpoch;

    async function loadPause(room) {
        pinned.pauseState = await readPause(room, view);
    }
    return { view, isStale, loadPause };
}

/**
 * Rechazo de una respuesta cuya pregunta ya no admite cambios. Llamar justo antes de
 * modificar el estado: no debe haber ningún await entre este resultado y la escritura.
 * @param {Object} input
 * @param {Object} input.game - Vista de la partida
 * @param {function(): boolean} input.isStale - true si la partida ya cambió de pregunta
 * @param {string} input.sPin - ID de sesión
 * @param {Object} input.flags - Banderas de la pregunta (allowLateAnswer)
 * @returns {Promise<{success: false, reason: 'stale-question'|'game-closed'}|null>} null si se admite
 */
async function checkQuestionGate({ game, isStale, sPin, flags }) {
    if (game.ended) return null;

    const sharedTrigger = await readClosure(sPin, game);
    if (isStale()) return { success: false, reason: 'stale-question' };

    const trigger = game.revealedQuestions?.[game.currentIndex]?.trigger || sharedTrigger;
    if (!trigger || (trigger === 'timeout' && flags.allowLateAnswer)) return null;

    return { success: false, reason: 'game-closed' };
}

module.exports = { createQuestionView, checkQuestionGate };
