/**
 * @fileoverview Eventos de socket de la pantalla del jugador relacionados con la
 * respuesta: pausa del temporizador, bloqueo por tiempo, reveal, espera del
 * equipo y resultado.
 */

import { socket } from './player-socket-config.js?v=20260922172926';
import { trackQuestionIndex } from './player-question-index.js?v=20261129120000';
import {
    applyStreakToResult,
    replacePendingStreakResult,
    buildLostStreakInfo
} from './player-streak-ui.js?v=20260922172926';
import { renderLastRankingSince } from './player-results.js?v=20260922172926';
import { enviarOrdenRespuesta, enviarMatchingRespuesta } from './player-answer.js?v=20260922172926';
import { enviarRespuestaWordSearch } from './player-answer-wordsearch.js?v=20260922172926';
import { hasActiveWordSearch } from './player-wordsearch-state.js?v=20260922172926';
import { enviarRespuestaFillBlanks } from './player-answer-fillblanks.js?v=20260922172926';
import { hasActiveFillBlanks } from './player-fillblanks-state.js?v=20260922172926';
import { isTeamFillBlanks } from './player-fillblanks-team.js?v=20260922172926';
import { enviarRespuestaHotspot } from './player-answer-hotspot.js?v=20261121150000';
import { enviarRespuestaTriangle } from './player-answer-triangle.js?v=20261207120000';
import { buildAnswerResultHTML } from './player-answer-result.js?v=20261119180000';
import { teamRosterHtml } from './player-team-roster-view.js?v=20261212120000';
import {
    appendCorrectAnswerToResult,
    rememberReveal,
    getRememberedReveal,
    timeUpScreenHtml
} from './player-reveal-correct.js?v=20261119180000';
import {
    setCanAnswer,
    getHaRespondido,
    setPendingAnswer,
    setSendingAnswer,
    setResultReceived,
    getCurrentOrder,
    getCurrentMatches,
    clearOrderAutoSendTimer,
    clearMatchAutoSendTimer,
    startOrderAutoSendTimer,
    getCurrentSlideType,
    getStreakInfo
} from './player-state.js?v=20260922172926';
import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import { t } from '../core/translate.js?v=20261105120000';
import { showWordCloudResult, isWordCloudResultShown } from './player-wordcloud-result.js?v=20261128000000';

function wordCloudLabels() {
    return { empty: t('player.wordcloud.empty', 'Nadie escribió palabras') };
}

/** Nube de palabras: al revelar, el jugador ve la nube final en lugar de «Tiempo agotado». */
function revealWordCloud(data) {
    if (data && data.wordCloud) showWordCloudResult(data.wordCloud, wordCloudLabels());
}

/** Nube en directo: solo la ve quien ya envió sus palabras (el servidor solo se la manda a ellos). */
function onWordCloudUpdate(data) {
    if (isWordCloudResultShown()) showWordCloudResult(data, wordCloudLabels());
}

function onTimerPaused(data) {
    console.log('⏸️ Timer pausado por presentador', data);
    clearOrderAutoSendTimer();
    clearMatchAutoSendTimer();
}

function onTimerResumed(data) {
    console.log('▶️ Timer reanudado por presentador', data);
    const remaining = data?.remainingTime;
    if (remaining > 0 && !getHaRespondido()) {
        if (getCurrentOrder()) {
            startOrderAutoSendTimer(remaining);
        } else if (getCurrentMatches()) {
            window.startMatchAutoSendTimer?.(remaining);
        }
    }
}

// Tipos con una respuesta «puesta» en pantalla (chincheta, reparto): se envía aunque no se pulsara
// «Enviar»; sin nada puesto su función no envía.
const PLACED_ANSWER_SENDERS = Object.freeze({ hotspot: enviarRespuestaHotspot, triangle: enviarRespuestaTriangle });

function sendPlacedAnswer() {
    const type = getCurrentSlideType();
    if (getHaRespondido() || !Object.prototype.hasOwnProperty.call(PLACED_ANSWER_SENDERS, type)) return;
    PLACED_ANSWER_SENDERS[type](true);
}

/** Tiempo agotado (o todos respondieron): se bloquean las respuestas. */
function onBlockedAnswer(data) {
    console.log('⏱️ Respuestas bloqueadas:', data);
    clearOrderAutoSendTimer();
    clearMatchAutoSendTimer();

    // Auto-enviar orden actual antes de bloquear (captura puntuación parcial)
    if (!getHaRespondido() && getCurrentOrder()) {
        enviarOrdenRespuesta(true);
    }

    // Auto-enviar emparejamiento actual antes de bloquear
    if (!getHaRespondido() && getCurrentMatches()) {
        enviarMatchingRespuesta(true);
    }

    // Sopa de letras: enviar las palabras encontradas hasta ahora
    if (!getHaRespondido() && hasActiveWordSearch()) {
        enviarRespuestaWordSearch(true);
    }

    // Completa la frase en equipos: cuentan los huecos ya validados (sin bonus de tiempo).
    // En individual, sin ENVIAR no hay puntos: no se envía nada.
    if (!getHaRespondido() && hasActiveFillBlanks() && isTeamFillBlanks()) {
        enviarRespuestaFillBlanks(true);
    }

    sendPlacedAnswer();

    setCanAnswer(false);

    if (getCurrentSlideType() === 'info' || getCurrentSlideType() === 'comment' || getCurrentSlideType() === 'text') {
        return;
    }

    // Nube de palabras: el jugador puede haber enviado palabras o no, pero no hay «tiempo agotado»;
    // la pantalla se queda hasta que llegue la nube final con el reveal
    if (getCurrentSlideType() === 'word_cloud') return;

    // reveal-answer puede llegar antes (viaja por otro canal de Redis entre
    // workers): no sustituir la pantalla con la respuesta por la de espera
    if (!getHaRespondido() && !document.querySelector('[data-reveal-shown]')) {
        const timeUpHTML = timeUpScreenHtml();
        const currentStreak = getStreakInfo();
        if (currentStreak?.isInStreak) {
            // Racha perdida por tiempo agotado — mostrar animación y ocultar badge
            applyStreakToResult(buildLostStreakInfo(currentStreak), timeUpHTML);
        } else {
            document.body.innerHTML = _tHtml(timeUpHTML);
        }
    }
}

/**
 * Reveal: quien no respondió ve "tiempo agotado" con la respuesta correcta;
 * a quien ya respondió se le añade bajo su resultado si no la enseñaba.
 */
function onRevealAnswer(data) {
    if (getCurrentSlideType() === 'info' || getCurrentSlideType() === 'comment' || getCurrentSlideType() === 'text') {
        return;
    }
    // Aunque ya haya enviado: si era el envío automático y el servidor lo rechaza por
    // tarde, player-answer.js la usa para la pantalla de tiempo agotado
    rememberReveal(data);
    if (getCurrentSlideType() === 'word_cloud') {
        revealWordCloud(data);
        return;
    }
    if (getHaRespondido()) {
        appendCorrectAnswerToResult(data);
        return;
    }

    const revealHTML = timeUpScreenHtml(data || {});

    // blocked-answer llega justo antes y puede haber lanzado la animación de racha
    // perdida: se deja terminar y al acabar muestra esta pantalla (no "Esperando
    // resultados"). El ranking llega durante la animación y se pinta al final.
    const revealedAt = Date.now();
    if (replacePendingStreakResult(revealHTML, () => renderLastRankingSince(revealedAt))) {
        return;
    }

    document.body.innerHTML = _tHtml(revealHTML);
}

/** Modo equipos: respuesta enviada, a la espera del resto del equipo. */
function onAnswerPending(data) {
    console.log('⏳ Esperando al equipo:', data);
    // Llega una actualización por cada compañero que responde: comparar con la fila en pantalla
    // para animar solo los recién llegados. En una pregunta nueva no hay fila y no se anima nada.
    const rosterOnScreen = document.querySelector('.team-roster');
    const previousAnswered = rosterOnScreen ? rosterOnScreen.getAttribute('data-answered') : undefined;

    document.body.innerHTML = _tHtml(`
        <div class="team-waiting-container">
            <div class="team-waiting-icon">
                <i class="fas fa-users"></i>
                <div class="team-checkmark">
                    <i class="fas fa-check"></i>
                </div>
            </div>
            <h2>${_t('player.answer.sent', null, '¡Respuesta Enviada!')}</h2>
            <div class="team-waiting-info">
                <p class="team-waiting-label">${_t('player.answer.waiting_team', null, 'Esperando a tu equipo...')}</p>
                <p class="team-waiting-name">${escapeHtml(data.teamName)}</p>
                <div class="team-waiting-count">
                    <span class="count-answered">${data.answered}</span>
                    <span class="count-separator">/</span>
                    <span class="count-total">${data.total}</span>
                </div>
                <p class="team-waiting-subtext">${_t('player.answer.players_answered', null, 'jugadores han respondido')}</p>
            </div>
            ${teamRosterHtml({ answered: data.answered, total: data.total, previousAnswered })}
        </div>
    `);
}

function onAnswerResult(data, ack) {
    const receivedAt = Date.now();
    console.log('📥 answer-result recibido', {
        hasMultipleChoiceDetails: !!data.multipleChoiceDetails,
        correct: data.correct,
        points: data.points,
        dataKeys: Object.keys(data)
    });
    setResultReceived(true);
    const resultHTML = buildAnswerResultHTML(data);

    // Confirmar recepción y resetear estado
    setPendingAnswer(null);
    setSendingAnswer(false);
    setResultReceived(false);
    if (typeof ack === 'function') ack();

    // Mostrar resultado (con animación de racha si corresponde)
    applyStreakToResult(data.streak, resultHTML, () => {
        renderLastRankingSince(receivedAt);
        const reveal = getRememberedReveal();
        if (reveal?.at >= receivedAt) appendCorrectAnswerToResult(reveal.data);
    });
}

/**
 * Registrar eventos relacionados con respuestas
 */
export function registerAnswerEvents() {
    trackQuestionIndex(socket);
    socket.on('timer-paused', onTimerPaused);
    socket.on('timer-resumed', onTimerResumed);
    socket.on('blocked-answer', onBlockedAnswer);
    socket.on('reveal-answer', onRevealAnswer);
    socket.on('answer-pending', onAnswerPending);
    socket.on('answer-result', onAnswerResult);
    socket.on('word-cloud-update', onWordCloudUpdate);
}
