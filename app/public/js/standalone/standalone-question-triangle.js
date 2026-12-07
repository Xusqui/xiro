/**
 * @fileoverview «El Triángulo» (triangle) en el modo individual, como player-triangle-ui.js: tocar el
 * triángulo pone un punto (se puede mover) y «Enviar» manda el reparto; al agotarse el tiempo se envía
 * solo el reparto puesto. El resultado enseña la tabla con el reparto y, al revelar, la receta.
 * HTML compartido en core/triangle-view.js.
 */

'use strict';

globalThis.StandaloneQuestionTriangle = (() => {
    const { escapeHtml, t, submitAnswer } = StandaloneQuestionCommon;
    let labels = null;
    let mix = null;
    // Margen para que el envío automático llegue antes de que el servidor cierre la pregunta
    const AUTO_SUBMIT_MARGIN_MS = 400;
    let autoSubmitTimer = null;

    function view() {
        return window.XiroTriangleView;
    }

    function table(tableLabels, mine, parts) {
        return view().tableHtml({
            labels: tableLabels,
            mine,
            parts,
            youText: t('standalone.game.triangle_you', 'Tú'),
            realText: t('standalone.game.triangle_real', 'Real')
        });
    }

    function render(container, question, { onSubmitted }) {
        labels = question.triangle_labels || null;
        mix = null;
        container.innerHTML = `
            <div class="pl-viewport">
                <div class="pl-nickname-bar"><p>${escapeHtml(StandaloneState.get().nickname)}</p></div>
                <div class="pl-question-panel"><h2>${escapeHtml(question.question_text)}</h2></div>
                <div class="pl-input-area tri-standalone">
                    <p class="pl-numeric-note"><i class="fas fa-location-dot"></i> ${t('standalone.game.triangle_instructions', 'Coloca el punto: cuanto más cerca de un ingrediente, más tiene')}</p>
                    <div id="tri-pad" class="tri-pad-box" tabindex="0" role="group"></div>
                </div>
                <div class="pl-submit-bar">
                    <button type="button" class="pl-submit-btn" data-standalone-action="submit-triangle" disabled>
                        <i class="fas fa-paper-plane"></i> ${t('standalone.game.submit', 'Enviar respuesta')}
                    </button>
                </div>
            </div>
        `;
        const button = container.querySelector('[data-standalone-action="submit-triangle"]');
        const pad = container.querySelector('#tri-pad');
        view().attachPad(pad, {
            labels,
            hint: t('standalone.game.triangle_touch', 'Toca dentro'),
            onMix: (value) => {
                mix = value;
                button.disabled = false;
            }
        });
        const send = createSender(question, button, onSubmitted);
        button.addEventListener('click', send);
        scheduleAutoSubmit(question, send);
    }

    /**
     * Envío del reparto, desde el botón o al agotarse el tiempo. Sin reparto, ya enviado o con
     * otra pregunta en pantalla no hace nada; si el servidor lo rechaza deja volver a enviar.
     */
    function createSender(question, button, onSubmitted) {
        let sent = false;
        return async () => {
            if (!mix || sent || StandaloneState.get().currentQuestion !== question) return;
            sent = true;
            clearTimeout(autoSubmitTimer);
            button.disabled = true;
            const ack = await submitAnswer({ mix: [...mix] }, 'triangle');
            if (ack && ack.ok === false) {
                sent = false;
                StandaloneState.get().answered = false;
                button.disabled = false;
                return;
            }
            onSubmitted();
        };
    }

    // Como en la sopa de letras: el reparto puesto se envía solo justo antes de acabar el tiempo
    function scheduleAutoSubmit(question, send) {
        clearTimeout(autoSubmitTimer);
        if (typeof question.time_limit === 'number' && question.time_limit > 0) {
            autoSubmitTimer = setTimeout(send, Math.max(0, question.time_limit * 1000 - AUTO_SUBMIT_MARGIN_MS));
        }
    }

    function verdict(details) {
        if (details.exact) return t('standalone.game.triangle_exact', '¡Clavada!');
        if (details.deviation === null || details.deviation === undefined) {
            return t('standalone.game.incorrect', 'Incorrecto');
        }
        return `${t('standalone.game.triangle_deviation', 'Puntos desviados')}: ${Math.round(details.deviation)}`;
    }

    /** Resultado: veredicto, puntos y la tabla con el reparto (la receta se añade al revelar). */
    function resultMessage(data, pointsPill) {
        const details = data.triangleDetails;
        mix = details.mix || mix;
        return `
            <i class="fas fa-location-dot pl-reveal-icon"></i>
            <h2>${escapeHtml(verdict(details))}</h2>
            ${pointsPill(data.points)}
            <div id="tri-result" class="pl-reveal-box tri-standalone">${table(labels, details.mix || null, null)}</div>
        `;
    }

    /** Verde exacto, amarillo con puntos (como la numérica aproximada), rojo sin puntos; null si no es triangle. */
    function resultColor(data) {
        const details = data.triangleDetails;
        if (!details) return null;
        if (details.exact) return 'bg-green-500';
        return data.points > 0 ? 'bg-yellow-500' : 'bg-red-500';
    }

    /** Pantalla de tiempo agotado: la tabla con la receta. */
    function revealStage(triangle) {
        if (!triangle) return '';
        return `<div class="pl-reveal-box tri-standalone">${table(triangle.labels, null, triangle.parts)}</div>`;
    }

    /** Revelación que llega después del resultado: completa su tabla con la receta. */
    function applyReveal(container, triangle) {
        const box = container.querySelector('#tri-result');
        if (!box || !triangle) return;
        box.innerHTML = table(triangle.labels, mix, triangle.parts);
    }

    return { render, resultMessage, resultColor, revealStage, applyReveal };
})();
