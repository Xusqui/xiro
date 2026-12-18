/**
 * @fileoverview Socket handlers del presentador - Parte 2
 * Manejo de juego, respuestas, timer y fin de partida
 */

import { getSocket } from './presenter-socket-config.js?v=20260922172926';
import { publishCurrentCountdown } from './presenter-question-timer.js?v=20260922172926';
import {
    setTotalQuestions,
    setCurrentQuestionIndex,
    getPlayersData,
    setPlayerData,
    updatePlayerData,
    getSessionId,
    getTeamConfig,
    setConnectedPlayers,
    setTotalPlayers,
    getCurrentQuestionIndex
} from './presenter-state.js?v=20260922172926';
import {
    renderPregunta,
    renderCommentSlide,
    renderInfoSlide,
    renderTextSlide,
    renderImageSlide,
    renderTextImageSlide,
    renderVideoSlide,
    renderCanvasSlide,
    renderHowToSlide,
    stopHowTo,
    updatePlayersPanel,
    removeFloatingCards,
    renderPodio
} from './presenter-game-ui.js?v=20260922172926';
import { registerWordCloudSocket } from './presenter-wordcloud-socket.js?v=20260922172926';
import { handleRevealAnswer, cleanupRevealElements } from './presenter-reveal.js?v=20260922172926';
import {
    registerDecisionSocket,
    hasPathSummary,
    renderPathSummary,
    isStaleReviewReveal
} from './presenter-decision.js?v=20261217120000';
import { updateAnswerCounter } from './presenter-answer-counter.js?v=20260922172926';
import { hideWaitingPanelNow, renderWaitingPanel } from './presenter-waiting-panel.js?v=20260922172926';
import { mostrarModalMensaje } from '../shared/modal.js?v=20260922172926';
import { currentSlideFooterText } from '../core/slide-footer-dom.js?v=20261017120000';
import { stopActiveVideo } from './presenter-slide-video.js?v=20261019120000';
import { planVideoPreloads, advanceVideoPreloads } from './presenter-video-preloader.js?v=20261019120000';
import { syncPrevButton, lockActivityPoints } from './presenter-slide-nav.js?v=20261026120000';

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

/** Marca la respuesta del jugador; false si no está en playersData. */
function applyAnswerResult(playersData, answer) {
    const { nickname, isCorrect, totalScore, streakInfo } = answer;
    const player = playersData[nickname];
    if (!player) return false;
    player.answered = true;
    player.correct = isCorrect;
    if (typeof totalScore === 'number') {
        player.score = totalScore;
    }
    if (streakInfo) {
        player.streakInfo = streakInfo;
    }
    return true;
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

/** Al terminar: sin datos de sesión ni ?session= en la URL, para que al reabrir no intente reconectar. */
function forgetFinishedSession() {
    localStorage.removeItem('xiro_presenter_sessionId');
    localStorage.removeItem('xiro_presenter_pin');
    sessionStorage.removeItem('xiro_presenter_sessionId');
    sessionStorage.removeItem('xiro_presenter_pin');
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('session');
    window.history.replaceState({}, '', cleanUrl);
    console.log('🧹 Sesión limpiada tras fin de juego');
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

    // Respuesta individual
    socket.on('answer-result', data => {
        console.log('📩 answer-result recibido (individual):', data);
        const { nickname } = data;

        const playersData = getPlayersData();
        if (applyAnswerResult(playersData, data)) {
            console.log('✅ playersData actualizado para', nickname, ':', playersData[nickname]);
            updatePlayersPanel();

            // Actualizar contador de respuestas
            updateAnswerCounter();
            renderWaitingPanel();
        } else {
            console.warn('⚠️  nickname no encontrado en playersData:', nickname);
        }
    });

    // Batch de respuestas
    socket.on('answer-result-batch', raw => {
        const data = raw._b64 ? JSON.parse(atob(raw.data)) : raw;
        console.log('📦 answer-result-batch recibido:', data);
        const playersData = getPlayersData();
        if (data.answers && Array.isArray(data.answers)) {
            data.answers.forEach(answer => applyAnswerResult(playersData, answer));
            console.log('✅ playersData actualizado en batch, total:', data.answers.length);
            updatePlayersPanel();

            // Actualizar contador de respuestas
            updateAnswerCounter();
            renderWaitingPanel();
        }
    });

    // Actualización de ranking
    socket.on('ranking-update', data => {
        if (data.ranking) {
            data.ranking.forEach(player => {
                updatePlayerData(player.nickname, { score: player.score });
            });
            updatePlayersPanel();
        }
    });

    // Revelar respuesta
    socket.on('reveal-answer', data => {
        if (isStaleReviewReveal(data)) return;
        handleRevealAnswer(data);
        syncPrevButton(data.canGoBack);
    });

    // Pausar timer
    socket.on('timer-paused', data => {
        console.log('⏸️  Frontend: timer-paused recibido', data);
        window.timerPaused = true;
        window.currentSeconds = Math.ceil(data.remainingTime);

        const timerEl = document.getElementById('timer');
        if (timerEl) {
            timerEl.classList.remove('border-plum-500');
            timerEl.classList.add('border-yellow-500', 'bg-yellow-500/20');
            timerEl.innerText = _t(window.currentSeconds);
        }

        publishCurrentCountdown();
        console.log('✅ Frontend: Timer pausado - Tiempo restante:', window.currentSeconds);
    });

    // Reanudar timer
    socket.on('timer-resumed', data => {
        console.log('▶️  Frontend: timer-resumed recibido', data);
        window.timerPaused = false;
        window.currentSeconds = Math.ceil(data.remainingTime);

        const timerEl = document.getElementById('timer');
        if (timerEl) {
            timerEl.classList.remove('border-yellow-500', 'bg-yellow-500/20');
            timerEl.classList.add('border-plum-500');
        }

        publishCurrentCountdown();
        console.log('✅ Frontend: Timer reanudado - Tiempo restante:', window.currentSeconds);
    });

    // Fin de juego
    socket.on('game-ended', (ranking, ack) => {
        console.log('🎯 game-ended recibido. Ranking:', ranking);

        stopHowTo();
        removeFloatingCards();

        // CRÍTICO: Limpiar elementos de reveal antes de mostrar podio
        cleanupRevealElements();
        syncPrevButton(false);

        forgetFinishedSession();

        // Juegos con decisiones: el resumen del camino sustituye al podio
        if (hasPathSummary()) renderPathSummary();
        else renderPodio(ranking);

        if (typeof ack === 'function') ack();
    });

    // Resultados persistidos en BD — actualizar botón de descarga con el ID real
    socket.on('results-ready', ({ sessionId: dbId }) => {
        const btn = document.getElementById('csv-download-btn');
        if (btn) {
            btn.href = `/api/results/session/${dbId}/export.csv`;
            btn.setAttribute('download', '');
            btn.removeAttribute('data-pending');
            btn.classList.remove('bg-gray-500', 'opacity-60', 'cursor-wait');
            btn.classList.add('bg-emerald-600', 'hover:bg-emerald-500');
            btn.innerHTML = _tHtml('<i class="fas fa-download mr-2"></i>Descargar resultados CSV');
        }
    });
}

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

/**
 * Pausar/reanudar timer
 */
export function togglePauseTimer() {
    console.log('🖱️  togglePauseTimer clicked');
    const socket = getSocket();
    const sessionId = getSessionId();

    console.log('📊 Estado actual:', {
        sessionId,
        timerPaused: window.timerPaused,
        socketConnected: socket?.connected
    });

    if (!sessionId) {
        console.error('❌ No hay sessionId, no se puede pausar/reanudar timer');
        return;
    }

    if (window.timerPaused) {
        console.log('▶️  Emitiendo resume-timer');
        socket.emit('resume-timer', sessionId);
    } else {
        console.log('⏸️  Emitiendo pause-timer');
        socket.emit('pause-timer', sessionId);
    }
}

/**
 * Revelar respuesta manualmente
 */
export function revealAnswerClick() {
    const socket = getSocket();
    const sessionId = getSessionId();

    if (!sessionId) {
        console.error('❌ No hay sessionId, no se puede revelar respuesta');
        return;
    }

    if (!socket || !socket.connected) {
        console.error('❌ Socket no conectado, no se puede revelar respuesta');
        return;
    }

    console.log('📤 Emitiendo reveal-answer manual:', sessionId);
    socket.emit('reveal-answer', sessionId);
}

/**
 * Asignar puntos manuales (para slides de comentario)
 */
export function assignManualPoints(nameOrTeam, points, isTeam = false) {
    const socket = getSocket();
    const sessionId = getSessionId();
    const teamConfig = getTeamConfig();
    const playersData = getPlayersData();

    if (isTeam && teamConfig && teamConfig.teams) {
        const team = teamConfig.teams.find(t => t.name === nameOrTeam);
        if (team && team.players.length > 0) {
            socket.emit('manual-points', {
                sessionId,
                nicknames: team.players,
                points
            });

            team.players.forEach(playerNick => {
                updatePlayerData(playerNick, { score: (playersData[playerNick]?.score || 0) + points });
            });

            updatePlayersPanel();
            renderCommentSlide({
                comment_text: document.querySelector('h1').textContent,
                slide_footer: currentSlideFooterText()
            });
        }
    } else {
        socket.emit('manual-points', { sessionId, nickname: nameOrTeam, points });

        updatePlayerData(nameOrTeam, { score: (playersData[nameOrTeam]?.score || 0) + points });
        updatePlayersPanel();
        renderCommentSlide({
            comment_text: document.querySelector('h1').textContent,
            slide_footer: currentSlideFooterText()
        });
    }
}
