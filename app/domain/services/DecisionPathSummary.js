/**
 * @fileoverview Resumen del camino al final de un juego con decisiones (decisión 12: sustituye al podio).
 * Un paso por posición jugada; en las encuestas, la opción que siguió la partida y cómo se decidió.
 * Función pura: recibe la partida y no toca nada.
 */

'use strict';

const { canvasTextTitle } = require('../../public/js/core/slide-canvas-title');

const HOW_BY_KIND = Object.freeze({ winner: 'votes', runoff: 'runoff', repeat: 'repeat', manual: 'presenter' });

function howDecided(decision) {
    if (!decision) return null;
    if (decision.kind === 'advance') return decision.reason === 'no-votes' ? 'no-votes' : 'tie';
    return HOW_BY_KIND[decision.kind] || null;
}

function chosenOption(step, decision) {
    if (decision?.kind === 'winner') return decision.option;
    if (decision?.kind === 'manual' && Number.isInteger(step.chosen)) return step.chosen;
    return null;
}

/** Porcentaje de votos de la opción que siguió la partida; null sin votos o en partidas sin recuento. */
function percentOf(decision, option) {
    if (option === null || !Array.isArray(decision?.votes)) return null;
    const total = decision.votes.reduce((sum, entry) => sum + (Number(entry.votes) || 0), 0);
    if (total === 0) return null;
    const chosen = decision.votes.find(entry => entry.option === option);
    return Math.round((100 * (Number(chosen?.votes) || 0)) / total);
}

// Una diapositiva libre no guarda slide_title: se nombra como en el mapa de caminos, por su lienzo
function titleOf(question) {
    return question?.question_text || question?.slide_title || canvasTextTitle(question?.slide_canvas);
}

function summaryEntry(game, step, index) {
    // Un worker que no reveló la encuesta solo tiene la decisión en el payload del revelado sincronizado
    const decision = step.decision || game.revealPayloads?.[index]?.decision || null;
    const option = chosenOption(step, decision);
    const optionTexts = game.decisionTree.tree.nodes[step.nodeKey]?.options || [];
    return {
        number: index + 1,
        round: step.round,
        title: titleOf(game.questions?.[index]),
        how: howDecided(decision),
        choice: option === null ? null : (optionTexts[option]?.text ?? null),
        // Índice original de la opción elegida: las pantallas pintan la parada con el color de su tecla
        option,
        // Id de esa opción: el móvil sabe si ganó su voto aunque dos opciones tengan el mismo texto
        optionId: option === null ? null : (game.decisionTree.steps?.[step.nodeKey]?.options?.[option]?.id ?? null),
        percent: percentOf(decision, option)
    };
}

/**
 * @param {Object} game - Partida terminada
 * @returns {Array<{number: number, round: string, title: string, how: ?string, choice: ?string,
 *   option: ?number, optionId: ?number, percent: ?number}>|null}
 *   null en los juegos lineales
 */
function buildPathSummary(game) {
    if (!game?.decisionTree || !Array.isArray(game.decisionPath)) return null;
    return game.decisionPath.map((step, index) => summaryEntry(game, step, index));
}

const ENDING_TONES = Object.freeze(['calm', 'celebrate']);

/**
 * Final del camino: nombre del juego y tono (sobrio o celebración, ajuste del juego) que acompañan al resumen.
 * Una partida sin estos datos (empezada antes de existir el ajuste) termina sobria y sin nombre.
 *
 * @param {Object} game - Partida terminada
 * @returns {{title: string, tone: string}|null} null en los juegos lineales
 */
function buildPathEnding(game) {
    if (!game?.decisionTree || !Array.isArray(game.decisionPath)) return null;
    const ending = game.decisionEnding || {};
    return {
        title: typeof ending.title === 'string' ? ending.title : '',
        tone: ENDING_TONES.includes(ending.tone) ? ending.tone : 'calm'
    };
}

/**
 * Foto del camino jugado al empezar a terminar la partida: resultados y resumen salen de ella aunque, durante
 * las esperas del fin, llegue tarde un avance de otro worker. Los juegos lineales también la usan (sus preguntas).
 *
 * @param {Object} game - Partida que se está terminando
 * @returns {Object} Vista de la partida con preguntas, camino y revelados copiados
 */
function snapshotPlayedPath(game) {
    return {
        ...game,
        questions: [...(game.questions || [])],
        decisionPath: Array.isArray(game.decisionPath) ? structuredClone(game.decisionPath) : game.decisionPath,
        revealPayloads: { ...(game.revealPayloads || {}) }
    };
}

module.exports = { buildPathSummary, buildPathEnding, snapshotPlayedPath };
