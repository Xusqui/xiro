/* eslint-disable no-var -- ES5 a propósito: tv.html debe funcionar en WebOS 3.5 */
/**
 * @fileoverview TV con juegos con decisiones (ES5 puro): texto del botón «Siguiente» (el último paso lo
 * dice el servidor; tras un empate o sin votos, «Desempatar» o «Repetir votación»), «Paso N», elección
 * del camino y resumen final en lugar del podio. La vista compartida es core/decision-step-view.js.
 * Los juegos lineales siguen con posición y total.
 */
window.TVApp = window.TVApp || {};
window.TVApp.Decisions = (function () {
    'use strict';

    var socketRef = null;

    function state() {
        return window.TVApp.State;
    }

    function view() {
        return window.XiroDecisionStep;
    }

    function isLastStep() {
        var s = state();
        if (s.decisionStep) return s.isFinalStep === true;
        return s.totalQuestions > 0 && s.currentQuestionIndex >= s.totalQuestions - 1;
    }

    /** Texto del botón «Siguiente» de la diapositiva o pregunta en pantalla. */
    function nextButtonText() {
        if (window.isTrivialGame) return 'Siguiente →';
        var label = view() ? view().nextLabel(state().decision) : null;
        if (label) return label + ' →';
        if (!isLastStep()) return 'Siguiente →';
        return state().decisionStep ? 'Ver el camino ★' : 'Ver Ránking ★';
    }

    function applyStep(data) {
        var s = state();
        s.decisionStep = data && data.decisionStep ? data.decisionStep : null;
        s.isFinalStep = Boolean(data && data.isFinalStep === true);
        s.decision = null;
        if (!view()) return;
        view().hideDecision();
        view().showStep(s.decisionStep);
    }

    function choosePath(option) {
        var s = state();
        socketRef.emit('choose-path', { roomIdOrPin: s.sessionId, fromIndex: s.currentQuestionIndex, option: option });
    }

    /** Resultados revisados de otra diapositiva que llegan tarde (dos revisiones seguidas): no se pintan. */
    function isStaleReview(data) {
        if (!data || data.review !== true || typeof data.reviewIndex !== 'number') return false;
        return data.reviewIndex !== state().currentQuestionIndex;
    }

    function applyReveal(data) {
        var s = state();
        if (!s.decisionStep || !data || !data.decision || !view() || isStaleReview(data)) return;
        s.decision = data.decision;
        if (typeof data.isFinalStep === 'boolean') s.isFinalStep = data.isFinalStep;
        view().showDecision(data.decision, { labels: data.decisionLabels || [], onChoose: choosePath });
        var nextBtn = document.getElementById('btn-next');
        if (nextBtn) nextBtn.textContent = nextButtonText();
    }

    function onNextError(data) {
        if (data && (data.message === 'redis-unavailable' || data.message === 'end-failed')) {
            if (view()) view().retryChoice();
            return;
        }
        // Otro mando ya eligió otra opción: se muestra la elegida, sin botones
        if (data && data.message === 'choice-taken' && data.decision && view()) {
            applyReveal(data);
            return;
        }
        if (!data || data.message !== 'decision-pending' || !view()) return;
        // Empate recalculado al avanzar (el revelado llegó sin decisión): sus botones, para elegir
        if (data.decision) applyReveal(data);
        view().notifyPending();
    }

    /** Pinta el resumen del camino si la partida lo trajo. @returns {boolean} si lo pintó */
    function renderEndSummary() {
        var summary = state().pathSummary;
        var main = document.getElementById('main-container');
        if (!summary || !main || !view()) return false;
        view().clear();
        main.innerHTML = '';
        var box = view().showSummary(summary, main, { stage: true });
        var button = document.createElement('button');
        button.className = 'btn-next xds-summary__home';
        button.setAttribute('data-tv-action', 'concluir-y-volver');
        button.textContent = showGamesLabel();
        (box || main).appendChild(button);
        // Fin del camino: no queda paso al que volver
        if (window.TVApp.SlideNav) window.TVApp.SlideNav.syncPrevButton(false);
        return true;
    }

    /** Se registra antes que los demás manejadores: el paso queda guardado antes de pintar. */
    function register(socket) {
        socketRef = socket;
        socket.on('game-started', function (data) {
            state().pathSummary = null;
            applyStep(data);
        });
        socket.on('new-question', applyStep);
        socket.on('reveal-answer', applyReveal);
        socket.on('next-question-error', onNextError);
        socket.on('choose-path-error', onNextError);
        socket.on('decision-path-summary', function (data) {
            state().pathSummary = data;
        });
    }

    /** Mismo texto que el botón del presentador (en la TV, _t puede faltar). */
    function showGamesLabel() {
        if (typeof window._t === 'function') return window._t('presenter.podio.show_games', null, 'Mostrar juegos');
        return 'Mostrar juegos';
    }

    return {
        register: register,
        isStaleReview: isStaleReview,
        nextButtonText: nextButtonText,
        renderEndSummary: renderEndSummary
    };
})();
