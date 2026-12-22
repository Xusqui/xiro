/**
 * @fileoverview Juegos con decisiones en el presentador: «Paso N» (sin total), si el paso es el último
 * (lo dice el servidor: el cliente no puede deducirlo de posición y total), el aviso de lo que decidió
 * la votación con el botón «Desempatar»/«Repetir votación», la elección del camino ('choose-path') y el
 * resumen del camino en lugar del podio. La vista compartida es core/decision-step-view.js.
 * Los juegos lineales no reciben datos de paso y siguen como siempre.
 */

import { getSocket } from './presenter-socket-config.js?v=20260922172926';
import { getSessionId, getCurrentQuestionIndex, getTotalQuestions } from './presenter-state.js?v=20260922172926';
import { hideAbandonButton } from './presenter-utils.js?v=20260922172926';

const NEXT_ICONS = { runoff: 'fa-code-branch', repeat: 'fa-rotate-right' };

/** Paso en pantalla: { isFinalStep, decisionStep } o null en los juegos lineales */
let stepInfo = null;
/** Decisión revelada del paso en pantalla */
let currentDecision = null;
/** Resumen del camino recibido antes de 'game-ended' */
let pathSummary = null;

const view = () => window.XiroDecisionStep;

/** @returns {boolean} Si el paso en pantalla es el último de la partida */
export function isLastStep() {
    if (stepInfo) return stepInfo.isFinalStep === true;
    return getCurrentQuestionIndex() >= getTotalQuestions() - 1;
}

/**
 * Texto del botón que termina la partida.
 * @param {string} rankingLabel - Texto de siempre («Ver Ránking»)
 * @returns {string}
 */
export function lastStepLabel(rankingLabel) {
    return stepInfo ? _t('common.decisions.next_summary', null, 'Ver el camino') : rankingLabel;
}

/** @returns {[string, string]|null} Texto e icono de «Siguiente» tras un empate o sin votos, o null */
export function decisionNextLabel() {
    const label = view()?.nextLabel(currentDecision);
    if (!label) return null;
    return [label, NEXT_ICONS[view().nextAction(currentDecision)]];
}

/** @returns {boolean} Si la partida en curso es un juego con decisiones */
export function isDecisionGame() {
    return stepInfo !== null;
}

/** @returns {boolean} Si la partida terminó con resumen del camino (juego con decisiones) */
export function hasPathSummary() {
    return pathSummary !== null;
}

/** Pinta el resumen del camino en el escenario, con el botón de volver a los juegos. */
export function renderPathSummary() {
    const lobbyMain = document.getElementById('lobby-main');
    if (!lobbyMain || !pathSummary) return;
    view()?.clear();
    lobbyMain.style.display = 'flex';
    lobbyMain.innerHTML = '';
    // Panel oscuro propio para el proyector, sobre el fondo del presentador
    const box = view()?.showSummary(pathSummary, lobbyMain, { stage: true });
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.presenterAction = 'conclude-and-home';
    button.className = 'xds-summary__home';
    button.textContent = _t('presenter.podio.show_games', null, 'Mostrar juegos');
    (box || lobbyMain).appendChild(button);
    hideAbandonButton();
}

function applyStepInfo(data) {
    stepInfo = data?.decisionStep ? { isFinalStep: data.isFinalStep === true, decisionStep: data.decisionStep } : null;
    currentDecision = null;
    view()?.hideDecision();
    view()?.showStep(stepInfo?.decisionStep);
}

function choosePath(option) {
    getSocket().emit('choose-path', { roomIdOrPin: getSessionId(), fromIndex: getCurrentQuestionIndex(), option });
}

/**
 * Resultados revisados de otra diapositiva que llegan tarde (dos revisiones seguidas): no se pintan.
 * @param {Object} data - Payload de 'reveal-answer'
 * @returns {boolean}
 */
export function isStaleReviewReveal(data) {
    if (data?.review !== true || !Number.isInteger(data.reviewIndex)) return false;
    return data.reviewIndex !== getCurrentQuestionIndex();
}

function applyRevealDecision(data) {
    if (!stepInfo || !data?.decision || isStaleReviewReveal(data)) return;
    currentDecision = data.decision;
    if (typeof data.isFinalStep === 'boolean') stepInfo.isFinalStep = data.isFinalStep;
    // Un empate ya resuelto llega con `chosen` y la vista lo muestra sin botones; sin él (también al volver
    // a la frontera en revisión) aún hay que elegir
    view()?.showDecision(data.decision, { labels: data.decisionLabels || [], onChoose: choosePath });
}

/**
 * Reconexión del presentador: el paso y, si ya se votó, lo decidido (con la elección pendiente).
 * @param {Object} gameState - gameState del snapshot de reconexión
 */
export function applyDecisionSnapshot(gameState) {
    applyStepInfo(gameState);
    applyRevealDecision(gameState);
}

function notifyIfPending(data) {
    if (['redis-unavailable', 'end-failed'].includes(data?.message)) return view()?.retryChoice();
    // Otro mando ya eligió otra opción: se muestra la elegida, sin botones, y «Siguiente» sigue el camino
    if (data?.message === 'choice-taken' && data.decision) {
        applyRevealDecision(data);
        return;
    }
    if (data?.message !== 'decision-pending') return;
    // Empate recalculado al avanzar (el revelado llegó sin decisión): sus botones, para elegir
    if (data.decision) applyRevealDecision(data);
    view()?.notifyPending();
}

/**
 * Se registra antes que los demás manejadores del juego: así el paso ya está guardado cuando se pinta
 * la diapositiva o el botón «Siguiente».
 * @param {Object} socket - Socket del presentador
 */
export function registerDecisionSocket(socket) {
    socket.on('game-started', data => {
        pathSummary = null;
        applyStepInfo(data);
    });
    socket.on('new-question', applyStepInfo);
    socket.on('reveal-answer', applyRevealDecision);
    socket.on('next-question-error', notifyIfPending);
    socket.on('choose-path-error', notifyIfPending);
    socket.on('decision-path-summary', data => {
        pathSummary = data;
    });
}
