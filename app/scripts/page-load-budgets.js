/**
 * @fileoverview Presupuestos de carga de cada página, para un móvil medio con 4G lento por HTTP/2 y sin
 * nada en caché. Los comprueba scripts/measure-page-load.js. Ver docs/PERFORMANCE.md.
 *
 * Si una página se pasa, primero se busca qué ha crecido; el límite solo se sube a sabiendas.
 */

'use strict';

const PAGE_BUDGETS = Object.freeze({
    'index.html': { requests: 52, transferKb: 265, readyMs: 2800 },
    'jugador.html': { requests: 150, transferKb: 370, readyMs: 4500 },
    'presentador.html': { requests: 158, transferKb: 680, readyMs: 6300 },
    'admin.html': { requests: 82, transferKb: 770, readyMs: 6000 },
    'standalone.html': { requests: 54, transferKb: 370, readyMs: 3900 }
});

/**
 * @param {number[]} values
 * @returns {number} Valor central, que ignora una carga rara suelta
 */
function median(values) {
    return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

/**
 * @param {Object<string, number>} measured Lo medido en la página
 * @param {Object<string, number>} budget Límite de cada medida
 * @returns {Array<{metric: string, measured: number|undefined, limit: number}>} Lo que se pasa o falta
 */
function findOverruns(measured, budget) {
    return Object.entries(budget)
        .filter(([metric, limit]) => !(measured[metric] <= limit))
        .map(([metric, limit]) => ({ metric, measured: measured[metric], limit }));
}

module.exports = { PAGE_BUDGETS, findOverruns, median };
