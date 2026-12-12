/**
 * @fileoverview Informe de velocidad por página y clase de dispositivo a partir de los contadores de
 * page-speed-stats.js.
 */

const { METRICS, PAGES, DEVICE_CLASSES } = require('./page-speed-stats');

// Criterio de Core Web Vitals: una página va bien si lo va en 3 de cada 4 visitas
const MIN_GOOD_RATE = 75;
// Con menos muestras, una sola visita lenta bastaría para dar la alarma
const MIN_SAMPLES = 20;

function summarize(counters, metric) {
    const [good, fair, slow] = [0, 1, 2].map(rating => counters[`${metric}_${rating}`] || 0);
    const samples = good + fair + slow;
    if (samples === 0) return null;
    // Hacia abajo: un 74,9 % no llega al mínimo y no debe leerse «75 %»
    const goodRate = Math.floor((good * 100) / samples);
    return { samples, goodRate, isSlow: samples >= MIN_SAMPLES && goodRate < MIN_GOOD_RATE };
}

function buildRow([label, counters]) {
    const [page, deviceClass] = label.split('/');
    const measured = METRICS.map(metric => [metric, summarize(counters, metric)]).filter(([, summary]) => summary);
    return { page, deviceClass, metrics: Object.fromEntries(measured) };
}

/**
 * @param {Object<string, Object<string, number>>} totals Resultado de getPageSpeedStats().read()
 * @returns {Array<{page: string, deviceClass: string, metrics: Object<string, {samples: number, goodRate: number, isSlow: boolean}>}>}
 */
function buildPageSpeedReport(totals) {
    return Object.entries(totals)
        .map(buildRow)
        .sort(
            (a, b) =>
                PAGES.indexOf(a.page) - PAGES.indexOf(b.page) ||
                DEVICE_CLASSES.indexOf(a.deviceClass) - DEVICE_CLASSES.indexOf(b.deviceClass)
        );
}

module.exports = { buildPageSpeedReport };
