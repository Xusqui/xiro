/**
 * @fileoverview Orden global de la navegación de los juegos personalizados (avanzar y revisar). Cada movimiento
 * reclama en Redis el paso desde la posición que ve el worker (`<índice>:p` jugando, `<índice>:r` revisando):
 * de dos movimientos a la vez desde la misma posición solo sale adelante uno. Cada movimiento aceptado lleva una
 * revisión que crece; viaja en next-question-sync y slide-review-sync para que los demás workers descarten los
 * mensajes viejos (compareNavigation).
 */

'use strict';

const logger = require('../../config/logger');
const { getRedisClient } = require('../../config/redis');
const { isNavigable } = require('../../domain/services/SlideNavigationPolicy');
const { claimOwnerFor } = require('./QuestionClosure');

const NAVIGATION_TTL_SECONDS = 6 * 60 * 60;
// Posición final: la reserva el fin de la partida, y ningún movimiento sale ya de ella
const END_POSITION = 'end';
const navigationKey = (roomId, gameStartTime) => `game:nav:${roomId}:${gameStartTime || 0}`;

// KEYS[1] `<revisión>|<posición>|<dueño>` · ARGV[1] posición de partida, ARGV[2] destino, ARGV[3] TTL,
// ARGV[4] revisión que conoce el worker ('' si ninguna), ARGV[5] dueño (la partida en memoria de este worker).
// Sin revisión se compara la posición. Con revisión se exige que coincida, incluso al volver a la misma
// posición. Solo un juego lineal (ARGV[6] = '1') puede haber cambiado de posición sin Redis.
// El mismo dueño puede recuperar la respuesta perdida del movimiento inmediatamente siguiente.
const CLAIM_NAVIGATION_SCRIPT = `
local current = redis.call('GET', KEYS[1])
local revision = 1
if current then
    local first = string.find(current, '|', 1, true)
    local second = string.find(current, '|', first + 1, true)
    local storedRevision = string.sub(current, 1, first - 1)
    local storedPosition = second and string.sub(current, first + 1, second - 1) or string.sub(current, first + 1)
    local storedOwner = second and string.sub(current, second + 1) or ''
    -- El fin no admite movimientos. Repetirlo desde la última revisión jugada permite que otro
    -- worker intente el SET NX de EndGameClaim si el primero murió. No se crea una revisión nueva.
    if storedPosition == 'end' then
        local known = tonumber(ARGV[4]) or 0
        local last = tonumber(storedRevision)
        if ARGV[2] == 'end' and (known == last or known + 1 == last) then return {1, last} end
        return {0, last}
    end
    local hasRevision = ARGV[4] ~= ''
    local staleRevision = hasRevision and storedRevision ~= ARGV[4]
    local canReconcile = hasRevision and ARGV[6] == '1' and not staleRevision
    if staleRevision or (storedPosition ~= ARGV[1] and not canReconcile) then
        local expectedNext = (tonumber(ARGV[4]) or 0) + 1
        if storedOwner == ARGV[5] and storedPosition == ARGV[2] and tonumber(storedRevision) == expectedNext then
            return {1, expectedNext}
        end
        return {0, tonumber(storedRevision)}
    end
    revision = tonumber(storedRevision) + 1
end
redis.call('SET', KEYS[1], revision .. '|' .. ARGV[2] .. '|' .. ARGV[5], 'EX', tonumber(ARGV[3]))
return {1, revision}
`;

/**
 * @param {Object} game - Partida en memoria
 * @returns {string} Posición de la partida: `<índice>:p` jugando, `<índice>:r` revisando
 */
function positionOf(game) {
    return `${game.currentIndex}:${game.reviewMode ? 'r' : 'p'}`;
}

/**
 * Reclama en Redis el movimiento de `from` a `to`.
 * @returns {Promise<{outcome: 'claimed'|'stale'|'unavailable', revision?: number}>}
 */
async function claimNavigation(roomId, game, { from, to, knownRevision, owner }) {
    try {
        const redis = await getRedisClient();
        const known = Number.isInteger(knownRevision) ? String(knownRevision) : '';
        const reply = await redis.eval(CLAIM_NAVIGATION_SCRIPT, {
            keys: [navigationKey(roomId, game.gameStartTime)],
            arguments: [from, to, String(NAVIGATION_TTL_SECONDS), known, owner, game.decisionTree ? '0' : '1']
        });
        const [claimed, revision] = Array.isArray(reply) ? reply.map(Number) : [];
        if (!Number.isInteger(revision)) return { outcome: 'unavailable' };
        return { outcome: claimed === 1 ? 'claimed' : 'stale', revision };
    } catch (error) {
        logger.warn('Navigation claim unavailable', { roomId, error: error.message });
        return { outcome: 'unavailable' };
    }
}

/**
 * Reserva el movimiento de la partida a `to` en el orden global y guarda su revisión en la partida.
 * Las partidas que no son juegos personalizados no navegan hacia atrás: no reclaman nada.
 * @param {Object} game - Partida en memoria
 * @param {string} roomId - ID de sesión
 * @param {string} to - Posición destino (`<índice>:p` o `<índice>:r`)
 * @returns {Promise<'reserved'|'stale'|'unavailable'>} unavailable: juego con decisiones sin Redis (un juego
 *   lineal sin Redis sigue como antes, sin revisión nueva)
 */
async function reserveNavigation(game, roomId, to) {
    if (!isNavigable(game)) return 'reserved';
    const from = positionOf(game);
    const knownRevision = game.navRevision;
    const { outcome, revision } = await claimNavigation(roomId, game, {
        from,
        to,
        knownRevision,
        owner: claimOwnerFor(game)
    });
    if (game.navRevision !== knownRevision || positionOf(game) !== from) return 'stale';
    if (outcome === 'unavailable') return game.decisionTree ? 'unavailable' : 'reserved';
    if (outcome !== 'claimed') return 'stale';
    game.navRevision = revision;
    return 'reserved';
}

/** Compara épocas cuando el mensaje o la partida no traen revisión (movimientos sin Redis). */
function compareByEpoch(game, message) {
    const localEpoch = game._epoch || 0;
    if (!Number.isInteger(message._epoch)) return 'newer';
    if (message._epoch < localEpoch) return 'older';
    return message._epoch === localEpoch && message.currentIndex === game.currentIndex ? 'same' : 'newer';
}

/**
 * Dice si un mensaje de navegación de otro worker es más nuevo, el mismo movimiento repetido o más viejo que lo
 * que ya sabe esta partida.
 * @param {Object} game - Partida en memoria
 * @param {{navRevision?: number, _epoch?: number, currentIndex?: number}} message - Mensaje recibido
 * @returns {'newer'|'same'|'older'}
 */
function compareNavigation(game, message) {
    if (!Number.isInteger(game.navRevision) || !Number.isInteger(message.navRevision)) {
        return compareByEpoch(game, message);
    }
    if (message.navRevision < game.navRevision) return 'older';
    if (message.navRevision > game.navRevision) return 'newer';
    if (message.currentIndex === game.currentIndex) return 'same';
    // La misma revisión en otra posición: un movimiento que se hizo sin Redis; decide la época
    return compareByEpoch(game, message);
}

module.exports = { reserveNavigation, positionOf, compareNavigation, navigationKey, END_POSITION };
