/**
 * @fileoverview Etiqueta diaria de dispositivo para seguir una sesión en los logs.
 *
 * tag = HMAC(clave del día, playerId), recortado a 8 hex. La clave vive solo en
 * Redis (compartida por los workers) y caduca a las ~25 h: pasado el día nadie,
 * ni el administrador, puede volver a relacionar una etiqueta con un playerId.
 * Así los logs permiten seguir «conecta → lag → reconecta → aviso» sin apodos
 * ni identificadores persistentes. Ver docs/DEVICE_LOGS.md.
 */

const crypto = require('crypto');

const KEY_PREFIX = 'xiro:log-tag-key:';
const KEY_TTL_SECONDS = 25 * 3600;
const TAG_LENGTH = 8;
const DAY_MS = 24 * 3600 * 1000;
// Tope de la caché de etiquetas: con más jugadores distintos en un día se vacía y se recalcula.
const MAX_CACHED_TAGS = 20000;

function dayOf(timestamp) {
    return new Date(timestamp).toISOString().slice(0, 10);
}

function newSecret() {
    return crypto.randomBytes(32).toString('hex');
}

function getLogger() {
    return require('../../config/logger');
}

async function loadSharedSecret(getRedisClient, day) {
    const client = await getRedisClient();
    await client.set(KEY_PREFIX + day, newSecret(), { NX: true, EX: KEY_TTL_SECONDS });
    const secret = await client.get(KEY_PREFIX + day);
    if (!secret) throw new Error('daily log-tag key missing after SET NX');
    return secret;
}

/**
 * @param {Object} [deps]
 * @param {() => Promise<{set: Function, get: Function}>} [deps.getRedisClient]
 * @param {() => number} [deps.now]
 * @returns {{tagFor: (playerId: unknown) => string|undefined, refresh: () => Promise<void>}}
 */
function createDeviceTagger({ getRedisClient = defaultRedisClient, now = Date.now } = {}) {
    let current = null; // { day, endsAt, secret, tags: Map(playerId → tag) }
    let pending = null;

    function activate(day, secret) {
        current = { day, endsAt: Date.parse(day) + DAY_MS, secret, tags: new Map() };
    }

    async function load(day) {
        try {
            activate(day, await loadSharedSecret(getRedisClient, day));
        } catch (error) {
            // Etiquetas válidas solo dentro de este worker: peor que compartidas, mejor que ninguna.
            activate(day, newSecret());
            getLogger().warn('Device log tag: Redis unavailable, using worker-local key', { error: error.message });
        }
    }

    /** Carga (una sola vez a la vez) la clave del día en curso. */
    function refresh() {
        const day = dayOf(now());
        if (current?.day === day) return Promise.resolve();
        if (!pending) pending = load(day).finally(() => (pending = null));
        return pending;
    }

    /**
     * Etiqueta del jugador, o undefined si aún no hay clave del día o no hay playerId.
     * @param {unknown} playerId
     * @returns {string|undefined}
     */
    function tagFor(playerId) {
        if (typeof playerId !== 'string' || playerId === '') return undefined;
        // Comparar con el fin del día evita formatear la fecha en cada evento.
        const timestamp = now();
        if (!current || timestamp >= current.endsAt || timestamp < current.endsAt - DAY_MS) {
            void refresh();
            return undefined;
        }
        return current.tags.get(playerId) || computeTag(current, playerId);
    }

    function computeTag(state, playerId) {
        if (state.tags.size >= MAX_CACHED_TAGS) state.tags.clear();
        const tag = crypto.createHmac('sha256', state.secret).update(playerId).digest('hex').slice(0, TAG_LENGTH);
        state.tags.set(playerId, tag);
        return tag;
    }

    return { tagFor, refresh };
}

function defaultRedisClient() {
    return require('../../config/redis').getRedisClient();
}

let sharedTagger = null;

/** @returns {ReturnType<typeof createDeviceTagger>} Etiquetador del worker */
function getDeviceTagger() {
    if (!sharedTagger) sharedTagger = createDeviceTagger();
    return sharedTagger;
}

module.exports = { createDeviceTagger, getDeviceTagger };
