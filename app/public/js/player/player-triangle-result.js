/**
 * @fileoverview Resultado de «El Triángulo» en el móvil: veredicto, puntos y la tabla «tú / real»
 * (la columna real aparece en cuanto llega la revelación). Usa el global core/triangle-view.js y _t.
 */

import { getTriangleLabels, getTriangleMix } from './player-triangle-state.js?v=20261207120000';

function tableHtml(labels, mine, parts) {
    if (!labels) return '';
    return window.XiroTriangleView.tableHtml({
        labels,
        mine,
        parts,
        youText: _t('player.triangle.you', null, 'Tú'),
        realText: _t('player.triangle.real', null, 'Real')
    });
}

function verdictHtml(details) {
    if (details.exact) return _t('player.triangle.exact', null, '¡Clavada!');
    if (details.deviation === null || details.deviation === undefined) {
        return _t('player.triangle.no_mix', null, 'Sin reparto');
    }
    return _t('player.triangle.deviation', { n: Math.round(details.deviation) }, 'Te desvías {n} puntos');
}

/** Verde si la clava, amarillo con puntos, rojo sin puntos; null si no es del triángulo. */
export function triangleResultColor(data) {
    const details = data.triangleDetails;
    if (!details) return null;
    if (details.exact) return 'bg-green-500';
    return data.points > 0 ? 'bg-yellow-500' : 'bg-red-500';
}

/**
 * HTML del resultado.
 * @param {Object} data - answer-result con triangleDetails { exact, deviation, mix } y points
 * @param {string} rankingHTML
 * @param {{labels: string[]|null, parts: number[]|null}} view - Ingredientes y receta (si ya se reveló)
 * @returns {string}
 */
export function triangleResultHtml(data, rankingHTML, view) {
    const details = data.triangleDetails;
    return `
        <h2 class="text-4xl font-black italic uppercase">${verdictHtml(details)}</h2>
        <p class="text-3xl font-black mt-3 mb-4 bg-black/20 py-2 px-8 rounded-full">+${data.points} PTS</p>
        <div id="tri-result" class="tri-result w-full max-w-md mx-auto">${tableHtml(view.labels, details.mix, view.parts)}</div>
        ${rankingHTML}
    `;
}

/**
 * Al revelar: completa la tabla del resultado con la receta.
 * @param {{labels: string[], parts: number[]}} triangle - Receta de la revelación
 * @returns {boolean} true si había una pantalla de resultado del triángulo
 */
export function applyTriangleReveal(triangle) {
    const box = document.getElementById('tri-result');
    if (!box) return false;
    box.innerHTML = tableHtml(triangle.labels || getTriangleLabels(), getTriangleMix(), triangle.parts);
    return true;
}
