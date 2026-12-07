/**
 * @fileoverview «El Triángulo» (triangle) en la TV: triángulo vacío al lanzar y, al revelar, los
 * repartos anónimos, la media, la receta y cuántos la clavaron. ES5 (webOS 3.5): nada de =>, plantillas,
 * ?., ?? ni spread.
 */
window.TVApp = window.TVApp || {};
window.TVApp.Triangle = (function () {
    'use strict';

    function utils() {
        return window.TVApp.Utils;
    }

    function escapeAttr(text) {
        return String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    }

    /** Triángulo vacío (o la imagen de la pregunta, que el triángulo sustituye al revelar). */
    function questionHtml(q, imageUrl) {
        var labels = q.triangle_labels || (q.triangle_recipe && q.triangle_recipe.labels) || ['', '', ''];
        var content = imageUrl
            ? '<img src="' + escapeAttr(imageUrl) + '" alt="">'
            : window.XiroTriangleView.stageSvg({ labels: labels });
        return '<div class="tri-stage-box tri-tv"><div class="tri-stage-ratio" id="tri-tv">' + content + '</div><div id="tri-tv-count"></div></div>';
    }

    function devicesNoteHtml() {
        return '<div style="text-align:center;padding:20px;color:rgba(255,255,255,0.6);font-style:italic;font-size:18px">Repartid el 100 en vuestros móviles</div>';
    }

    function countHtml(triangle) {
        var text = triangle.respondents > 0
            ? triangle.exactCount + ' de ' + triangle.respondents + ' la han clavado'
            : 'Nadie ha respondido';
        return '<div style="line-height:1.4;padding:12px;color:#ffffff;font-size:28px;font-weight:bold;text-align:center">' +
            text + '</div>';
    }

    function renderReveal(data) {
        var stage = utils().getEl('tri-tv');
        var triangle = data && data.triangle;
        if (!stage || !triangle) return;
        stage.innerHTML = window.XiroTriangleView.stageSvg({ labels: triangle.labels, reveal: triangle });
        var count = utils().getEl('tri-tv-count');
        if (count) count.innerHTML = window._tHtml(countHtml(triangle));
    }

    return {
        questionHtml: questionHtml,
        devicesNoteHtml: devicesNoteHtml,
        renderReveal: renderReveal
    };
})();
