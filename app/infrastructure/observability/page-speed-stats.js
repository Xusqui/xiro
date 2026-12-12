/**
 * @fileoverview Velocidad que ven los usuarios: cuántas cargas fueron buenas, regulares o lentas, por
 * página y clase de dispositivo. Datos anónimos: ni IP, ni apodo, ni tiempos sueltos.
 * Ver docs/PERFORMANCE.md.
 */

const { createCounterStore } = require('./counter-store');

const PAGES = Object.freeze(['inicio', 'jugador', 'presentador', 'admin', 'standalone']);
const DEVICE_CLASSES = Object.freeze(['mobile', 'tablet', 'desktop', 'tv', 'other']);
const METRICS = Object.freeze(['ttfb', 'fcp', 'lcp', 'ready', 'inp', 'cls']);
// Nota que pone el propio navegador: 0 bien, 1 regular, 2 lento
const RATINGS = Object.freeze([0, 1, 2]);

const labels = new Set(PAGES.flatMap(page => DEVICE_CLASSES.map(deviceClass => `${page}/${deviceClass}`)));

const SPEC = {
    name: 'Page speed stats',
    keyPrefix: 'xiro:pagespeed:',
    counters: METRICS.flatMap(metric => RATINGS.map(rating => `${metric}_${rating}`)),
    isValidLabel: label => labels.has(label)
};

let shared = null;

/** @returns {ReturnType<typeof createCounterStore>} Almacén del worker */
function getPageSpeedStats() {
    // Bajo Jest sin volcado periódico: no abrir conexiones a Redis desde tests ajenos.
    if (!shared) shared = createCounterStore(SPEC, { autoFlush: !process.env.JEST_WORKER_ID });
    return shared;
}

module.exports = { getPageSpeedStats, PAGES, DEVICE_CLASSES, METRICS, RATINGS };
