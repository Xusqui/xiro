/**
 * @fileoverview Actividad de las sesiones en Redis, compartida por todos los workers.
 * - `inactivity:last` (ZSET): última actividad (ms) de cada sesión.
 * - `inactivity:warned` (HASH): sesiones con el aviso de cierre en pantalla y cuándo empezó.
 * El prefijo no es `session:` a propósito: GetActiveSessionsQuery recorre `session:*` con GET.
 * Todas las funciones lanzan si Redis falla: sin Redis no se cierra ninguna partida.
 */

'use strict';

const { getRedisClient } = require('../config/redis');

const LAST_ACTIVITY_KEY = 'inactivity:last';
const WARNED_KEY = 'inactivity:warned';

// Decide y anota en un solo paso: con varios workers solo uno recibe 'cleared' o 'close', y un
// «Seguir jugando» que llega antes que el cierre siempre gana.
const SETTLE_WARNING = `
local warnedAt = tonumber(redis.call('HGET', KEYS[2], ARGV[1]))
if not warnedAt then return 'gone' end
local last = tonumber(redis.call('ZSCORE', KEYS[1], ARGV[1]))
if not last or last > warnedAt then
    redis.call('HDEL', KEYS[2], ARGV[1])
    return last and 'cleared' or 'gone'
end
if tonumber(ARGV[2]) < warnedAt + tonumber(ARGV[3]) then return 'waiting' end
redis.call('HDEL', KEYS[2], ARGV[1])
redis.call('ZREM', KEYS[1], ARGV[1])
return 'close'
`;

/**
 * Anota la última actividad. Nunca retrocede (otro worker pudo anotar una posterior).
 * @param {Map<string, number>} activityByRoom - sesión → instante (ms)
 * @returns {Promise<void>}
 */
async function recordActivity(activityByRoom) {
    if (activityByRoom.size === 0) return;
    const redis = await getRedisClient();
    const members = Array.from(activityByRoom, ([value, score]) => ({ value, score }));
    await redis.zAdd(LAST_ACTIVITY_KEY, members, { GT: true });
}

/**
 * Empieza a contar para las sesiones que aún no tienen marca (salas recién abiertas, Redis reiniciado).
 * @param {string[]} roomIds - Sesiones en memoria de este worker
 * @param {number} now - Instante actual (ms)
 * @returns {Promise<void>}
 */
async function trackSessions(roomIds, now) {
    if (roomIds.length === 0) return;
    const redis = await getRedisClient();
    await redis.zAdd(LAST_ACTIVITY_KEY, roomIds.map(value => ({ value, score: now })), { NX: true });
}

/**
 * Sesiones sin actividad desde `before`.
 * @param {number} before - Instante límite (ms)
 * @returns {Promise<Array<{value: string, score: number}>>}
 */
async function listIdleSessions(before) {
    const redis = await getRedisClient();
    return redis.zRangeByScoreWithScores(LAST_ACTIVITY_KEY, '-inf', before);
}

/**
 * Sesiones con el aviso en pantalla.
 * @returns {Promise<Map<string, number>>} sesión → inicio del aviso (ms)
 */
async function listWarnings() {
    const redis = await getRedisClient();
    const warnings = await redis.hGetAll(WARNED_KEY);
    return new Map(Object.entries(warnings).map(([roomId, warnedAt]) => [roomId, Number(warnedAt)]));
}

/**
 * Empieza el aviso de una sesión, si no lo tenía ya.
 * @param {string} roomId - ID de sesión
 * @param {number} now - Instante actual (ms)
 * @returns {Promise<void>}
 */
async function startWarning(roomId, now) {
    const redis = await getRedisClient();
    await redis.hSetNX(WARNED_KEY, roomId, String(now));
}

/**
 * Resuelve un aviso pendiente.
 * @param {string} roomId - ID de sesión
 * @param {number} now - Instante actual (ms)
 * @param {number} closeAfterMs - Cuánto espera el aviso antes de cerrar
 * @returns {Promise<'waiting'|'cleared'|'close'|'gone'>} 'close': este worker, y solo él, debe cerrarla
 */
async function settleWarning(roomId, now, closeAfterMs) {
    const redis = await getRedisClient();
    return redis.eval(SETTLE_WARNING, {
        keys: [LAST_ACTIVITY_KEY, WARNED_KEY],
        arguments: [roomId, String(now), String(closeAfterMs)]
    });
}

/**
 * «Seguir jugando»: anota actividad y retira el aviso a la vez.
 * @param {string} roomId - ID de sesión
 * @param {number} now - Instante actual (ms)
 * @returns {Promise<void>}
 */
async function keepAlive(roomId, now) {
    const redis = await getRedisClient();
    await redis
        .multi()
        .zAdd(LAST_ACTIVITY_KEY, { value: roomId, score: now })
        .hDel(WARNED_KEY, roomId)
        .exec();
}

/**
 * Olvida una sesión que ya no existe.
 * @param {string} roomId - ID de sesión
 * @returns {Promise<void>}
 */
async function forgetSession(roomId) {
    const redis = await getRedisClient();
    await redis.zRem(LAST_ACTIVITY_KEY, roomId);
}

module.exports = {
    recordActivity,
    trackSessions,
    listIdleSessions,
    listWarnings,
    startWarning,
    settleWarning,
    keepAlive,
    forgetSession
};
