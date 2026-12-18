/**
 * @fileoverview Revisión de una pregunta ya revelada de un juego personalizado
 * (el presentador ha vuelto atrás). El servidor emite 'question-review' a todos con
 * la solución; cada jugador pide su propio resultado con 'get-review-state' (ack).
 * Al reconectar en revisión, player-reconnection.js llama a requestReviewState.
 */

import { socket } from './player-socket-config.js?v=20260922172926';
import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import { correctAnswerBlockHtml, forgetReveal } from './player-reveal-correct.js?v=20261119180000';
import { cancelStreakAnimation } from './player-streak-ui.js?v=20260922172926';
import {
    setCanAnswer,
    setHaRespondido,
    setPendingAnswer,
    setSendingAnswer,
    clearOrderAutoSendTimer,
    clearMatchAutoSendTimer
} from './player-state.js?v=20260922172926';
import { reviewScreenHtml } from './player-review-view.js?v=20261024180000';

function renderReview(state) {
    document.body.innerHTML = _tHtml(reviewScreenHtml(state, { escapeHtml, correctAnswerBlockHtml }));
}

/** La pregunta ya se jugó: nada de respuestas pendientes ni envíos automáticos. */
function closeAnswering() {
    cancelStreakAnimation();
    window.XiroRandomPointsOverlay?.hide();
    forgetReveal();
    clearOrderAutoSendTimer();
    clearMatchAutoSendTimer();
    setPendingAnswer(null);
    setSendingAnswer(false);
    setHaRespondido(true);
    setCanAnswer(false);
}

/** Número de la última petición de revisión: solo se pinta su respuesta (dos revisiones seguidas). */
let latestReviewRequest = 0;

// La revisión ya pasó: el presentador revisa otra diapositiva ('stale-review', llegará con su propio aviso) o
// la partida salió de revisión ('not-in-review'); pintar la diapositiva de reserva taparía la actual
const OUTDATED_REASONS = new Set(['stale-review', 'not-in-review']);

/** Si la respuesta es de otra diapositiva que la pedida (se sabe cuál cuando llega con 'question-review'). */
function isOtherSlide(response, fallback) {
    return Number.isInteger(fallback?.currentIndex) && response.currentIndex !== fallback.currentIndex;
}

/**
 * Pide al servidor la revisión con el resultado propio y la pinta.
 * @param {Object|null} [fallback] - Lo que ya se sabe (sin resultado) por si la petición falla
 */
export function requestReviewState(fallback = null) {
    closeAnswering();
    const requestNumber = ++latestReviewRequest;
    socket.emit('get-review-state', {}, response => {
        if (requestNumber !== latestReviewRequest) return;
        if (response?.ok) {
            if (!isOtherSlide(response, fallback)) renderReview(response);
            return;
        }
        if (fallback && !OUTDATED_REASONS.has(response?.reason)) renderReview({ ...fallback, result: null });
    });
}

/** Otra diapositiva o pregunta ya está en pantalla: la respuesta de una revisión pedida antes no la tapa. */
function forgetPendingReview() {
    latestReviewRequest++;
}

function onQuestionReview(data) {
    // La solución ya está aquí: se pinta mientras llega el resultado propio
    closeAnswering();
    renderReview({ ...data, result: null });
    requestReviewState(data);
}

export function registerReviewEvents() {
    socket.on('question-review', onQuestionReview);
    socket.on('new-question', forgetPendingReview);
}
