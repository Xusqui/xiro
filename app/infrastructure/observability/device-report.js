/**
 * @fileoverview Informe por tipo de dispositivo a partir de los contadores de
 * device-stats.js: tasas por cada 100 conexiones y anomalías.
 *
 * Un dispositivo es anómalo en una métrica cuando su tasa es al menos el doble
 * que la del RESTO de dispositivos (no la media global: si un tipo domina, la
 * media sería casi su propia tasa y nunca destacaría). Para no marcar ruido se
 * exigen conexiones suficientes en ambos lados y un mínimo de sucesos. Para los
 * tiempos del móvil se compara el % de muestras lentas (device-perf.js).
 */

const { LATENCY_METRICS, perfOf, slowAndSamples } = require('./device-perf');

// Las que pueden ser anómalas. Los cierres normales (closed, client) son como acaba casi
// toda conexión: se cuentan, pero no indican un problema.
const RATE_METRICS = Object.freeze(['reconnects', 'disconnects_error', 'disconnects_ping', 'warns', 'errors']);
const COUNT_METRICS = Object.freeze([
    'connections',
    ...RATE_METRICS,
    'disconnects_closed',
    'disconnects_client',
    'disconnects_other'
]);
const DEFAULTS = Object.freeze({ minConnections: 20, minEvents: 5, factor: 2 });
const LABEL_PARTS = /^([a-z]+)(\d*)\/([a-z]+)(\d*)\/([a-z]+)$/;

function per100(count, connections) {
    if (!connections) return null;
    return Math.round((count / connections) * 1000) / 10;
}

/** Partes de una etiqueta ya validada con LABEL_PARTS. */
function parseLabel(dev) {
    const [, os, osVersion, browser, browserVersion, deviceClass] = LABEL_PARTS.exec(dev);
    const version = raw => (raw ? Number(raw) : null);
    return { os, osVersion: version(osVersion), browser, browserVersion: version(browserVersion), deviceClass };
}

function countsOf(raw = {}) {
    const counts = {};
    for (const metric of COUNT_METRICS) counts[metric] = Number(raw[metric]) || 0;
    return counts;
}

function sumCounts(devices) {
    const totals = countsOf();
    for (const { counts } of devices) for (const metric of COUNT_METRICS) totals[metric] += counts[metric];
    return totals;
}

/**
 * Compara la tasa de un dispositivo (own / base) con la del resto ((total − own) / (totalBase − base)).
 * La base son conexiones o, para los tiempos del móvil, muestras.
 */
function compareToRest(metric, { own, base, total, totalBase }, options) {
    const restBase = totalBase - base;
    if (base < options.minConnections || restBase < options.minConnections || own < options.minEvents) return null;
    const restRate = (total - own) / restBase;
    if (restRate === 0) return { metric, ratio: null };
    const ratio = Math.round((own / base / restRate) * 10) / 10;
    return ratio >= options.factor ? { metric, ratio } : null;
}

function anomalyFor(metric, counts, totals, options) {
    const figures = { own: counts[metric], base: counts.connections, total: totals[metric], totalBase: totals.connections };
    return compareToRest(metric, figures, options);
}

/** Anomalías de lentitud: % de muestras de más de 500 ms frente al resto. */
function slowAnomalies(device, entries, options) {
    return LATENCY_METRICS.map(metric => {
        const mine = slowAndSamples(device.raw, metric);
        const all = entries.map(([, raw]) => slowAndSamples(raw, metric));
        const figures = {
            own: mine.slow,
            base: mine.samples,
            total: all.reduce((sum, item) => sum + item.slow, 0),
            totalBase: all.reduce((sum, item) => sum + item.samples, 0)
        };
        return compareToRest(`${metric}_slow`, figures, options);
    }).filter(Boolean);
}

/**
 * @param {Object<string, Object<string, number>>} totalsByDevice Salida de deviceStats.read()
 * @param {Partial<typeof DEFAULTS>} [options]
 * @returns {{totals: Object<string, number>, devices: Array<Object>}}
 */
function buildDeviceReport(totalsByDevice, options = {}) {
    const settings = { ...DEFAULTS, ...options };
    const entries = Object.entries(totalsByDevice || {}).filter(([dev]) => LABEL_PARTS.test(dev));
    if (entries.length === 0) return { totals: { connections: 0 }, devices: [] };

    const devices = entries.map(([dev, raw]) => ({ dev, ...parseLabel(dev), counts: countsOf(raw), raw }));
    const totals = sumCounts(devices);
    for (const device of devices) {
        const { counts } = device;
        device.rates = Object.fromEntries(RATE_METRICS.map(metric => [metric, per100(counts[metric], counts.connections)]));
        device.anomalies = RATE_METRICS.map(metric => anomalyFor(metric, counts, totals, settings))
            .filter(Boolean)
            .concat(slowAnomalies(device, entries, settings));
        device.lowSample = counts.connections < settings.minConnections;
        device.perf = perfOf(device.raw, counts.connections);
        delete device.raw;
    }
    devices.sort((a, b) => b.counts.connections - a.counts.connections || a.dev.localeCompare(b.dev));
    return { totals, devices };
}

module.exports = { buildDeviceReport, RATE_METRICS };
