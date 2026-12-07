/**
 * @fileoverview Envío de «El Triángulo»: manda tres porcentajes que suman 100.
 * Sin reparto no hay envío. Al agotarse el tiempo se envía el reparto puesto (blocked-answer).
 */

import { setBodyHTML } from './player-streak-ui.js?v=20260922172926';
import { enviarPendiente } from './player-answer.js?v=20260922172926';
import {
    getSessionId,
    getNickname,
    getCanAnswer,
    setHaRespondido,
    getPendingAnswer,
    setPendingAnswer,
    getSendingAnswer,
    getPin
} from './player-state.js?v=20260922172926';
import { trianglePayload } from './player-triangle-state.js?v=20261207120000';

function createRequestId() {
    return `ans_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Envía el reparto del jugador.
 * @param {boolean} [isAuto=false] - true al agotarse el tiempo (blocked-answer): manda el reparto puesto
 */
export function enviarRespuestaTriangle(isAuto = false) {
    // Tiempo agotado: solo el envío automático puede mandar el reparto
    if (!getCanAnswer() && !isAuto) return;
    if (getPendingAnswer() || getSendingAnswer() || !getNickname()) return;
    const room = getSessionId() ? { sessionId: getSessionId() } : { pin: getPin() };
    const payload = trianglePayload(room, getNickname(), createRequestId());
    if (!payload) return;

    setHaRespondido(true);
    setPendingAnswer({ payload, playerAnswer: payload.mix, isAuto });
    if (isAuto) {
        enviarPendiente();
        return;
    }
    setBodyHTML(`
        <div class="answer-loading-container">
            <div class="spinner spinner-purple"></div>
            <h2>${_t('player.answer.sending_answer', null, 'Enviando tu respuesta...')}</h2>
        </div>
    `);
    enviarPendiente();
}
