/**
 * @fileoverview Contadores agregados «etiqueta × contador» sobre Redis, para estadísticas anónimas.
 *
 * Cada worker acumula en memoria y vuelca a Redis cada 10 s, así contar no cuesta una petición a
 * Redis. Un hash por hora (para «últimas 24 h») y otro por día (7 y 30 días); caducan solos.
 * Lo usan device-stats.js (docs/DEVICE_LOGS.md) y page-speed-stats.js (docs/PERFORMANCE.md).
 */

const HOUR_TTL_SECONDS = 49 * 3600;
const DAY_TTL_SECONDS = 31 * 24 * 3600;
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const FLUSH_INTERVAL_MS = 10000;
// Tope por suma: protege los contadores de valores absurdos (un día en ms cabe de sobra)
const MAX_AMOUNT = 1e9;

const hourSuffix = timestamp => `h:${new Date(timestamp).toISOString().slice(0, 13)}`;
const daySuffix = timestamp => `d:${new Date(timestamp).toISOString().slice(0, 10)}`;

const PERIODS = {
    '24h': { count: 24, stepMs: HOUR_MS, suffix: hourSuffix },
    '7d': { count: 7, stepMs: DAY_MS, suffix: daySuffix },
    '30d': { count: 30, stepMs: DAY_MS, suffix: daySuffix }
};

function getLogger() {
    return require('../../config/logger');
}

function defaultRedisClient() {
    return require('../../config/redis').getRedisClient();
}

function sumInto(map, key, amount) {
    map.set(key, (map.get(key) || 0) + amount);
}

function buildFlush(client, keyPrefix, pending) {
    const batch = client.multi();
    for (const [timestamp, fields] of pending) {
        const keys = [
            [keyPrefix + hourSuffix(timestamp), HOUR_TTL_SECONDS],
            [keyPrefix + daySuffix(timestamp), DAY_TTL_SECONDS]
        ];
        for (const [key, ttl] of keys) {
            for (const [field, n] of fields) batch.hIncrBy(key, field, n);
            batch.expire(key, ttl);
        }
    }
    return batch;
}

/**
 * @param {Object} spec
 * @param {string} spec.name Nombre en los avisos del log («Device stats»)
 * @param {string} spec.keyPrefix Prefijo de las claves de Redis
 * @param {Iterable<string>} spec.counters Lista cerrada de contadores
 * @param {function(string): boolean} spec.isValidLabel Etiquetas admitidas; el resto se descarta
 * @param {Object} [deps]
 * @param {() => Promise<Object>} [deps.getRedisClient]
 * @param {() => number} [deps.now]
 * @param {boolean} [deps.autoFlush] Volcado periódico (desactivar en tests)
 * @returns {{record: Function, flush: Function, read: Function}}
 */
function createCounterStore(
    { name, keyPrefix, counters, isValidLabel },
    { getRedisClient = defaultRedisClient, now = Date.now, autoFlush = true } = {}
) {
    const counterSet = new Set(counters);
    let pending = new Map(); // inicio de la hora → Map(«etiqueta|contador» → n)
    let timer = null;

    const isKnown = (label, counter) => typeof label === 'string' && isValidLabel(label) && counterSet.has(counter);

    function ensureTimer() {
        if (!autoFlush || timer) return;
        timer = setInterval(() => void flush(), FLUSH_INTERVAL_MS);
        if (timer.unref) timer.unref();
    }

    /**
     * Cuenta un suceso. Valores fuera de las listas se ignoran.
     * @param {unknown} label
     * @param {string} counter Uno de spec.counters
     * @param {number} [amount=1] Entero positivo
     */
    function record(label, counter, amount = 1) {
        if (!isKnown(label, counter)) return;
        if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) return;
        const hourStart = Math.floor(now() / HOUR_MS) * HOUR_MS;
        if (!pending.has(hourStart)) pending.set(hourStart, new Map());
        sumInto(pending.get(hourStart), `${label}|${counter}`, amount);
        ensureTimer();
    }

    /** Vuelca lo pendiente. Si Redis falla se pierde ese lote: son estadísticas, no datos. */
    async function flush() {
        if (pending.size === 0) return;
        const batch = pending;
        pending = new Map();
        try {
            await buildFlush(await getRedisClient(), keyPrefix, batch).exec();
        } catch (error) {
            getLogger().warn(`${name} flush failed, batch dropped`, { error: error.message });
        }
    }

    /** Suma un hash de Redis («etiqueta|contador» → n) al resultado agrupado por etiqueta. */
    function addHash(totals, hash) {
        for (const [field, raw] of Object.entries(hash || {})) {
            const [label, counter] = field.split('|');
            if (!isKnown(label, counter)) continue;
            totals[label] = totals[label] || {};
            totals[label][counter] = (totals[label][counter] || 0) + Number(raw);
        }
        return totals;
    }

    /**
     * Totales por etiqueta en el periodo.
     * @param {'24h'|'7d'|'30d'} period
     * @returns {Promise<Object<string, Object<string, number>>>}
     * @throws {Error} Si el periodo no existe o Redis falla
     */
    async function read(period) {
        const spec = PERIODS[period];
        if (!spec) throw new Error(`Unknown ${name} period: ${period}`);
        const batch = (await getRedisClient()).multi();
        for (let i = 0; i < spec.count; i++) batch.hGetAll(keyPrefix + spec.suffix(now() - i * spec.stepMs));
        return (await batch.exec()).reduce(addHash, {});
    }

    return { record, flush, read };
}

module.exports = { createCounterStore, PERIODS: Object.keys(PERIODS) };
