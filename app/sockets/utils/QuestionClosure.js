/**
 * @fileoverview Estado compartido (Redis) del ciclo de una pregunta: cierre al revelar y
 * reclamo del avance. Los workers que aún no han recibido el aviso por pub/sub lo leen aquí.
 */

'use strict';

const logger = require('../../config/logger');
const { getRedisClient } = require('../../config/redis');
const { randomUUID } = require('crypto');
const { questionSlot } = require('./QuestionSlot');

const CLOSURE_TTL_SECONDS = 2 * 60 * 60;
const ADVANCE_CLAIM_SECONDS = 5;

// Cierre de la sala (la última pregunta cerrada, `<pregunta>|<motivo>`) y cierre de cada pregunta: este último
// lo miran los votos de los juegos con decisiones, para que un voto tardío de una pregunta anterior no cuente
const closureKey = roomId => `game:closed:${roomId}`;
const questionClosedKey = (roomId, slot) => `game:closed:${roomId}:${slot}`;
const revealClaimKey = (roomId, slot) => `game:reveal-claim:${roomId}:${slot}`;
// Quien reclama: el mismo worker puede repetir el reclamo si perdió la respuesta de un script que sí se ejecutó.
// Un identificador por objeto de partida (cada worker tiene el suyo; un WeakMap no se copia ni se sincroniza)
const claimOwners = new WeakMap();

/**
 * Identificador de este worker para reclamar en una partida.
 * @param {Object} game - Partida en memoria de este worker
 * @returns {string}
 */
function claimOwnerFor(game) {
    if (!claimOwners.has(game)) claimOwners.set(game, `${process.pid}:${randomUUID()}`);
    return claimOwners.get(game);
}

// KEYS[1] reclamo, KEYS[2] cierre de la sala, KEYS[3] cierre de la pregunta · ARGV[1] dueño, ARGV[2] TTL,
// ARGV[3] `<pregunta>|<motivo>`, ARGV[4] motivo. Reclamo y cierre a la vez: o los dos o ninguno. El dueño que
// repite no vuelve a escribir: el cierre ya se escribió con el reclamo y conserva su motivo original.
const CLAIM_AND_CLOSE_SCRIPT = `
if not redis.call('SET', KEYS[1], ARGV[1], 'NX', 'EX', tonumber(ARGV[2])) then
    if redis.call('GET', KEYS[1]) == ARGV[1] then return 1 end
    return 0
end
redis.call('SET', KEYS[2], ARGV[3], 'EX', tonumber(ARGV[2]))
redis.call('SET', KEYS[3], ARGV[4], 'EX', tonumber(ARGV[2]))
return 1
`;

/**
 * @param {string} roomId - ID de sesión
 * @param {Object} game - Partida (fija la pregunta que se consulta)
 * @returns {Promise<string|null>} Motivo del cierre, o null si sigue abierta o Redis falla
 */
async function readClosure(roomId, game) {
    try {
        const redis = await getRedisClient();
        const value = await redis.get(closureKey(roomId));
        if (!value) return null;
        const [slot, trigger] = String(value).split('|');
        return slot === String(questionSlot(game)) ? trigger : null;
    } catch (error) {
        logger.warn('Failed to read question closure', { roomId, error: error.message });
        return null;
    }
}

/**
 * Reclama una clave una sola vez entre todos los workers (SET NX).
 * @param {string} key - Clave del reclamo
 * @param {number} ttlSeconds - Caducidad
 * @param {Object} logContext - Datos para el aviso si Redis falla
 * @returns {Promise<ClaimOutcome>}
 */
async function claimOnce(key, ttlSeconds, logContext) {
    try {
        const redis = await getRedisClient();
        const result = await redis.set(key, String(process.pid), { NX: true, EX: ttlSeconds });
        return result === null ? 'taken' : 'claimed';
    } catch (error) {
        logger.warn('Claim unavailable', { ...logContext, error: error.message });
        return 'unavailable';
    }
}

/**
 * @typedef {'claimed'|'taken'|'unavailable'} ClaimOutcome
 * claimed: este worker es el primero · taken: otro llegó antes · unavailable: Redis no respondió (los juegos
 * lineales siguen como si lo hubieran conseguido; los juegos con decisiones no, para no abrir dos caminos)
 */

/**
 * Reclama el paso desde una pregunta: solo un avance por pregunta entre todos los workers.
 * @param {string} roomId - ID de sesión
 * @param {number} fromIndex - Pregunta desde la que se avanza
 * @returns {Promise<ClaimOutcome>}
 */
function claimAdvance(roomId, fromIndex) {
    const key = `game:advance-lock:${roomId}:${fromIndex}`;
    return claimOnce(key, ADVANCE_CLAIM_SECONDS, { claim: 'advance', roomId, fromIndex });
}

/**
 * Reclama el revelado de una pregunta y la cierra en un solo script: lo hace un solo worker y un solo camino
 * (tiempo agotado, «todos respondieron» o el presentador), y nunca queda reclamada sin cerrar. Debe llamarse
 * antes de enviar la solución. Las claves se borran al abrir de nuevo esa pregunta (ver AtomicAnswerCounter).
 * @param {string} roomId - ID de sesión
 * @param {string|number} slot - Pregunta (ver QuestionSlot)
 * @param {string} trigger - 'timeout', 'all-answered'…
 * @param {string} owner - Quien reclama (claimOwnerFor)
 * @returns {Promise<ClaimOutcome>} claimed también si el reclamo ya era de este dueño (reintento)
 */
async function claimRevealAndClose(roomId, slot, trigger, owner) {
    try {
        const redis = await getRedisClient();
        const reply = await redis.eval(CLAIM_AND_CLOSE_SCRIPT, {
            keys: [revealClaimKey(roomId, slot), closureKey(roomId), questionClosedKey(roomId, slot)],
            arguments: [String(owner), String(CLOSURE_TTL_SECONDS), `${slot}|${trigger}`, String(trigger)]
        });
        return Number(reply) === 1 ? 'claimed' : 'taken';
    } catch (error) {
        logger.warn('Reveal claim unavailable', { roomId, slot, error: error.message });
        return 'unavailable';
    }
}

module.exports = { readClosure, claimAdvance, claimRevealAndClose, claimOwnerFor, revealClaimKey, questionClosedKey };
