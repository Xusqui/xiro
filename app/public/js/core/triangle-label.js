/**
 * @fileoverview Rótulos de «El Triángulo»: los nombres (hasta 30 caracteres) se encajan en su
 * casilla del SVG: una línea; si no cabe, algo más pequeña; después dos líneas; y en último caso comprimida.
 *
 * El ancho se estima por tipo de carácter (negrita 900) para no medir en el DOM.
 * ES5 a propósito (webOS 3.5). Expone window.XiroTriangleLabel y module.exports.
 */
(function (root) {
    'use strict';

    /** Ancho aproximado del texto, en unidades del tamaño de letra. */
    function unitsOf(text) {
        var units = 0;
        for (var i = 0; i < text.length; i++) {
            var character = text.charAt(i);
            if (text.charCodeAt(i) > 0x2e7f) units += 1;
            else if (/[MWmw@%]/.test(character)) units += 0.88;
            else if (/[A-ZÁÉÍÓÚÀÈÒÑÇÄÖÜ0-9]/.test(character)) units += 0.72;
            else if (/[ iíl.,;:'!|]/.test(character)) units += 0.32;
            else units += 0.6;
        }
        return units;
    }

    function widthOf(text, size) {
        return unitsOf(text) * size;
    }

    /** Dos líneas lo más parejas posible: por un espacio o guion y, si no hay, por la mitad. */
    function splitInTwo(text) {
        var best = null;
        for (var i = 1; i < text.length; i++) {
            var previous = text.charAt(i - 1);
            if (previous !== ' ' && previous !== '-') continue;
            var lines = [text.slice(0, i).trim(), text.slice(i).trim()];
            var longest = Math.max(unitsOf(lines[0]), unitsOf(lines[1]));
            if (!best || longest < best.longest) best = { lines: lines, longest: longest };
        }
        if (best) return best.lines;
        var middle = Math.ceil(text.length / 2);
        return [text.slice(0, middle), text.slice(middle)];
    }

    /**
     * @param {string} text - Nombre
     * @param {{maxWidth: number, size: number, minSize: number}} box - Casilla
     * @returns {{lines: Array<string>, size: number, width: number, squeeze: boolean}}
     */
    function fit(text, box) {
        var lines = [String(text)];
        var longest = unitsOf(lines[0]);
        // Hasta un 15 % más pequeña sigue siendo preferible a partirla
        if (longest * box.size * 0.85 > box.maxWidth && lines[0].length > 1) {
            lines = splitInTwo(lines[0]);
            longest = Math.max(unitsOf(lines[0]), unitsOf(lines[1] || ''));
        }
        var size = longest ? Math.min(box.size, Math.floor(box.maxWidth / longest)) : box.size;
        var squeeze = size < box.minSize;
        if (squeeze) size = box.minSize;
        return { lines: lines, size: size, width: squeeze ? box.maxWidth : longest * size, squeeze: squeeze };
    }

    function escapeHtml(text) {
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /** Nombre ya encajado: si ocupa dos líneas, con la letra como mucho a `twoLineSize`. */
    function fitted(text, box) {
        var label = fit(text, box);
        if (label.lines.length > 1 && box.twoLineSize && label.size > box.twoLineSize) {
            label.width = label.width * box.twoLineSize / label.size;
            label.size = box.twoLineSize;
        }
        return label;
    }

    /** Un <text> por línea; `rows` son las alturas de la primera y la segunda. */
    function labelSvg(label, options) {
        var html = '';
        for (var i = 0; i < label.lines.length; i++) {
            html += '<text x="' + options.x + '" y="' + options.rows[i] + '" font-size="' + label.size;
            html += '" text-anchor="' + options.anchor + '" fill="' + options.fill + '"';
            if (label.squeeze && widthOf(label.lines[i], label.size) > label.width) html += ' textLength="' + label.width + '" lengthAdjust="spacingAndGlyphs"';
            html += '>' + escapeHtml(label.lines[i]) + '</text>';
        }
        return html;
    }

    /**
     * Casilla de color de un vértice del mando (0 arriba, 1 y 2 abajo) y su porcentaje debajo.
     * @param {{index: number, text: string, value: string, color: string}} vertex
     */
    function padLabelSvg(vertex) {
        var index = vertex.index;
        var isTop = index === 0;
        var label = fitted(vertex.text, { maxWidth: isTop ? 330 : 160, size: 17, minSize: 12 });
        var isLong = label.lines.length > 1;
        var boxWidth = Math.max(84, label.width + 16);
        // Las casillas de abajo se desplazan hacia dentro en vez de salirse por los lados
        var x = [180, Math.max(52, boxWidth / 2 + 2), Math.min(308, 358 - boxWidth / 2)][index];
        var top = isTop ? (isLong ? 1 : 10) : (isLong ? 334 : 348);
        var valueY = isTop ? (isLong ? 66 : 59) : (isLong ? 399 : 397);
        var rows = isLong ? [top + 17, top + 36] : [top + 18];
        var html = '<rect x="' + (x - boxWidth / 2) + '" y="' + top + '" width="' + boxWidth + '" height="' + (isLong ? 44 : 25);
        html += '" rx="6" fill="' + vertex.color + '"/>';
        html += labelSvg(label, { x: x, rows: rows, anchor: 'middle', fill: '#fff' });
        return html + '<text x="' + x + '" y="' + valueY + '" font-size="26" text-anchor="middle" fill="#fff">' + vertex.value + '</text>';
    }

    /** Nombre junto a un vértice del escenario, sin salirse del encuadre (x de 0 a 1020). */
    function vertexLabelSvg(index, text) {
        var isTop = index === 0;
        var label = fitted(text, { maxWidth: isTop ? 700 : 460, size: 44, minSize: 28, twoLineSize: 38 });
        var half = label.width / 2;
        var x = [510, Math.max(170, half + 10), Math.min(850, 1010 - half)][index];
        var rows = label.lines.length > 1 ? (isTop ? [74, 116] : [825, 868]) : [isTop ? 100 : 825];
        return labelSvg(label, { x: x, rows: rows, anchor: 'middle', fill: ['#93c5fd', '#fcd34d', '#f9a8d4'][index] });
    }

    var api = {
        fit: fit,
        fitted: fitted,
        widthOf: widthOf,
        escapeHtml: escapeHtml,
        labelSvg: labelSvg,
        padLabelSvg: padLabelSvg,
        vertexLabelSvg: vertexLabelSvg
    };

    root.XiroTriangleLabel = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
