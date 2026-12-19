/**
 * @fileoverview Socket handlers del presentador - Parte 2
 * Manejo de juego, respuestas, timer y fin de partida
 */

import { getSocket } from './presenter-socket-config.js?v=20260922172926';
import { getSessionId, getCurrentQuestionIndex, setTotalQuestions, setCurrentQuestionIndex, getPlayersData, setPlayerData, setConnectedPlayers, setTotalPlayers } from './presenter-state.js?v=20260922172926';
import { renderPregunta, renderCommentSlide, renderInfoSlide, renderTextSlide, renderImageSlide, renderTextImageSlide, renderVideoSlide, renderCanvasSlide, renderHowToSlide, stopHowTo, updatePlayersPanel, removeFloatingCards } from './presenter-game-ui.js?v=20260922172926';
import { registerWordCloudSocket } from './presenter-wordcloud-socket.js?v=20260922172926';
import { handleRevealAnswer, cleanupRevealElements } from './presenter-reveal.js?v=20260922172926';
import { registerDecisionSocket, isStaleReviewReveal } from './presenter-decision.js?v=20261217120000';
import { mostrarModalMensaje } from '../shared/modal.js?v=20260922172926';
import { stopActiveVideo } from './presenter-slide-video.js?v=20261019120000';
import { planVideoPreloads, advanceVideoPreloads } from './presenter-video-preloader.js?v=20261019120000';
import { syncPrevButton, lockActivityPoints } from './presenter-slide-nav.js?v=20261026120000';
import { registerRoundEvents } from './presenter-round-events.js';
import { togglePauseTimer, revealAnswerClick, assignManualPoints } from './presenter-game-controls.js';
import { hideWaitingPanelNow } from './presenter-waiting-panel.js?v=20260922172926';

export { togglePauseTimer, revealAnswerClick, assignManualPoints };
/**
 * Siguiente pregunta
 */
export function nextQuestionClick() {
    const socket = getSocket();
    const sessionId = getSessionId();

    console.log('👆 Click en siguiente pregunta', { sessionId, hasSocket: !!socket });

    if (!sessionId) {
        console.error('❌ sessionId is null/undefined - cannot emit next-question');
        return;
    }

    if (!socket || !socket.connected) {
        console.error('❌ Socket not connected - cannot emit next-question');
        return;
    }

    console.log('📤 Emitiendo next-question:', sessionId);
    hideWaitingPanelNow();
    removeFloatingCards();
    socket.emit('next-question', sessionId, getCurrentQuestionIndex());
}

const SLIDE_RENDERERS = {
    comment: renderCommentSlide,
    info: renderInfoSlide,
    text: renderTextSlide,
    image: renderImageSlide,
    'text-image': renderTextImageSlide,
    video: renderVideoSlide,
    canvas: renderCanvasSlide,
    howto: renderHowToSlide
};

/**
 * Diapositiva según slide_type; si no lo es, pregunta (y se permite el ranking).
 * `review`: pregunta ya jugada que se revisa (juegos personalizados), sin cuenta atrás.
 */
function renderSlideOrQuestion(question, { review = false } = {}) {
    // El vídeo de la diapositiva anterior deja de sonar y libera su memoria
    stopActiveVideo();
    stopHowTo();

    const renderSlide = Object.hasOwn(SLIDE_RENDERERS, question.slide_type)
        ? SLIDE_RENDERERS[question.slide_type]
        : null;
    if (renderSlide) {
        renderSlide(question);
        if (review && question.slide_type === 'comment') lockActivityPoints();
        return;
    }
    window.canShowRanking = true;
    renderPregunta(question, { review });
}

function resetAnswerState(playersData) {
    Object.keys(playersData).forEach(nick => {
        playersData[nick].answered = false;
        playersData[nick].correct = null;
    });
}

/**
 * Avance rechazado (otro mando o un doble clic ya avanzó): seguir con la pregunta del servidor.
 * @param {Object} socket - Socket del presentador
 * @returns {void}
 */
function registerNextQuestionError(socket) {
    socket.on('next-question-error', data => {
        if (Number.isInteger(data?.currentIndex)) setCurrentQuestionIndex(data.currentIndex);
    });
}

/**
 * Registrar manejadores de socket para el juego
 */
export function registerGameSocketHandlers() {
    const socket = getSocket();
    // Los juegos con decisiones van primero: el paso queda guardado antes de pintar
    [registerDecisionSocket, registerWordCloudSocket, registerNextQuestionError].forEach(register => register(socket));

    // Error al iniciar juego
    socket.on('game-start-error', data => {
        console.error('❌ Error al iniciar juego:', data);
        // El servidor manda el texto en castellano: se traduce por código y, si el
        // código no tiene clave, se muestra tal cual
        const message = data.code
            ? _t(`presenter.session.start_error.${data.code}`, data.params || null, data.message)
            : data.message;
        mostrarModalMensaje(
            _t('presenter.session.start_error_title', null, 'Error al iniciar el juego'),
            message,
            'error'
        );
    });

    // Juego iniciado
    socket.on('game-started', (data, ack) => {
        window.XiroGameIntro?.release(); // abrir el iris de la intro sobre lo que se pinta ahora
        window.isTrivialGame = false;
        setTotalQuestions(data.totalQuestions);
        setCurrentQuestionIndex(data.currentIndex);

        // Resetear estado de respuestas
        const playersData = getPlayersData();
        const lobbyPlayers = Array.isArray(data.players) ? data.players.filter(nick => nick && nick !== 'HOST') : [];
        if (lobbyPlayers.length > 0) {
            setConnectedPlayers(lobbyPlayers);
            setTotalPlayers(lobbyPlayers.length);
            lobbyPlayers.forEach(nick => {
                if (!playersData[nick]) {
                    setPlayerData(nick, { score: 0, answered: false, correct: null });
                }
            });
        }
        resetAnswerState(playersData);

        renderSlideOrQuestion(data.firstQuestion);
        syncPrevButton(false); // la primera diapositiva no tiene anterior
        // Después de pintar: así el vídeo de la primera diapositiva no se descarta
        planVideoPreloads(data.questions, data.currentIndex);

        updatePlayersPanel();

        if (typeof ack === 'function') ack();
    });

    // Intro con el logo y cuenta atrás antes de la partida (solo aquí lleva sonido)
    socket.on('game-intro', payload => {
        window.XiroGameIntro?.show(payload, { sound: true });
    });

    // Nueva pregunta
    socket.on('random-points-reveal', payload => {
        window.XiroGameIntro?.release();
        window.XiroRandomPointsOverlay?.show(payload);
    });

    socket.on('new-question', (data, ack) => {
        // La pregunta ya está aquí: retirar la pantalla de puntuación aleatoria
        window.XiroRandomPointsOverlay?.hide();

        // CRÍTICO: Deshabilitar ranking antes de eliminar tarjetas
        window.canShowRanking = false;

        removeFloatingCards();

        // CRÍTICO: Limpiar elementos de reveal (ranking y justificación)
        cleanupRevealElements();

        // Resetear estado de respuestas
        const playersData = getPlayersData();
        resetAnswerState(playersData);
        updatePlayersPanel();

        setTotalQuestions(data.totalQuestions);
        setCurrentQuestionIndex(data.currentIndex);

        renderSlideOrQuestion(data.question, { review: Boolean(data.review) });
        advanceVideoPreloads(data.currentIndex);
        // Juegos personalizados: «Anterior» en diapositivas (las preguntas, al revelar)
        syncPrevButton(data.canGoBack);

        if (typeof ack === 'function') ack();
    });

    // Revelar respuesta
    socket.on('reveal-answer', data => {
        if (isStaleReviewReveal(data)) return;
        handleRevealAnswer(data);
        syncPrevButton(data.canGoBack);
    });

    registerRoundEvents(socket);
}
