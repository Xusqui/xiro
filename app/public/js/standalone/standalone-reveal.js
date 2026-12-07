/**
 * @fileoverview Pantalla de feedback tras responder (o tras expirar el tiempo)
 * Fuente primaria: evento 'answer-result' (rico, solo llega si el jugador respondió).
 * Fuente secundaria: evento 'reveal-answer' (limitado, cubre el caso de timeout sin responder).
 * Estética igual que la del jugador real (mismos colores/estructura que el
 * handler 'answer-result' de player-answer.js), reutilizando directamente su
 * lógica de color/aproximación (PlayerAnswerVisualLogic, sin efectos
 * secundarios) para que el resultado se vea idéntico.
 */

'use strict';

const StandaloneReveal = (() => {
    const { escapeHtml, t, optionText } = StandaloneQuestionCommon;

    function _pointsPill(points) {
        return typeof points === 'number'
            ? `<p class="pl-reveal-points">${points >= 0 ? '+' : ''}${points} ${t('standalone.game.score', 'Puntos')}</p>`
            : '';
    }

    /** @param {string} safeJustification justificación ya escapada con escapeHtml */
    function _justificationBox(safeJustification) {
        return safeJustification ? `<div class="pl-reveal-box"><p>${safeJustification}</p></div>` : '';
    }

    function _orderMessage(data) {
        const positionsCorrect = data.orderDetails?.positionsCorrect || [];
        const rows = positionsCorrect
            .map(
                (isCorrect, position) => `
            <div class="pl-reveal-breakdown-item ${isCorrect ? 'is-correct' : 'is-incorrect'}">
                <span class="pl-reveal-breakdown-label"><i class="fas ${isCorrect ? 'fa-check' : 'fa-times'}"></i> ${t('standalone.game.order_position', 'Posición')} ${position + 1}</span>
            </div>
        `
            )
            .join('');

        return `
            <i class="fas fa-list-ol pl-reveal-icon"></i>
            <h2>${t('standalone.game.order_result', '¡Resultado del orden!')}</h2>
            <div class="pl-reveal-breakdown">${rows}</div>
            ${_pointsPill(data.points)}
        `;
    }

    function _multipleChoiceMessage(data) {
        const mcDetails = data.multipleChoiceDetails;
        const correctSet = new Set(mcDetails.correctIndices || []);

        const selectedSet = new Set(mcDetails.selectedIndices || []);

        const selectedRows = (mcDetails.selectedIndices || []).map(idx => {
            const option = mcDetails.options[idx];
            const isCorrect = correctSet.has(idx);
            const points = isCorrect ? mcDetails.pointsPerCorrect : -mcDetails.penaltyPerIncorrect;
            return `
                <div class="pl-reveal-breakdown-item ${isCorrect ? 'is-correct' : 'is-incorrect'}">
                    <span class="pl-reveal-breakdown-label"><i class="fas ${isCorrect ? 'fa-check' : 'fa-times'}"></i> ${escapeHtml(option?.text || '')}</span>
                    <span class="pl-reveal-breakdown-points">${points >= 0 ? '+' : ''}${points}</span>
                </div>
            `;
        });

        const missedLabel = t('standalone.game.mc_missed', 'No marcada');
        const missedRows = [...correctSet]
            .filter(idx => !selectedSet.has(idx))
            .sort((a, b) => a - b)
            .map(
                idx => `
                <div class="pl-reveal-breakdown-item is-missed">
                    <span class="pl-reveal-breakdown-label"><i class="fas fa-eye-slash"></i> ${escapeHtml(mcDetails.options[idx]?.text || '')} (${escapeHtml(missedLabel)})</span>
                    <span class="pl-reveal-breakdown-points">0</span>
                </div>
            `
            );

        const breakdown = selectedRows.concat(missedRows).join('');

        const totalIcon = data.points > 0 ? 'fa-circle-check' : 'fa-circle-xmark';
        const totalText =
            data.points > 0
                ? t('standalone.game.correct', '¡Correcto!')
                : t('standalone.game.incorrect', 'Incorrecto');

        return `
            <i class="fas ${totalIcon} pl-reveal-icon"></i>
            <h2>${totalText}</h2>
            <div class="pl-reveal-breakdown">${breakdown}</div>
            ${_pointsPill(data.points)}
        `;
    }

    function _headerMessage(data, isApproximate) {
        if (data.correct === null) {
            return `
                <i class="fas fa-vote-yea pl-reveal-icon"></i>
                <h2>${t('standalone.game.answer_registered', 'Respuesta registrada')}</h2>
            `;
        }

        if (data.correct) {
            return `
                <i class="fas fa-circle-check pl-reveal-icon"></i>
                <h2>${t('standalone.game.correct', '¡Correcto!')}</h2>
                ${_pointsPill(data.points)}
                ${_justificationBox(escapeHtml(data.justification))}
            `;
        }

        if (isApproximate) {
            return `
                <i class="fas fa-bullseye pl-reveal-icon"></i>
                <h2>${t('standalone.game.approximate', '¡Aproximada!')}</h2>
                ${_pointsPill(data.points)}
            `;
        }

        return `
            <i class="fas fa-circle-xmark pl-reveal-icon"></i>
            <h2>${t('standalone.game.incorrect', 'Incorrecto')}</h2>
            ${_pointsPill(data.points)}
            ${data.correctAnswer ? `<div class="pl-reveal-box"><p>${t('standalone.game.correct_answer', 'Respuesta correcta')}</p><p>${escapeHtml(data.correctAnswer)}</p></div>` : ''}
            ${_justificationBox(escapeHtml(data.justification))}
        `;
    }

    /** @param {string} safeWord palabra correcta ya escapada con escapeHtml */
    function _correctWordBox(safeWord) {
        return safeWord
            ? `<div class="pl-reveal-box"><p>${t('standalone.game.correct_answer', 'Respuesta correcta')}</p><p>${safeWord}</p></div>`
            : '';
    }

    /**
     * multiple_choice no tiene un único "correctAnswer" de texto — el servidor
     * manda los índices correctos (correctIndices), hay que resolver el texto
     * de cada opción a partir de la pregunta actual en el estado local.
     */
    function _correctIndicesList(indices) {
        if (!Array.isArray(indices) || indices.length === 0) return '';
        const options = StandaloneState.get().currentQuestion?.options || [];
        const items = indices
            .map(
                idx => `
            <div class="pl-reveal-breakdown-item is-correct">
                <span class="pl-reveal-breakdown-label"><i class="fas fa-check"></i> ${escapeHtml(optionText(options[idx]))}</span>
            </div>
        `
            )
            .join('');
        return `<div class="pl-reveal-breakdown">${items}</div>`;
    }

    function _correctMatchesList(matches) {
        if (!Array.isArray(matches) || matches.length === 0) return '';
        const items = matches
            .map(
                m => `
            <div class="pl-reveal-breakdown-item is-correct">
                <span class="pl-reveal-breakdown-label">${escapeHtml(m.leftText)} → ${escapeHtml(m.rightText)}</span>
            </div>
        `
            )
            .join('');
        return `<div class="pl-reveal-breakdown">${items}</div>`;
    }

    /** Completa la frase enseña la frase entera: no repetir la lista de palabras */
    function _showsPlainAnswer(data) {
        return Boolean(data.correctAnswer) && !data.fillBlanks;
    }

    function _nextButton() {
        return `<div class="pl-reveal-continue"><button type="button" class="pl-submit-btn" data-standalone-action="reveal-next">${t('standalone.game.next', 'Siguiente')}</button></div>`;
    }

    function _wireNext(container, onNext) {
        container.querySelector('[data-standalone-action="reveal-next"]').addEventListener('click', onNext);
    }

    /**
     * @param {HTMLElement} container
     * @param {Object} data - payload de 'answer-result'
     */
    function showAnswerResult(container, data, { onNext }) {
        // Sopa de letras: mismo color que ordenar (verde si todas, azul si parcial)
        const isOrder = !!(data.orderDetails || data.wordSearchDetails);
        const totalOptions = data.orderDetails?.totalOptions || data.wordSearchDetails?.totalWords || 0;
        const correctCount = data.orderDetails?.correctCount || data.wordSearchDetails?.foundCount || 0;
        const isFullyCorrect = totalOptions > 0 && correctCount === totalOptions;
        const currentSlideType = StandaloneState.get().currentQuestion?.question_type || '';

        const visualLogic = window.PlayerAnswerVisualLogic;
        const isApproximate = visualLogic.shouldShowApproximateResult({ isOrder, currentSlideType, data });
        const color =
            StandaloneQuestionFillBlanks.resultColor(data) ||
            StandaloneQuestionHotspot.resultColor(data) ||
            StandaloneQuestionTriangle.resultColor(data) ||
            visualLogic.resolveResultColor({ isOrder, isFullyCorrect, isApproximate, isCorrect: data.correct });

        let message;
        if (data.orderDetails) {
            message = _orderMessage(data);
        } else if (data.multipleChoiceDetails?.options) {
            message = _multipleChoiceMessage(data);
        } else if (data.wordSearchDetails) {
            message = StandaloneQuestionWordSearch.resultMessage(data, _pointsPill);
        } else if (data.fillBlanksDetails) {
            message = StandaloneQuestionFillBlanks.resultMessage(data, _pointsPill);
        } else if (data.hotspotDetails) {
            message = StandaloneQuestionHotspot.resultMessage(data, _pointsPill);
        } else if (data.triangleDetails) {
            message = StandaloneQuestionTriangle.resultMessage(data, _pointsPill);
        } else if (data.surveyMultipleDetails) {
            message = StandaloneQuestionMultipleChoice.surveyResultMessage(data);
        } else {
            message = _headerMessage(data, isApproximate);
        }

        container.innerHTML = `<div class="pl-reveal ${color}">${message}${_nextButton()}</div>`;
        _wireNext(container, onNext);
    }

    /**
     * @param {HTMLElement} container
     * @param {Object} data - payload de 'reveal-answer' del socket "presenter"
     *   (rico: correctAnswer/correctOrder/correctIndices/correctWord/correctMatches/
     *   justification — ver GameEndManager.emitRevealPayloads y la nota en
     *   standalone-socket.js sobre por qué se usa el payload del presentador
     *   y no el, más limitado, de la room de jugadores)
     */
    function showRevealOnly(container, data, { onNext }) {
        const orderList = Array.isArray(data.correctOrder)
            ? `<div class="pl-reveal-breakdown">${data.correctOrder.map(o => `<div class="pl-reveal-breakdown-item is-correct"><span class="pl-reveal-breakdown-label">${escapeHtml(o.text)}</span></div>`).join('')}</div>`
            : '';

        container.innerHTML = `
            <div class="pl-reveal" style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 50%,#0f172a 100%);">
                <i class="fas fa-clock pl-reveal-icon" style="color:#fbbf24;"></i>
                <h2>${t('standalone.game.time_up', '¡Tiempo agotado!')}</h2>
                ${_showsPlainAnswer(data) ? `<div class="pl-reveal-box"><p>${t('standalone.game.correct_answer', 'Respuesta correcta')}</p><p>${escapeHtml(data.correctAnswer)}</p></div>` : ''}
                ${_correctWordBox(escapeHtml(data.correctWord))}
                ${StandaloneQuestionFillBlanks.revealSentence(data.fillBlanks)}
                ${StandaloneQuestionHotspot.revealStage(data.hotspot)}
                ${StandaloneQuestionTriangle.revealStage(data.triangle)}
                ${orderList}
                ${_correctIndicesList(data.correctIndices)}
                ${_correctMatchesList(data.correctMatches)}
                ${_justificationBox(escapeHtml(data.justification))}
                ${_nextButton()}
            </div>
        `;
        _wireNext(container, onNext);
    }

    return { showAnswerResult, showRevealOnly };
})();
