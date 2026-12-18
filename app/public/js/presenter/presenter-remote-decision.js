/**
 * @fileoverview Mando con juegos con decisiones: «Paso N», el aviso de lo que decidió la votación, el
 * texto del botón principal («Desempatar», «Repetir votación») y la elección del camino. La vista
 * compartida es core/decision-step-view.js; el mando no tiene estado propio de la partida.
 */

/**
 * @param {Object} options
 * @param {Object} options.socket - Socket del mando
 * @param {function(): string} options.getSessionId - Sesión controlada
 * @param {function(): number} options.getCurrentIndex - Posición en pantalla
 * @returns {{applyStep: Function, applyReveal: Function, applyAdvanceError: Function, primaryLabel: Function}}
 */
export function createRemoteDecision({ socket, getSessionId, getCurrentIndex }) {
    let isDecisionGame = false;
    let currentDecision = null;
    const view = () => window.XiroDecisionStep;

    function choosePath(option) {
        socket.emit('choose-path', { roomIdOrPin: getSessionId(), fromIndex: getCurrentIndex(), option });
    }

    /** Revelado: aviso y, si le toca, botones para elegir el camino. */
    function applyReveal(data) {
        if (!isDecisionGame || !data?.decision) return;
        currentDecision = data.decision;
        view()?.showDecision(data.decision, { labels: data.decisionLabels || [], onChoose: choosePath });
    }

    /** Nuevo paso (o estado al entrar, que puede traer la decisión pendiente). */
    function applyStep(data) {
        isDecisionGame = Boolean(data?.decisionStep);
        currentDecision = null;
        view()?.hideDecision();
        view()?.showStep(data?.decisionStep);
        if (data?.decision) applyReveal(data);
    }

    /** Avance rechazado: si trae un empate recalculado (no llegó con el revelado), sus botones para elegir. */
    function applyAdvanceError(data) {
        if (['redis-unavailable', 'end-failed'].includes(data?.message)) return view()?.retryChoice();
        if (['decision-pending', 'choice-taken'].includes(data?.message) && data.decision) applyReveal(data);
    }

    /** @returns {string|null} Texto del botón principal tras revelar, o null para el de siempre */
    function primaryLabel() {
        return view()?.nextLabel(currentDecision) || null;
    }

    return { applyStep, applyReveal, applyAdvanceError, primaryLabel };
}
