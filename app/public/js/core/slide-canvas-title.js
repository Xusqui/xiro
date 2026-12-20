/**
 * @fileoverview Título de una diapositiva libre sacado de su lienzo, porque estas no guardan slide_title:
 * el texto visible con rol de título o, si no hay, el de letra más grande (a igualdad, el primero), en una
 * línea. Lo comparten el mapa de caminos del admin y el resumen del camino del servidor, que nombran igual
 * cada parada. No lo carga tv.html.
 * Expone window.XiroSlideCanvasTitle y module.exports (Node/Jest).
 */
(function (root) {
    'use strict';

    const singleLine = value => String(value || '').replace(/\s+/g, ' ').trim();

    /**
     * @param {{elements?: Array<Object>}|null|undefined} canvas - slide_canvas del elemento
     * @returns {string} '' si el lienzo no tiene ningún texto visible o no es válido
     */
    function canvasTextTitle(canvas) {
        const elements = Array.isArray(canvas?.elements) ? canvas.elements : [];
        const texts = elements.filter(el => el?.type === 'text' && !el.hidden && singleLine(el.props?.text));
        const titled = texts.find(el => el.role === 'title');
        const biggest = texts.reduce((best, el) => (!best || (el.props.size || 0) > (best.props.size || 0) ? el : best), null);
        const chosen = titled || biggest;
        return chosen ? singleLine(chosen.props.text) : '';
    }

    const api = Object.freeze({ canvasTextTitle: canvasTextTitle });
    root.XiroSlideCanvasTitle = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
