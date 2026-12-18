/**
 * @fileoverview Juegos con decisiones en solitario: el voto del jugador decide. Muestra «Paso N», el
 * aviso de segunda votación o repetición, lo que decidió la votación (con botones para elegir sin
 * reloj cuando nadie votó dos veces), el texto de «Siguiente» tras un empate o sin votos y, al
 * terminar, el camino en lugar de puntos y nota. La vista compartida es core/decision-step-view.js;
 * el panel y el paso cuelgan del body, así que no se pierden cuando cambia la pantalla de la pregunta.
 * Los juegos lineales no traen datos de paso y no pasan por aquí.
 */

'use strict';

const StandaloneDecision = (() => {
    /** Paso en pantalla ({ number, round }) o null en un juego lineal */
    let shownStep = null;
    /** Decisión revelada del paso en pantalla */
    let currentDecision = null;
    /** Resumen del camino, recibido antes de 'game-ended' */
    let pathSummary = null;

    const view = () => window.XiroDecisionStep;
    const SOLO = Object.freeze({ solo: true });

    /** Partida nueva: olvida el paso, la decisión y el camino de la anterior. */
    function reset() {
        shownStep = null;
        currentDecision = null;
        pathSummary = null;
        view()?.clear();
    }

    /**
     * 'game-started' / 'new-question': «Paso N» y, si el paso es una segunda votación, su aviso.
     * @param {Object} data - Payload del evento (decisionStep solo en juegos con decisiones)
     * @param {?Object} question - Pregunta en pantalla (decisionRound en desempates y repeticiones)
     */
    function applyStep(data, question) {
        shownStep = data?.decisionStep || null;
        currentDecision = null;
        view()?.showStep(shownStep);
        const round = question?.decisionRound;
        if (shownStep && round) view()?.showRoundNotice(round, SOLO);
        else view()?.hideDecision();
    }

    /**
     * 'reveal-answer' del presentador oculto: lo que decidió el voto.
     * @param {Object} data - Payload completo del revelado
     * @param {{onChoose?: function(number): void}} handlers - onChoose elige camino (índice original)
     */
    function applyReveal(data, { onChoose } = {}) {
        if (!shownStep || !data?.decision) return;
        currentDecision = data.decision;
        view()?.showDecision(currentDecision, { labels: data.decisionLabels || [], onChoose });
    }

    /**
     * Ajusta «Siguiente» de la pantalla de resultado: «Desempatar» o «Repetir votación», y oculto
     * mientras toca elegir camino (los botones del aviso avanzan).
     * @param {HTMLElement} container
     */
    function decorateNext(container) {
        const button = container?.querySelector('[data-standalone-action="reveal-next"]');
        if (!button || !currentDecision) return;
        button.hidden = view().nextAction(currentDecision) === 'choose';
        if (button.hidden) return;
        const label = view().nextLabel(currentDecision);
        if (label) button.textContent = label;
    }

    /**
     * El servidor rechazó avanzar porque falta elegir camino: resalta el aviso. Si trae un empate recalculado
     * al avanzar (el revelado llegó sin decisión), muestra sus botones y oculta «Siguiente».
     * @param {Object} data - Error del servidor
     * @param {{onChoose?: function(number): void, container?: HTMLElement}} [handlers]
     */
    function handleServerError(data, { onChoose, container } = {}) {
        if (['redis-unavailable', 'end-failed'].includes(data?.message)) return view()?.retryChoice();
        if (!['decision-pending', 'choice-taken'].includes(data?.message)) return;
        if (data.decision) {
            applyReveal(data, { onChoose });
            if (container) decorateNext(container);
        }
        if (data.message === 'decision-pending') view()?.notifyPending();
    }

    function storePathSummary(summary) {
        pathSummary = summary || { steps: [] };
    }

    function playAgainButton(onPlayAgain) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn-primary';
        button.dataset.standaloneAction = 'back-to-lobby';
        button.textContent = window.XiroI18n?.t('standalone.game.play_again') || 'Jugar de nuevo';
        if (typeof onPlayAgain === 'function') button.addEventListener('click', onPlayAgain);
        return button;
    }

    /**
     * Pantalla final con el camino jugado.
     * @param {HTMLElement} container
     * @param {{onPlayAgain?: Function}} handlers
     * @returns {boolean} false si la partida no era un juego con decisiones (pantalla de puntos)
     */
    function renderPathSummary(container, { onPlayAgain } = {}) {
        if (!pathSummary || !view()) return false;
        view().clear();
        shownStep = null;
        container.innerHTML = '';
        const card = document.createElement('div');
        card.className = 'standalone-card standalone-path-summary';
        container.appendChild(card);
        view().showSummary(pathSummary, card, SOLO);
        card.appendChild(playAgainButton(onPlayAgain));
        return true;
    }

    return { reset, applyStep, applyReveal, decorateNext, handleServerError, storePathSummary, renderPathSummary };
})();
