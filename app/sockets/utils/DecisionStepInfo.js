/**
 * @fileoverview Lo que las pantallas necesitan de cada paso de un juego con decisiones: «Paso N» (sin
 * total, decisión 11) y si es el último, que el cliente ya no puede deducir de posición y total. Los
 * juegos lineales no reciben nada.
 */

'use strict';

const { isFinalStep, nextStepAfter } = require('../../domain/services/DecisionPathEngine');

function stepAt(game, index) {
    return game?.decisionTree ? game.decisionPath?.[index] || null : null;
}

/**
 * Decisión del paso: la propia o, en los demás workers, la del payload del revelado que llegó por Redis.
 * Un empate ya resuelto lleva la opción elegida (`chosen`), que se guarda aparte en el paso.
 * @param {Object} game - Partida
 * @param {number} index - Posición del paso
 * @returns {Object|null} null en los juegos lineales y en los pasos aún sin decidir
 */
function decisionAt(game, index) {
    const step = stepAt(game, index);
    const decision = step ? step.decision || game.revealPayloads?.[index]?.decision || null : null;
    if (decision?.kind === 'manual' && Number.isInteger(step.chosen)) return { ...decision, chosen: step.chosen };
    return decision;
}

/**
 * Número, ronda y si es el último paso. Solo el último paso jugado puede ser el final: al revisar uno
 * anterior siempre queda camino por delante.
 * @param {Object} game - Partida
 * @param {number} index - Posición del paso
 * @returns {{isFinalStep: boolean, decisionStep: {number: number, round: string}}|{}}
 */
function decisionStepInfo(game, index) {
    const step = stepAt(game, index);
    if (!step) return {};
    const isLastPlayed = index === game.decisionPath.length - 1;
    return {
        isFinalStep: isLastPlayed && isFinalStep(game.decisionTree, step),
        decisionStep: { number: index + 1, round: step.round }
    };
}

/**
 * Tras revelar una encuesta que decide: si el siguiente avance termina la partida y los textos de las
 * opciones (índices originales, como los de la decisión).
 * @param {Object} game - Partida
 * @param {number} index - Posición revelada
 * @returns {{isFinalStep: boolean, decisionLabels: string[]}|{}}
 */
function decisionRevealInfo(game, index) {
    const step = stepAt(game, index);
    const decision = decisionAt(game, index);
    if (!decision) return {};
    const options = game.decisionTree.tree.nodes[step.nodeKey]?.options || [];
    return {
        isFinalStep: nextStepAfter(game.decisionTree, step, decision).kind === 'end',
        decisionLabels: options.map(option => option.text)
    };
}

/**
 * Estado del paso para quien entra a mitad (reconexión del presentador y del jugador, mando): el paso y,
 * si ya se votó, la decisión con sus textos, para volver a mostrar el aviso o la elección pendiente.
 * @param {Object} game - Partida
 * @param {number} index - Posición actual
 * @returns {Object} {} en los juegos lineales
 */
function decisionStepState(game, index) {
    const decision = decisionAt(game, index);
    if (!decision) return decisionStepInfo(game, index);
    return { ...decisionStepInfo(game, index), decision, ...decisionRevealInfo(game, index) };
}

module.exports = { decisionAt, decisionStepInfo, decisionRevealInfo, decisionStepState };
