/**
 * @fileoverview Avanzar en un juego con decisiones añade el paso siguiente al camino jugado, en dos tiempos:
 * planDecisionStep lo calcula sin tocar la partida y applyDecisionStep lo añade, solo cuando el avance ya
 * está reservado (si la reserva falla, el camino no cambia). La decisión que no esté en este worker se busca
 * en Redis (otro worker pudo revelar) o se recalcula con la pregunta cerrada; si sigue pendiente, no se avanza.
 */

'use strict';

const { nextStepAfter, stepQuestion } = require('../../domain/services/DecisionPathEngine');
const decisionStore = require('./DecisionStore');
const { recoverDecision } = require('./DecisionResolution');
const { decisionRevealInfo } = require('./DecisionStepInfo');
const { getAdapter } = require('../../domain/state/GameStateAdapter');
const { isGameFinishing } = require('../../domain/services/GameLifecyclePolicy');

const DEFAULT_DEPS = {
    loadDecision: decisionStore.loadDecision,
    loadChoice: decisionStore.loadChoice,
    recoverDecision,
    syncAdapter: (roomId, questions) => getAdapter(roomId)?.syncQuestions(questions)
};

/**
 * Decisión del paso (local, de Redis o recalculada), con la opción que eligió el presentador si la hay. Lo leído
 * se guarda en el paso solo si la partida no empezó a terminar mientras tanto: el resumen ya no cambia.
 */
async function decisionOf(game, roomId, index, deps) {
    const step = game.decisionPath[index];
    let decision = step.decision;
    if (!decision) {
        decision = (await deps.loadDecision(roomId, index, game.gameStartTime)) || (await deps.recoverDecision(game, roomId, index));
        if (decision && !isGameFinishing(game)) step.decision = decision;
    }
    if (decision?.kind !== 'manual') return decision || null;
    let chosen = step.chosen;
    if (!Number.isInteger(chosen)) {
        chosen = await deps.loadChoice(roomId, index, game.gameStartTime);
        if (Number.isInteger(chosen) && !isGameFinishing(game)) step.chosen = chosen;
    }
    return { ...decision, chosen: Number.isInteger(chosen) ? chosen : undefined };
}

/** Datos para volver a pintar la decisión pendiente (un empate recalculado que no llegó con el revelado). */
function pendingDecisionInfo(game, index, decision) {
    if (!decision) return undefined;
    const { isFinalStep, decisionLabels } = decisionRevealInfo(game, index);
    return { decision, decisionLabels, isFinalStep };
}

/**
 * Calcula el paso siguiente si la partida está en el último paso jugado. No cambia el camino.
 * @param {Object} game - Partida con decisionTree, decisionPath y questions
 * @param {Object} [deps] - { loadDecision, loadChoice, recoverDecision, syncAdapter }
 * @returns {Promise<{kind: 'step', index: number, step: Object}|{kind: 'ready'|'end'}|
 *   {kind: 'pending', index: number, decisionInfo?: Object}>} ready: no es el último paso (revisión)
 */
async function planDecisionStep(game, deps = DEFAULT_DEPS) {
    const index = game.currentIndex;
    if (index !== game.questions.length - 1) return { kind: 'ready' };

    const roomId = game.roomId || game.pin;
    const step = game.decisionPath[index];
    const node = game.decisionTree.tree.nodes[step.nodeKey];
    const decision = Array.isArray(node?.options) ? await decisionOf(game, roomId, index, deps) : undefined;
    const next = nextStepAfter(game.decisionTree, step, decision);
    if (next.kind === 'step') return { kind: 'step', index, step: next.step };
    if (next.kind === 'pending') return { kind: 'pending', index, decisionInfo: pendingDecisionInfo(game, index, decision) };
    return { kind: next.kind };
}

/**
 * Añade el paso calculado. Otro avance de este worker pudo añadirlo mientras se leía Redis: no se añade dos veces.
 * @param {Object} game - Partida
 * @param {Object} plan - Resultado de planDecisionStep
 * @param {Object} [deps] - { syncAdapter }
 * @returns {void}
 */
function applyDecisionStep(game, plan, deps = DEFAULT_DEPS) {
    if (plan?.kind !== 'step' || game.questions.length - 1 !== plan.index) return;
    game.decisionPath.push(plan.step);
    game.questions.push(stepQuestion(game.decisionTree, plan.step));
    deps.syncAdapter(game.roomId || game.pin, game.questions);
}

module.exports = { planDecisionStep, applyDecisionStep };
