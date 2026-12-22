/**
 * @fileoverview Ajusta el tamaño de letra de la pantalla de pregunta de Standalone.
 * El enunciado encoge hasta caber en su panel (que tiene alto máximo) para que
 * no haga falta scroll; el texto de cada botón de respuesta toma el mayor
 * tamaño que cabe en su botón, así una respuesta corta no queda diminuta.
 * Misma idea que fitOptionButtonText del jugador (player-question-utils.js),
 * que es un módulo ES y no se puede cargar desde estos scripts clásicos.
 */

'use strict';

globalThis.StandaloneTextFit = (() => {
    const TITLE_MIN_FONT_PX = 12;
    const ANSWER_MIN_FONT_PX = 14;
    const ANSWER_MAX_FONT_PX = 56;
    // Una línea no pasa de esta fracción del alto del botón: deja aire alrededor
    const ANSWER_MAX_HEIGHT_RATIO = 0.3;
    // Por debajo de este tamaño se prefiere partir una palabra larga a encoger más
    const WHOLE_WORDS_MIN_FONT_PX = 18;
    const SEARCH_PRECISION_PX = 0.5;

    let lastFittedContainer = null;
    let isResizeBound = false;
    let isRefitScheduled = false;

    /**
     * Mayor tamaño entre min y max para el que `fits` es verdadero (búsqueda
     * binaria: `fits` debe ser monótona). Si ni el mínimo cabe, devuelve el mínimo.
     * @param {{min:number, max:number, fits:function(number):boolean}} search
     * @returns {number} Tamaño en px, redondeado hacia abajo
     */
    function largestFittingSize({ min, max, fits }) {
        let low = min;
        let high = Math.max(min, max);
        if (fits(high)) return Math.floor(high);
        while (high - low > SEARCH_PRECISION_PX) {
            const middle = (low + high) / 2;
            if (fits(middle)) low = middle;
            else high = middle;
        }
        return Math.floor(low);
    }

    function hasNoOverflow(box) {
        return box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth;
    }

    /**
     * Encoge el enunciado hasta que el panel no necesite scroll. Nunca lo
     * agranda por encima del tamaño de la hoja de estilos.
     * @param {HTMLElement} panel - .pl-question-panel
     */
    function fitQuestionTitle(panel) {
        const title = panel.querySelector('h2');
        if (!title || panel.clientHeight === 0) return;
        title.style.fontSize = '';
        const stylesheetSizePx = parseFloat(getComputedStyle(title).fontSize) || TITLE_MIN_FONT_PX;
        const fits = sizePx => {
            title.style.fontSize = `${sizePx}px`;
            return hasNoOverflow(panel);
        };
        const min = Math.min(TITLE_MIN_FONT_PX, stylesheetSizePx);
        title.style.fontSize = `${largestFittingSize({ min, max: stylesheetSizePx, fits })}px`;
    }

    // Valores explícitos (no los de la pasada anterior): un reajuste al girar
    // el móvil no debe heredar el estado previo. -webkit-hyphens para Safari.
    function setWordBreaking(text, isBreakingAllowed) {
        text.style.wordBreak = 'normal';
        text.style.overflowWrap = isBreakingAllowed ? 'break-word' : 'normal';
        text.style.setProperty('hyphens', isBreakingAllowed ? 'auto' : 'manual');
        text.style.setProperty('-webkit-hyphens', isBreakingAllowed ? 'auto' : 'manual');
    }

    /**
     * Da al texto de una respuesta el mayor tamaño que cabe en su botón, sin
     * partir palabras mientras se lea bien; con una palabra muy larga, mejor
     * partirla que dejar la letra diminuta.
     * @param {HTMLElement} text - .pl-answer-text
     */
    function fitAnswerText(text) {
        const button = text.closest('.pl-answer-btn');
        if (!button || button.clientHeight === 0) return;
        const fits = sizePx => {
            text.style.fontSize = `${sizePx}px`;
            return hasNoOverflow(button) && text.scrollWidth <= text.clientWidth;
        };
        const max = Math.min(button.clientHeight * ANSWER_MAX_HEIGHT_RATIO, ANSWER_MAX_FONT_PX);
        const search = { min: ANSWER_MIN_FONT_PX, max, fits };
        setWordBreaking(text, true);
        const brokenWordsSizePx = largestFittingSize(search);
        setWordBreaking(text, false);
        const wholeWordsSizePx = largestFittingSize(search);
        const isWholeWordsReadable = wholeWordsSizePx >= Math.min(WHOLE_WORDS_MIN_FONT_PX, brokenWordsSizePx);
        setWordBreaking(text, !isWholeWordsReadable);
        text.style.fontSize = `${isWholeWordsReadable ? wholeWordsSizePx : brokenWordsSizePx}px`;
    }

    // El enunciado primero: al encoger, el panel cede alto a los botones
    function fitAll(container) {
        container.querySelectorAll('.pl-question-panel').forEach(fitQuestionTitle);
        container.querySelectorAll('.pl-answer-btn .pl-answer-text').forEach(fitAnswerText);
    }

    // Una imagen ocupa 0 px hasta que carga: al llegar cambia el hueco del texto
    function refitWhenImagesLoad(container) {
        container.querySelectorAll('img').forEach(image => {
            if (image.complete) return;
            const refit = () => fitAll(container);
            image.addEventListener('load', refit, { once: true });
            image.addEventListener('error', refit, { once: true });
        });
    }

    // Girar el móvil o entrar en pantalla completa cambia las medidas;
    // un solo reajuste por fotograma aunque lleguen muchos eventos resize.
    function bindResizeOnce() {
        if (isResizeBound) return;
        isResizeBound = true;
        window.addEventListener('resize', () => {
            if (isRefitScheduled) return;
            isRefitScheduled = true;
            window.requestAnimationFrame(() => {
                isRefitScheduled = false;
                if (lastFittedContainer) fitAll(lastFittedContainer);
            });
        });
    }

    /**
     * Ajusta enunciado y respuestas de la pantalla recién pintada, y vuelve a
     * hacerlo al cargar fuentes o imágenes y al cambiar el tamaño de la ventana.
     * @param {HTMLElement|null} container - Contenedor de la pantalla de pregunta
     */
    function fitQuestionScreen(container) {
        if (!container) return;
        lastFittedContainer = container;
        fitAll(container);
        refitWhenImagesLoad(container);
        bindResizeOnce();
        document.fonts?.ready?.then(() => fitAll(container));
    }

    return { fitQuestionScreen, largestFittingSize };
})();
