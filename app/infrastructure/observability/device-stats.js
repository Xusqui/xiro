/**
 * @fileoverview Contadores agregados por tipo de dispositivo (etiqueta `dev`).
 *
 * Datos anónimos: solo «tipo de dispositivo × contador», sin etiqueta diaria ni
 * playerId. Cada worker acumula en memoria y vuelca a Redis cada 10 s, así un
 * evento no cuesta una petición a Redis. Un hash por hora (para «últimas 24 h»)
 * y otro por día (7 y 30 días); caducan solos. Ver docs/DEVICE_LOGS.md.
 */

const KEY_PREFIX = 'xiro:devstats:';
const HOUR_TTL_SECONDS = 49 * 3600;
const DAY_TTL_SECONDS = 31 * 24 * 3600;
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const FLUSH_INTERVAL_MS = 10000;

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
const COUNTER_SET = new Set(COUNTERS);
// Tope por suma: protege los contadores de valores absurdos (un día en ms cabe de sobra)
const MAX_AMOUNT = 1e9;
// Misma forma que deviceLabel(): «ios17/safari17/mobile». Cualquier otra cosa se descarta.
const DEV_LABEL = /^[a-z]{2,10}\d{0,3}\/[a-z]{2,10}\d{0,3}\/[a-z]{2,10}$/;

const PERIODS = {
    '24h': { count: 24, stepMs: HOUR_MS, key: hourKey },
    '7d': { count: 7, stepMs: DAY_MS, key: dayKey },
    '30d': { count: 30, stepMs: DAY_MS, key: dayKey }
};

function hourKey(timestamp) {
    return `${KEY_PREFIX}h:${new Date(timestamp).toISOString().slice(0, 13)}`;
}

function dayKey(timestamp) {
    return `${KEY_PREFIX}d:${new Date(timestamp).toISOString().slice(0, 10)}`;
}

function getLogger() {
    return require('../../config/logger');
}

function defaultRedisClient() {
    return require('../../config/redis').getRedisClient();
}

/** Suma un hash de Redis («dev|contador» → n) al resultado agrupado por dispositivo. */
function addHash(totals, hash) {
    for (const [field, raw] of Object.entries(hash || {})) {
        const [dev, counter] = field.split('|');
        if (!DEV_LABEL.test(dev) || !COUNTER_SET.has(counter)) continue;
        totals[dev] = totals[dev] || {};
        totals[dev][counter] = (totals[dev][counter] || 0) + Number(raw);
    }
    return totals;
}

function buildFlush(client, pending) {
    const batch = client.multi();
    for (const [timestamp, fields] of pending) {
        const keys = [[hourKey(timestamp), HOUR_TTL_SECONDS], [dayKey(timestamp), DAY_TTL_SECONDS]];
        for (const [key, ttl] of keys) {
            for (const [field, n] of fields) batch.hIncrBy(key, field, n);
            batch.expire(key, ttl);
        }
    }
    return batch;
}

/**
 * @param {Object} [deps]
 * @param {() => Promise<Object>} [deps.getRedisClient]
 * @param {() => number} [deps.now]
 * @param {boolean} [deps.autoFlush] Volcado periódico (desactivar en tests)
 */
function createDeviceStats({ getRedisClient = defaultRedisClient, now = Date.now, autoFlush = true } = {}) {
    let pending = new Map(); // inicio de la hora → Map(«dev|contador» → n)
    let timer = null;

    function ensureTimer() {
        if (!autoFlush || timer) return;
        timer = setInterval(() => void flush(), FLUSH_INTERVAL_MS);
        if (timer.unref) timer.unref();
    }

    /**
     * Cuenta un suceso de un tipo de dispositivo. Valores fuera de las listas se ignoran.
     * @param {unknown} dev Etiqueta de deviceLabel()
     * @param {string} counter Uno de COUNTERS
     * @param {number} [amount=1] Entero positivo (milisegundos o tramos acumulados por el móvil)
     */
    function record(dev, counter, amount = 1) {
        if (typeof dev !== 'string' || !DEV_LABEL.test(dev) || !COUNTER_SET.has(counter)) return;
        if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) return;
        const hourStart = Math.floor(now() / HOUR_MS) * HOUR_MS;
        if (!pending.has(hourStart)) pending.set(hourStart, new Map());
        const fields = pending.get(hourStart);
        const field = `${dev}|${counter}`;
        fields.set(field, (fields.get(field) || 0) + amount);
        ensureTimer();
    }

    /** Vuelca lo pendiente. Si Redis falla se pierde ese lote: son estadísticas, no datos. */
    async function flush() {
        if (pending.size === 0) return;
        const batch = pending;
        pending = new Map();
        try {
            await buildFlush(await getRedisClient(), batch).exec();
        } catch (error) {
            getLogger().warn('Device stats flush failed, batch dropped', { error: error.message });
        }
    }

    /**
     * Totales por dispositivo en el periodo.
     * @param {'24h'|'7d'|'30d'} period
     * @returns {Promise<Object<string, Object<string, number>>>}
     * @throws {Error} Si el periodo no existe o Redis falla
     */
    async function read(period) {
        const spec = PERIODS[period];
        if (!spec) throw new Error(`Unknown device stats period: ${period}`);
        const batch = (await getRedisClient()).multi();
        for (let i = 0; i < spec.count; i++) batch.hGetAll(spec.key(now() - i * spec.stepMs));
        return (await batch.exec()).reduce(addHash, {});
    }

    return { record, flush, read };
}

let shared = null;

/** @returns {ReturnType<typeof createDeviceStats>} Almacén del worker */
function getDeviceStats() {
    // Bajo Jest sin volcado periódico: no abrir conexiones a Redis desde tests ajenos.
    if (!shared) shared = createDeviceStats({ autoFlush: !process.env.JEST_WORKER_ID });
    return shared;
}

module.exports = { createDeviceStats, getDeviceStats, COUNTERS, PERIODS: Object.keys(PERIODS) };
