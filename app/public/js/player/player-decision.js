/**
 * @fileoverview Móvil con juegos con decisiones: «Paso N», aviso de segunda votación o repetición,
 * aviso de lo que decidió la votación (sin botones: elige el presentador) y, al terminar, el resumen
 * del camino en lugar de la posición final (estos juegos no dan puntos ni posición).
 * La vista compartida es core/decision-step-view.js.
 */

import { socket } from './player-socket-config.js?v=20260922172926';
import { markGameConcluded, redirectIfConcluded } from './player-game-concluded.js?v=20260922172926';

let hasPathSummary = false;
/** Paso en pantalla y aviso visible: se vuelven a colgar cuando una pantalla reescribe el body */
let shownStep = null;
let shownNotice = null;
let bodyObserver = null;
/** Opciones del paso en pantalla y voto de este jugador en cada paso (número → texto de la opción) */
let shownOptions = [];
// número de paso → { optionId, label, token }; token: para descartar justo ese voto si el servidor lo rechaza
let myVotes = {};
let voteCounter = 0;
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

/** Opciones del paso tal como se ven en el móvil (en un desempate, solo las empatadas). */
function optionsOf(step, question) {
    return step && Array.isArray(question?.options) ? question.options : [];
}

function onStep(data) {
    shownOptions = optionsOf(data?.decisionStep, data?.question);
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
    const box = view()?.showSummary(data, null, { mine: myVotes });
    if (box) appendFarewell(box);
}

/** Cierre del móvil: la partida terminó y puede salir sin esperar al presentador. */
function appendFarewell(box) {
    const note = document.createElement('p');
    note.className = 'xds-summary__note';
    note.textContent = _t('common.decisions.summary_end_note', null, 'La partida ha terminado');
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'xds-summary__home';
    exit.textContent = _t('common.decisions.summary_exit', null, 'Salir');
    exit.addEventListener('click', () => {
        markGameConcluded();
        redirectIfConcluded();
    });
    box.appendChild(note);
    box.appendChild(exit);
}

/**
 * Apunta el voto de este jugador en el paso en pantalla (para «Tu voto» del resumen final).
 * @param {number} index - Índice de la opción tal como se ve en el móvil
 * @returns {string|null} Marca del voto, para descartarlo si el servidor lo rechaza; null si no se apuntó
 */
export function noteDecisionVote(index) {
    if (!shownStep) return null;
    const option = shownOptions[index];
    const label = option && typeof option === 'object' ? option.optionText || option.text : option;
    if (typeof label !== 'string' || !label) return null;
    voteCounter += 1;
    const token = `vote-${voteCounter}`;
    myVotes[shownStep.number] = { optionId: option?.id ?? null, label, token };
    return token;
}

/**
 * Quita un voto que el servidor no contó (rechazado o de una pregunta que ya pasó). Solo ese voto:
 * si después se volvió a votar en el mismo paso, el nuevo se queda.
 * @param {string|null|undefined} token - Marca que devolvió noteDecisionVote
 */
export function discardDecisionVote(token) {
    if (!token) return;
    Object.keys(myVotes).forEach(number => {
        if (myVotes[number].token === token) delete myVotes[number];
    });
}

/**
 * Reconexión: vuelve a mostrar el paso y, si ya se votó, lo decidido.
 * @param {Object} gameState - gameState del snapshot de reconexión
 */
export function applyDecisionState(gameState) {
    if (!gameState?.decisionStep) return;
    // La reconexión pinta la pregunta sin pasar por onStep: sus opciones, para apuntar el voto
    shownOptions = optionsOf(gameState.decisionStep, gameState.currentQuestion);
    const notice = gameState.decision ? { decision: gameState.decision, labels: gameState.decisionLabels || [] } : null;
    showStepAndNotice(gameState.decisionStep, notice);
}

/** Registra los eventos de los juegos con decisiones (después de los que pintan cada pantalla). */
export function registerDecisionEvents() {
    socket.on('game-started', data => {
        hasPathSummary = false;
        myVotes = {};
        onStep(data);
    });
    socket.on('new-question', onStep);
    socket.on('reveal-answer', onReveal);
    socket.on('decision-path-summary', onPathSummary);
}
