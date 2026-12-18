window.TVApp = window.TVApp || {};
window.TVApp.SocketGame = (function () {
    'use strict';

    var getEl = window.TVApp.Utils.getEl;
    var showTvModal = window.TVApp.Utils.showTvModal;
    var debounceUpdate = window.TVApp.Utils.debounceUpdate;
    var updatePlayersPanel = window.TVApp.RenderPlayers.updatePlayersPanel;
    var renderCommentSlide = window.TVApp.RenderSlides.renderCommentSlide;
    var renderInfoSlide = window.TVApp.RenderSlides.renderInfoSlide;
    var renderTextSlide = window.TVApp.RenderSlides.renderTextSlide;
    var renderImageSlide = window.TVApp.RenderSlides.renderImageSlide;
    var renderTextImageSlide = window.TVApp.RenderSlides.renderTextImageSlide;
    var renderVideoSlide = window.TVApp.RenderSlides.renderVideoSlide;
    var renderCanvasSlide = window.TVApp.RenderCanvas.renderCanvasSlide;
    var renderHowToSlide = window.TVApp.RenderHowTo.renderHowToSlide;
    var renderPregunta = window.TVApp.RenderQuestion.renderPregunta;
    var updateAnswerCounter = window.TVApp.RenderPlayers.updateAnswerCounter;

    function initGameSocket() {
        var socket = window.TVApp.socket;
        var state = window.TVApp.State;

        if (!socket) {
            console.error('Socket no inicializado');
            return;
        }

        // Juegos con decisiones: van primero para que el paso quede guardado antes de pintar
        if (window.TVApp.Decisions) window.TVApp.Decisions.register(socket);

        socket.on('game-start-error', function (data) {
            console.log('Error al iniciar juego:', data);
            var msg = data.message || 'No se pudo iniciar el juego';
            showTvModal('Error', msg, 'error');
        });

        // Avance rechazado (otro mando o un doble clic ya avanzó): seguir con la pregunta del servidor
        socket.on('next-question-error', function (data) {
            if (data && typeof data.currentIndex === 'number') state.currentQuestionIndex = data.currentIndex;
        });

        socket.on('game-started', function (data, ack) {
            if (window.XiroGameIntro) window.XiroGameIntro.release(); // abrir el iris de la intro
            var ctrlPartida = document.getElementById('ctrl-partida');
            if (ctrlPartida) ctrlPartida.style.display = 'block';
            if (!data || !data.firstQuestion) return;
            state.totalQuestions = data.totalQuestions;
            state.currentQuestionIndex = data.currentIndex;

            for (var nick in state.playersData) {
                state.playersData[nick].answered = false;
                state.playersData[nick].correct = null;
            }
            debounceUpdate(updatePlayersPanel);

            if (data.firstQuestion.slide_type === 'comment') {
                renderCommentSlide(data.firstQuestion);
            } else if (data.firstQuestion.slide_type === 'info') {
                renderInfoSlide(data.firstQuestion);
            } else if (data.firstQuestion.slide_type === 'text') {
                renderTextSlide(data.firstQuestion);
            } else if (data.firstQuestion.slide_type === 'image') {
                renderImageSlide(data.firstQuestion);
            } else if (data.firstQuestion.slide_type === 'text-image') {
                renderTextImageSlide(data.firstQuestion);
            } else if (data.firstQuestion.slide_type === 'video') {
                renderVideoSlide(data.firstQuestion);
            } else if (data.firstQuestion.slide_type === 'canvas') {
                renderCanvasSlide(data.firstQuestion);
            } else if (data.firstQuestion.slide_type === 'howto') {
                renderHowToSlide(data.firstQuestion);
            } else {
                renderPregunta(data.firstQuestion);
            }

            if (typeof ack === 'function') ack();
        });

        // Intro con el logo y cuenta atrás (sin sonido en la TV)
        socket.on('game-intro', function (payload) {
            window.XiroGameIntro && window.XiroGameIntro.show(payload);
        });

        socket.on('random-points-reveal', function (payload) {
            if (window.XiroGameIntro) window.XiroGameIntro.release(); // abrir el iris de la intro
            // TV no carga el CSS del flip board (solo tv.css): número en texto plano
            window.XiroRandomPointsOverlay && window.XiroRandomPointsOverlay.show(payload, { animate: false });
        });

        socket.on('new-question', function (data, ack) {
            if (!data || !data.question) return;

            // La pregunta ya está aquí: retirar la pantalla de puntuación aleatoria
            window.XiroRandomPointsOverlay && window.XiroRandomPointsOverlay.hide();

            for (var nick in state.playersData) {
                state.playersData[nick].answered = false;
                state.playersData[nick].correct = null;
            }

            debounceUpdate(updatePlayersPanel);
            updateAnswerCounter();

            state.totalQuestions = data.totalQuestions;
            state.currentQuestionIndex = data.currentIndex;

            if (window.XiroHowTo) window.XiroHowTo.stop();
            if (data.question.slide_type === 'comment') {
                renderCommentSlide(data.question);
            } else if (data.question.slide_type === 'info') {
                renderInfoSlide(data.question);
            } else if (data.question.slide_type === 'text') {
                renderTextSlide(data.question);
            } else if (data.question.slide_type === 'image') {
                renderImageSlide(data.question);
            } else if (data.question.slide_type === 'text-image') {
                renderTextImageSlide(data.question);
            } else if (data.question.slide_type === 'video') {
                renderVideoSlide(data.question);
            } else if (data.question.slide_type === 'canvas') {
                renderCanvasSlide(data.question);
            } else if (data.question.slide_type === 'howto') {
                renderHowToSlide(data.question);
            } else {
                renderPregunta(data.question);
            }

            // Juegos personalizados: diapositiva ya mostrada que se revisa (la pregunta ya
            // se jugó: sin temporizador; la Actividad, sin asignar puntos) y botón «Anterior»
            if (data.review) {
                window.TVApp.RenderSlides.resetTimers();
                if (data.question.slide_type === 'comment') window.TVApp.SlideNav.lockActivityPoints();
            }
            window.TVApp.SlideNav.syncPrevButton(data.canGoBack);

            if (typeof ack === 'function') ack();
        });

        socket.on('timer-paused', function (data) {
            state.timerPaused = true;
            state.currentSeconds = Math.ceil(data.remainingTime);
            var timerEl = getEl('timer');
            if (timerEl) {
                timerEl.style.borderColor = '#eab308';
                timerEl.style.backgroundColor = 'rgba(234,179,8,0.2)';
                timerEl.textContent = _t(state.currentSeconds);
            }
        });

        socket.on('timer-resumed', function (data) {
            state.timerPaused = false;
            state.currentSeconds = Math.ceil(data.remainingTime);
            var timerEl = getEl('timer');
            if (timerEl) {
                timerEl.style.borderColor = '#0891b2';
                timerEl.style.backgroundColor = '';
            }
        });

        socket.on('game-ended', function (ranking, ack) {
            if (window.XiroHowTo) window.XiroHowTo.stop();
            var ctrlPartida = document.getElementById('ctrl-partida');
            if (ctrlPartida) ctrlPartida.style.display = 'none';
            window.TVApp.RenderSlides.resetTimers(); // Detiene timer
            var showsPathSummary = window.TVApp.Decisions && window.TVApp.Decisions.renderEndSummary();
            // Juego con decisiones: el resumen del camino sustituye al podio
            if (!showsPathSummary && window.TVApp.Podio) {
                window.TVApp.Podio.renderPodio(ranking);
            }
            if (typeof ack === 'function') ack();
        });

        socket.on('game-abandoned', function () {
            var ctrlPartida = document.getElementById('ctrl-partida');
            if (ctrlPartida) ctrlPartida.style.display = 'none';
            window.location.href = '/tv.html';
        });

        socket.on('team-update', function (data) {
            if (!state.isTeamMode) return;
            if (data.teams) {
                if (!state.teamConfig) state.teamConfig = {};
                state.teamConfig.teams = data.teams;
            }
            var pList = getEl('p-list');
            if (pList && window.TVApp.Teams) {
                window.TVApp.Teams.renderTeamLobby();
            }
        });
    }

    return {
        initGameSocket: initGameSocket
    };
})();
