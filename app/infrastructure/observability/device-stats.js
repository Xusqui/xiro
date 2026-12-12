/**
 * @fileoverview Contadores agregados por tipo de dispositivo (etiqueta `dev`).
 *
 * Datos anónimos: solo «tipo de dispositivo × contador», sin etiqueta diaria ni
 * playerId. El volcado a Redis y la lectura por periodos están en counter-store.js.
 * Ver docs/DEVICE_LOGS.md.
 */

const { createCounterStore, PERIODS } = require('./counter-store');

const COUNTERS = Object.freeze([
    'connections',
    'reconnects',
    // 'disconnects_transport' (cierre y error mezclados) se retiró: lo guardado con ese nombre se ignora
    'disconnects_closed',
    'disconnects_error',
    'disconnects_ping',
    'disconnects_client',
    'disconnects_other',
    'warns',
    'errors',
    // Rendimiento del móvil ('client-health'): tramos 0-5 de cada tiempo, bloqueos y segundo plano
    'health_reports',
    ...['rtt', 'ack', 'delivery', 'render'].flatMap(metric => [0, 1, 2, 3, 4, 5].map(bucket => `${metric}_${bucket}`)),
    'longtask_count',
    'longtask_ms',
    'hidden_count',
    'hidden_ms'
]);
// Misma forma que deviceLabel(): «ios17/safari17/mobile». Cualquier otra cosa se descarta.
const DEV_LABEL = /^[a-z]{2,10}\d{0,3}\/[a-z]{2,10}\d{0,3}\/[a-z]{2,10}$/;

const SPEC = {
    name: 'Device stats',
    keyPrefix: 'xiro:devstats:',
    counters: COUNTERS,
    isValidLabel: label => DEV_LABEL.test(label)
};

/**
 * @param {Object} [deps] Los de createCounterStore (Redis, reloj, volcado periódico)
 * @returns {ReturnType<typeof createCounterStore>}
 */
function createDeviceStats(deps) {
    return createCounterStore(SPEC, deps);
}

let shared = null;

/** @returns {ReturnType<typeof createDeviceStats>} Almacén del worker */
function getDeviceStats() {
    // Bajo Jest sin volcado periódico: no abrir conexiones a Redis desde tests ajenos.
    if (!shared) shared = createDeviceStats({ autoFlush: !process.env.JEST_WORKER_ID });
    return shared;
}

module.exports = { createDeviceStats, getDeviceStats, COUNTERS, PERIODS };
