/**
 * @fileoverview Aplica en este worker los movimientos de navegación de otro (next-question-sync y
 * slide-review-sync) en el orden global: lo más viejo que lo ya sabido se descarta entero, el mismo avance
 * repetido (puntos sorteados) solo actualiza el inicio y lo nuevo se aplica. En un juego con decisiones la
 * máquina de estados recibe también las preguntas rehechas y la posición nueva. Una partida que termina ya no
 * se mueve: su fin sale de una foto del camino.
 */

'use strict';

const { markShown, enterReview } = require('../utils/SlideReviewState');
const { compareNavigation } = require('../utils/NavigationOrder');
const { questionsForPath } = require('../../domain/services/DecisionPathEngine');
const { getAdapter } = require('../../domain/state/GameStateAdapter');
const { isGameFinishing } = require('../../domain/services/GameLifecyclePolicy');

const isHigher = (incoming, local) => Number.isInteger(incoming) && !(Number.isInteger(local) && incoming <= local);

/** Guarda la época y la revisión del mensaje si son más altas que las de la partida. */
function adoptOrder(game, { _epoch: epoch, navRevision }) {
    if (isHigher(epoch, game._epoch || 0)) game._epoch = epoch;
    if (isHigher(navRevision, game.navRevision)) game.navRevision = navRevision;
}

/** Inicio canónico y puntos sorteados de la pregunta, que viajan con cada avance. */
function applyStartOf(game, data) {
    game.questionStartTime = data.startTime || Date.now();
    // Valor sorteado de la puntuación aleatoria: se genera una sola vez en el worker que avanza la pregunta y
    // viaja aquí para que cualquier worker que procese una respuesta use el MISMO valor
    game.currentRandomPoints = data.randomPoints ?? null;
}

/** Juego con decisiones: el camino entero rehace las preguntas jugadas (aunque se perdiera un mensaje). */
function rebuildDecisionPath(game, roomId, data) {
    if (!Array.isArray(data.decisionPath) || !game.decisionTree || data.originWorkerId === process.pid) return;
    game.decisionPath = data.decisionPath;
    game.questions = questionsForPath(game.decisionTree, data.decisionPath);
    getAdapter(roomId)?.syncQuestions(game.questions);
}

/**
 * next-question-sync recibido.
 * @param {Object} game - Partida en memoria
 * @param {string} roomId - ID de sesión
 * @param {Object} data - { currentIndex, startTime, randomPoints, _epoch, navRevision, decisionPath? }
 * @returns {void}
 */
function applyNextQuestionSync(game, roomId, data) {
    if (isGameFinishing(game)) return;
    const order = compareNavigation(game, data);
    if (order === 'older') return;
    adoptOrder(game, data);
    if (order === 'same') {
        applyStartOf(game, data);
        return;
    }
    rebuildDecisionPath(game, roomId, data);
    game.currentIndex = data.currentIndex;
    markShown(game, data.currentIndex);
    applyStartOf(game, data);
    game.answerStats = {};
    game.canAnswer = true;
    if (game.decisionTree) getAdapter(roomId)?.syncWithLegacy(game);
}

/**
 * slide-review-sync recibido. En un juego con decisiones trae el camino: si adelanta a su avance (que luego se
 * descarta por viejo), las preguntas ya mostradas no faltan.
 * @param {Object} game - Partida en memoria
 * @param {Object} data - { roomId, currentIndex, maxShownIndex, navRevision, decisionPath? }
 * @returns {boolean} true si se aplicó (false: más viejo que lo ya sabido o partida terminando)
 */
function applySlideReviewSync(game, data) {
    if (isGameFinishing(game) || compareNavigation(game, data) === 'older') return false;
    adoptOrder(game, data);
    rebuildDecisionPath(game, data.roomId, data);
    enterReview(game, data);
    if (game.decisionTree) getAdapter(data.roomId)?.syncWithLegacy(game);
    return true;
}

module.exports = { applyNextQuestionSync, applySlideReviewSync };
