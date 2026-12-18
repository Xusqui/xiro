/**
 * @fileoverview Votos de las encuestas de un juego con decisiones. Se suman en Redis solo si la pregunta
 * sigue abierta, en un único script con su marca de cierre (`game:closed:<sala>:<pregunta>`, QuestionClosure):
 * Redis ejecuta los scripts de uno en uno, así que un voto que llega tras el cierre ya no cuenta y el
 * recuento que lee el revelado después de cerrar es el definitivo. Los juegos lineales no pasan por aquí.
 */

'use strict';

const logger = require('../../config/logger');
const { getRedisClient } = require('../../config/redis');
const { questionClosedKey } = require('./QuestionClosure');

const STATS_TTL_SECONDS = 6 * 60 * 60; // como AnswerStatsStore
const votersKey = (roomId, slot) => `game:decision-voters:${roomId}:${slot}`;

// KEYS[1] cierre de la pregunta, KEYS[2] recuento, KEYS[3] voto contado de cada jugador · ARGV[1] TTL,
// ARGV[2] jugador, ARGV[3] su voto (JSON), ARGV[4..] campos a sumar. Devuelve {2, voto que contó} si el jugador
// ya votó (reintento o dos envíos a la vez: no suma, aunque ya esté cerrada), {0} si está cerrada y {1} si suma.
const RECORD_WHILE_OPEN_SCRIPT = `
local counted = redis.call('HGET', KEYS[3], ARGV[2])
if counted then
    return {2, counted}
end
if redis.call('EXISTS', KEYS[1]) == 1 then
    return {0}
end
redis.call('HSET', KEYS[3], ARGV[2], ARGV[3])
for i = 4, #ARGV do
    redis.call('HINCRBY', KEYS[2], ARGV[i], 1)
end
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[1]))
redis.call('EXPIRE', KEYS[3], tonumber(ARGV[1]))
return {1}
`;
const OUTCOME_BY_REPLY = Object.freeze({ 0: 'closed', 1: 'recorded', 2: 'already' });

/** Voto guardado en Redis (JSON), o null si no se puede leer. */
function parseSelection(raw, context) {
    try {
        const selection = JSON.parse(raw);
        if (Number.isInteger(selection?.index)) return { index: selection.index };
        const indices = selection?.selectedIndices;
        return Array.isArray(indices) && indices.every(Number.isInteger) ? { selectedIndices: indices } : null;
    } catch (error) {
        logger.warn('Voto contado ilegible en Redis', { ...context, error: error.message });
        return null;
    }
}

/**
 * Suma el voto de un jugador si la pregunta sigue abierta y aún no había votado.
 * @param {Object} vote
 * @param {string} vote.roomId - ID de sesión
 * @param {string|number} vote.slot - Pregunta, como la marca de cierre (QuestionSlot)
 * @param {string|number} vote.statsSlot - Clave del recuento (la pregunta, o `<pregunta>:sm` en la múltiple)
 * @param {string} vote.voter - Apodo del jugador: su voto cuenta una sola vez
 * @param {Object} vote.selection - Su voto ({ index } o { selectedIndices }), para devolverlo en un reintento
 * @param {string[]} vote.fields - Campos que suman uno
 * @returns {Promise<{outcome: 'recorded'|'already'|'closed'|'unavailable', selection: (Object|null)}>} selection es
 *   el voto que cuenta (el de ahora o el de un envío anterior). unavailable también si se perdió la respuesta de
 *   Redis: repetir el envío es seguro
 */
async function recordVotesWhileOpen({ roomId, slot, statsSlot, voter, selection, fields }) {
    try {
        const redis = await getRedisClient();
        const reply = await redis.eval(RECORD_WHILE_OPEN_SCRIPT, {
            keys: [questionClosedKey(roomId, slot), `answerstats:${roomId}:${statsSlot}`, votersKey(roomId, slot)],
            arguments: [String(STATS_TTL_SECONDS), String(voter), JSON.stringify(selection), ...fields.map(String)]
        });
        const [code, counted] = Array.isArray(reply) ? reply : [reply];
        const outcome = OUTCOME_BY_REPLY[Number(code)] || 'unavailable';
        if (outcome === 'recorded') return { outcome, selection };
        if (outcome === 'already') {
            const saved = parseSelection(counted, { roomId, slot });
            // Nunca sustituir un voto ilegible por el del reintento.
            if (!saved || Array.isArray(saved.selectedIndices) !== Array.isArray(selection.selectedIndices)) {
                return { outcome: 'unavailable', selection: null };
            }
            return { outcome, selection: saved };
        }
        return { outcome, selection: null };
    } catch (error) {
        logger.warn('Voto de juego con decisiones sin contar en Redis', { roomId, slot, error: error.message });
        return { outcome: 'unavailable', selection: null };
    }
}

/**
 * Lee el voto que contó de un jugador (para responder a un reintento que llega con la pregunta ya cerrada).
 * @param {string} roomId - ID de sesión
 * @param {string|number} slot - Pregunta
 * @param {string} voter - Apodo del jugador
 * @returns {Promise<{status: 'counted'|'none'|'unavailable', selection: (Object|null)}>}
 */
async function loadCountedSelection(roomId, slot, voter) {
    try {
        const redis = await getRedisClient();
        const raw = await redis.hGet(votersKey(roomId, slot), String(voter));
        if (raw === null || raw === undefined) return { status: 'none', selection: null };
        return { status: 'counted', selection: parseSelection(raw, { roomId, slot }) };
    } catch (error) {
        logger.warn('Voto contado sin leer de Redis', { roomId, slot, error: error.message });
        return { status: 'unavailable', selection: null };
    }
}

module.exports = { recordVotesWhileOpen, loadCountedSelection };
