/**
 * @fileoverview Acumulador de mediciones de rendimiento del móvil para el panel de salud
 * (tarjeta «Dispositivos», docs/DEVICE_LOGS.md). Los tiempos se guardan por tramos, nunca
 * como valores sueltos: el informe solo dice cuántas mediciones cayeron en cada tramo.
 * Sin imports a propósito (se prueba en un vm). Lo usa client-health-reporter.js.
 */

/** Límites de los tramos en ms; el último tramo es «más de 2000 ms». */
export const BUCKET_BOUNDS_MS = [100, 250, 500, 1000, 2000];

/**
 * rtt: ida y vuelta del propio informe · ack: respuesta enviada → confirmada ·
 * delivery: pregunta enviada por el servidor → recibida · render: recibida → primer fotograma.
 */
export const LATENCY_METRICS = ['rtt', 'ack', 'delivery', 'render'];

const FORMAT_VERSION = 1;

/**
 * @param {number} ms
 * @returns {number} Índice del tramo (0 … BUCKET_BOUNDS_MS.length)
 */
export function bucketOf(ms) {
    for (let i = 0; i < BUCKET_BOUNDS_MS.length; i++) {
        if (ms <= BUCKET_BOUNDS_MS[i]) return i;
    }
    return BUCKET_BOUNDS_MS.length;
}

function isValidDuration(ms) {
    return typeof ms === 'number' && Number.isFinite(ms) && ms >= 0;
}

function emptyTotals() {
    return { count: 0, ms: 0 };
}

/** @returns {{recordLatency: Function, recordLongTask: Function, recordHidden: Function, isEmpty: Function, snapshot: Function}} */
export function createHealthStats() {
    let latencies = {};
    let longTasks = emptyTotals();
    let hidden = emptyTotals();

    function addTotal(totals, ms) {
        if (!isValidDuration(ms)) return;
        totals.count += 1;
        totals.ms += ms;
    }

    function recordLatency(metric, ms) {
        if (!LATENCY_METRICS.includes(metric) || !isValidDuration(ms)) return;
        if (!latencies[metric]) latencies[metric] = BUCKET_BOUNDS_MS.map(() => 0).concat(0);
        latencies[metric][bucketOf(ms)] += 1;
    }

    function isEmpty() {
        return Object.keys(latencies).length === 0 && longTasks.count === 0 && hidden.count === 0;
    }

    /** Informe para 'client-health' y vuelta a empezar. */
    function snapshot() {
        const report = { v: FORMAT_VERSION, ...latencies };
        if (longTasks.count > 0) report.longTasks = { count: longTasks.count, ms: Math.round(longTasks.ms) };
        if (hidden.count > 0) report.hidden = { count: hidden.count, ms: Math.round(hidden.ms) };
        latencies = {};
        longTasks = emptyTotals();
        hidden = emptyTotals();
        return report;
    }

    return {
        recordLatency,
        recordLongTask: ms => addTotal(longTasks, ms),
        recordHidden: ms => addTotal(hidden, ms),
        isEmpty,
        snapshot
    };
}
