/* global TVApp */
window.TVApp = window.TVApp || {};
window.TVApp.Main = (function () {
    'use strict';

    var state = window.TVApp.State;
    var initAudio = window.TVApp.Audio.initAudio;
    var playTick = window.TVApp.Audio.playTick;
    var unlockAudioContext = window.TVApp.Audio.unlockAudioContext;
    var showTvModal = window.TVApp.Utils.showTvModal;
    var renderCommentSlide = window.TVApp.RenderSlides.renderCommentSlide;

    function finalizarJuego() {
        if (!state.sessionId || !window.TVApp.socket) return;
        window.TVApp.ConfirmModal.show(
            _t('tv.game.end', null, 'Finalizar partida'),
            _t('tv.game.end_msg', null, 'Se enviara el ranking final a todos los jugadores. ¿Continuar?'),
            function () {
                if (window.isTrivialGame) {
                    window.TVApp.socket.emit('trivial-end-game', { roomId: state.sessionId });
                } else {
                    window.TVApp.socket.emit('end-game', { roomIdOrPin: state.sessionId, reason: 'manual' });
                }
            }
        );
    }

    /** Cierra la partida sin podio; 'game-abandoned' devuelve la TV al selector de PIN. */
    function cerrarPartida() {
        window.TVApp.socket.emit('abandon-game', { roomIdOrPin: state.sessionId, reason: 'abandoned' });
    }

    function abortarJuego() {
        if (!state.sessionId || !window.TVApp.socket) return;
        window.TVApp.ConfirmModal.show(
            _t('tv.game.abort', null, 'Abortar partida'),
            _t(
                'tv.game.abort_msg',
                null,
                'Se desconectara a todos los jugadores y volveras al selector de PIN. ¿Continuar?'
            ),
            cerrarPartida
        );
    }

    // Funciones de partida; las acciones delegadas (tv-actions.js) las llaman vía TVApp.Main
    // En TV/navegadores antiguos requestFullscreen devuelve undefined (no promesa) o lanza;
    // nada de esto puede impedir que la partida empiece.
    function entrarPantallaCompleta() {
        try {
            var root = document.documentElement;
            var request = root.requestFullscreen || root.webkitRequestFullscreen;
            var result = request ? request.call(root) : null;
            if (result && typeof result.catch === 'function') result.catch(function () {});
        } catch (e) {
            /* sin pantalla completa */
        }
    }

    function empezar() {
        entrarPantallaCompleta();

        try {
            initAudio();
            playTick();
            unlockAudioContext();
        } catch (e) {
            /* audio no disponible: la partida sigue */
        }

        if (window.TVApp.socket && state.sessionId) {
            if (state.gameType === 'trivial') {
                window.TVApp.socket.emit('trivial-start', {
                    roomId: state.sessionId,
                    isTeamMode: state.isTeamMode,
                    teamConfig: state.teamConfig
                });
            } else {
                window.TVApp.socket.emit('start-game', state.sessionId);
            }
        }
    }

    function togglePauseTimer() {
        if (!state.sessionId || !window.TVApp.socket) return;
        window.TVApp.socket.emit(state.timerPaused ? 'resume-timer' : 'pause-timer', state.sessionId);
    }

    function assignManualPoints(nickname, points) {
        if (!state.sessionId || !window.TVApp.socket) return;
        window.TVApp.socket.emit('manual-points', { sessionId: state.sessionId, nickname: nickname, points: points });
        if (state.playersData[nickname]) {
            state.playersData[nickname].score = (state.playersData[nickname].score || 0) + points;
            var commentText = document.querySelector('.comment-text');
            var footerText = document.querySelector('.slide-footer-text');
            if (commentText)
                renderCommentSlide({
                    comment_text: commentText.textContent,
                    slide_footer: footerText ? footerText.textContent : null
                });
        }
    }

    function nextQuestion() {
        if (!state.sessionId || !window.TVApp.socket) return;
        window.TVApp.socket.emit('next-question', state.sessionId, state.currentQuestionIndex);
    }

    // Juegos personalizados: «Anterior» (el servidor decide si se puede)
    function previousSlide() {
        if (!state.sessionId || !window.TVApp.socket) return;
        window.TVApp.socket.emit('previous-slide', state.sessionId);
    }

    function volverAJuegos() {
        window.location.href = '/tv.html';
    }

    // Igual que concluirJuegoYVolver del presentador: avisa al servidor para que los
    // jugadores pasen ya a "Juego concluido". El servidor no confirma (sin ack), así que
    // se da un margen breve para que el mensaje salga antes de recargar la página.
    function concluirYVolver() {
        if (window.TVApp.socket && state.sessionId) {
            window.TVApp.socket.emit('abandon-game', { roomIdOrPin: state.sessionId, reason: 'concluded' });
            setTimeout(volverAJuegos, 300);
            return;
        }
        volverAJuegos();
    }

    function initApp() {
        console.log('=== TV.JS INICIANDO ===');
        window.TVApp.Actions.setup();

        // Asignar parámetros GET a state.pin
        state.pin = window.TVApp.Utils.getURLParameter('pin');
        console.log('PIN desde URL:', state.pin);

        try {
            // 1. Inicializar Socket y Eventos
            window.TVApp.SocketConnection.initSocket();
            window.XiroInactivityNotice.attach(window.TVApp.socket, { onClose: cerrarPartida });
            window.TVApp.SocketGame.initGameSocket();
            window.TVApp.SocketAnswers.initAnswersSocket();

            if (window.TVApp.TrvSocket) {
                window.TVApp.TrvSocket.initTrivialSocket();
            }

            // 2. Control de Flujo Inicial
            if (!state.pin) {
                console.log('No hay PIN, mostrando selector');
                if (window.TVApp.Lobby) window.TVApp.Lobby.mostrarSelectorPIN();
            } else {
                console.log('PIN detectado, iniciando lobby');
                if (window.TVApp.Lobby) window.TVApp.Lobby.iniciarLobby();
            }
        } catch (e) {
            console.log('ERROR CRITICO en inicio:', e);
            showTvModal('Error', 'ERROR: ' + e.message, 'error');
        }
    }

    // Al cargar el script, arrancar la aplicación
    // Nota: en la versión original había un IIFE inmediato, pero como
    // este script se ejecuta al final (body), es equivalente.
    setTimeout(initApp, 100);

    return {
        empezar: empezar,
        togglePauseTimer: togglePauseTimer,
        assignManualPoints: assignManualPoints,
        nextQuestion: nextQuestion,
        previousSlide: previousSlide,
        volverAJuegos: volverAJuegos,
        concluirYVolver: concluirYVolver,
        finalizarJuego: finalizarJuego,
        abortarJuego: abortarJuego
    };
})();
