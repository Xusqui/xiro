/**
 * @fileoverview Resumen del rendimiento del móvil por tipo de dispositivo a partir de los
 * contadores de 'client-health' (tramos de tiempo, bloqueos). Lo usa device-report.js.
 *
 * Los tiempos llegan por tramos (≤100, ≤250, ≤500, ≤1000, ≤2000, >2000 ms), así que mediana
 * y p95 se dan como tramo, no como milisegundos exactos. «Lento» = más de 500 ms.
 */

const LATENCY_METRICS = Object.freeze(['rtt', 'ack', 'delivery', 'render']);
const BUCKET_COUNT = 6;
const SLOW_FROM_BUCKET = 3;

function bucketsOf(raw, metric) {
    return Array.from({ length: BUCKET_COUNT }, (_, i) => Number(raw[`${metric}_${i}`]) || 0);
}

/** Tramo en el que se alcanza la fracción q de las muestras. */
function percentileBucket(buckets, samples, q) {
    let seen = 0;
    for (let i = 0; i < buckets.length; i++) {
        seen += buckets[i];
        if (seen >= q * samples) return i;
    }
    return buckets.length - 1;
}

/**
 * Muestras y muestras lentas de una medida.
 * @param {Object<string, number>} raw Contadores de un dispositivo
 * @param {string} metric
 * @returns {{samples: number, slow: number}}
 */
function slowAndSamples(raw, metric) {
    const buckets = bucketsOf(raw, metric);
    const samples = buckets.reduce((sum, n) => sum + n, 0);
    const slow = buckets.slice(SLOW_FROM_BUCKET).reduce((sum, n) => sum + n, 0);
    return { samples, slow };
}

function latencySummary(raw, metric) {
    const buckets = bucketsOf(raw, metric);
    const { samples, slow } = slowAndSamples(raw, metric);
    if (samples === 0) return null;
    return {
        samples,
        p50: percentileBucket(buckets, samples, 0.5),
        p95: percentileBucket(buckets, samples, 0.95),
        slowRate: Math.round((slow / samples) * 1000) / 10
    };
}

/**
 * @param {Object<string, number>} raw Contadores de un dispositivo
 * @param {number} connections
 * @returns {Object} { rtt, ack, delivery, render: resumen|null, longTasks: por cada 100 conexiones|null }
 */
function perfOf(raw, connections) {
    const perf = {};
    for (const metric of LATENCY_METRICS) perf[metric] = latencySummary(raw, metric);
    const longTasks = Number(raw.longtask_count) || 0;
    perf.longTasks = connections ? Math.round((longTasks / connections) * 1000) / 10 : null;
    return perf;
}

module.exports = { LATENCY_METRICS, perfOf, slowAndSamples };
