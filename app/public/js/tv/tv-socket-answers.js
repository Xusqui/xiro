window.TVApp = window.TVApp || {};
window.TVApp.SocketAnswers = (function () {
    'use strict';

    var getEl = window.TVApp.Utils.getEl;
    var debounceUpdate = window.TVApp.Utils.debounceUpdate;
    var updatePlayersPanel = window.TVApp.RenderPlayers.updatePlayersPanel;
    var updateAnswerCounter = window.TVApp.RenderPlayers.updateAnswerCounter;
    var stopQuestionAudio = window.TVApp.Audio.stopQuestionAudio;
    var Reveal = window.TVApp.RevealRenderers;

    /** Actualiza las puntuaciones con el ranking del reveal y marca como fallo a quien no respondió. */
    function applyRevealScores(state, data) {
        (data.ranking || []).forEach(function (player) {
            if (state.playersData[player.name]) state.playersData[player.name].score = player.pts;
        });
        // En revisión (juegos personalizados) no se sabe aquí quién acertó entonces
        if (data.review) return;
        for (var nick in state.playersData) {
            if (!state.playersData[nick].answered) state.playersData[nick].correct = false;
        }
    }

    function initAnswersSocket() {
        var socket = window.TVApp.socket;
        var state = window.TVApp.State;

        if (!socket) {
            console.error('Socket no inicializado');
            return;
        }

        socket.on('answer-result', function (data) {
            if (!data || !data.nickname) return;
            var nick = data.nickname;
            if (state.playersData[nick]) {
                state.playersData[nick].answered = true;
                state.playersData[nick].correct = data.isCorrect;
                if (typeof data.totalScore === 'number') {
                    state.playersData[nick].score = data.totalScore;
                }
                debounceUpdate(updatePlayersPanel);
                updateAnswerCounter();
            }
        });

        socket.on('answer-result-batch', function (data) {
            if (!data || !data.answers || !Array.isArray(data.answers)) return;
            for (var i = 0; i < data.answers.length; i++) {
                var answer = data.answers[i];
                if (answer.nickname && state.playersData[answer.nickname]) {
                    state.playersData[answer.nickname].answered = true;
                    state.playersData[answer.nickname].correct = answer.isCorrect;
                    if (typeof answer.totalScore === 'number') {
                        state.playersData[answer.nickname].score = answer.totalScore;
                    }
                }
            }
            debounceUpdate(updatePlayersPanel);
            updateAnswerCounter();
        });

        // Nube de palabras en directo: la TV solo mira (ocultar palabras es del presentador)
        socket.on('word-cloud-update', function (data) {
            if (data && Array.isArray(data.words)) window.TVApp.WordCloud.update(data);
        });

        socket.on('ranking-update', function (data) {
            if (data.ranking) {
                for (var i = 0; i < data.ranking.length; i++) {
                    var player = data.ranking[i];
                    if (state.playersData[player.nickname]) {
                        state.playersData[player.nickname].score = player.score;
                    }
                }
                debounceUpdate(updatePlayersPanel);
            }
        });

        socket.on('reveal-answer', function (data) {
            if (window.TVApp.Decisions && window.TVApp.Decisions.isStaleReview(data)) return;
            if (data.stopAudio) stopQuestionAudio();
            window.TVApp.RenderSlides.resetTimers(); // Detiene timer

            applyRevealScores(state, data);
            debounceUpdate(updatePlayersPanel);

            var question = state.currentQuestion;
            var type = question && question.question_type;
            if (type === 'numeric_approximation') Reveal.renderNumericReveal(data, question);
            else if (type === 'word_scramble') Reveal.renderWordScrambleReveal(data, question);
            else if (type === 'word_search') Reveal.renderWordSearchReveal(data);
            else if (type === 'fill_blanks') Reveal.renderFillBlanksReveal(data);
            else if (type === 'word_cloud') window.TVApp.WordCloud.reveal(data.wordCloud);
            else if (type === 'hotspot') window.TVApp.Hotspot.renderReveal(data);
            else if (type === 'triangle') window.TVApp.Triangle.renderReveal(data);
            else Reveal.renderOptionsReveal(data);

            var nextBtn = getEl('btn-next');
            if (nextBtn) nextBtn.classList.remove('hidden');
            window.TVApp.SlideNav.syncPrevButton(data.canGoBack);
        });
    }

    return {
        initAnswersSocket: initAnswersSocket
    };
})();
