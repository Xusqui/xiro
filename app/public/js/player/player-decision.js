/**
 * @fileoverview Móvil con juegos con decisiones: «Paso N», aviso de segunda votación o repetición,
 * aviso de lo que decidió la votación (sin botones: elige el presentador) y, al terminar, el resumen
 * del camino en lugar de la posición final (estos juegos no dan puntos ni posición).
 * La vista compartida es core/decision-step-view.js.
 */

import { socket } from './player-socket-config.js?v=20260922172926';

let hasPathSummary = false;
/** Paso en pantalla y aviso visible: se vuelven a colgar cuando una pantalla reescribe el body */
let shownStep = null;
let shownNotice = null;
let bodyObserver = null;
const view = () => window.XiroDecisionStep;

/** @returns {boolean} Si la partida terminó con resumen del camino (la posición final no se pinta) */
export function showsPathSummary() {
    return hasPathSummary;
}

function showNotice(notice) {
    if (notice?.round) view()?.showRoundNotice(notice.round);
    else if (notice?.decision) view()?.showDecision(notice.decision, { labels: notice.labels });
    else view()?.hideDecision();
}

// Las pantallas del jugador reescriben document.body.innerHTML: el paso y el aviso vuelven a ponerse
function reattach() {
    if (shownStep && !document.getElementById('decision-step-badge')) view()?.showStep(shownStep);
    if (shownNotice && !document.getElementById('decision-step-panel')) showNotice(shownNotice);
}

function watchBody() {
    if (bodyObserver || typeof MutationObserver !== 'function') return;
    bodyObserver = new MutationObserver(reattach);
    bodyObserver.observe(document.body, { childList: true });
}

function showStepAndNotice(step, notice) {
    shownStep = step || null;
    shownNotice = step ? notice : null;
    view()?.showStep(shownStep);
    showNotice(shownNotice);
    if (shownStep) watchBody();
}

function onStep(data) {
    const round = data?.question?.decisionRound;
    showStepAndNotice(data?.decisionStep, round ? { round } : null);
}

function onReveal(data) {
    if (!shownStep || !data?.decision) return;
    showStepAndNotice(shownStep, { decision: data.decision, labels: data.decisionLabels || [] });
}

function onPathSummary(data) {
    hasPathSummary = true;
    shownStep = null;
    shownNotice = null;
    view()?.clear();
    document.body.innerHTML = '';
    view()?.showSummary(data);
}

/**
 * Reconexión: vuelve a mostrar el paso y, si ya se votó, lo decidido.
 * @param {Object} gameState - gameState del snapshot de reconexión
 */
export function applyDecisionState(gameState) {
    if (!gameState?.decisionStep) return;
    const notice = gameState.decision ? { decision: gameState.decision, labels: gameState.decisionLabels || [] } : null;
    showStepAndNotice(gameState.decisionStep, notice);
}

/** Registra los eventos de los juegos con decisiones (después de los que pintan cada pantalla). */
export function registerDecisionEvents() {
    socket.on('game-started', data => {
        hasPathSummary = false;
        onStep(data);
    });
    socket.on('new-question', onStep);
    socket.on('reveal-answer', onReveal);
    socket.on('decision-path-summary', onPathSummary);
}
