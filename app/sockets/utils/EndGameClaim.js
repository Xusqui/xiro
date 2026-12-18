/**
 * @fileoverview Reclamo atómico del fin de partida. Con varios workers, el fin puede llegar a la vez por dos
 * caminos (presentador y mando, o el último paso en dos sitios); solo el primero que reclama en Redis guarda,
 * avisa y limpia. El reclamo caduca: si su dueño muere a medias, otro intento puede terminar la partida. Al
 * acabar queda como hecho, para que un worker que se entere tarde no la repita.
 *
 * Un juego personalizado reserva antes el fin en el orden de navegación (posición `end`): si otro worker avanzó
 * o revisó primero, el fin no vale (el resumen perdería ese paso), y lo que llegue después ya es viejo.
 */

'use strict';

const crypto = require('crypto');
const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');
const { reserveNavigation, END_POSITION } = require('./NavigationOrder');

// Lo que tarda de sobra un fin completo (guardado, avisos y limpieza)
const END_CLAIM_TTL_SECONDS = 120;
// Una vez terminada, lo que dura como mucho una partida
const END_DONE_TTL_SECONDS = 6 * 60 * 60;

// La hora de inicio separa dos partidas que reutilicen el mismo ID de sesión
const endClaimKey = (roomId, game) => `game:end-claim:${roomId}:${game.gameStartTime || 0}`;

/**
 * @param {string} roomId - ID de sesión
 * @param {Object} game - Partida en memoria (para su hora de inicio)
 * @returns {Promise<'claimed'|'taken'|'unavailable'>} 'unavailable': sin Redis (se termina como antes)
 */
async function claimGameEnd(roomId, game) {
    try {
        const redis = await getRedisClient();
        const owner = `${process.pid}:${crypto.randomUUID()}`;
        const stored = await redis.set(endClaimKey(roomId, game), owner, { NX: true, EX: END_CLAIM_TTL_SECONDS });
        return stored === 'OK' ? 'claimed' : 'taken';
    } catch (error) {
        logger.warn('Fin de partida sin reclamar en Redis', { roomId, error: error.message });
        return 'unavailable';
    }
}

/**
 * Reserva el fin: primero en el orden de navegación (juegos personalizados), después el reclamo.
 * @param {string} roomId - ID de sesión
 * @param {Object} game - Partida en memoria
 * @returns {Promise<'claimed'|'taken'|'stale'|'unavailable'>} stale: otro worker movió la partida antes;
 *   unavailable: juego con decisiones sin Redis (uno lineal sin Redis termina como antes)
 */
async function reserveGameEnd(roomId, game) {
    const navigation = await reserveNavigation(game, roomId, END_POSITION);
    if (navigation !== 'reserved') return navigation;
    const outcome = await claimGameEnd(roomId, game);
    if (outcome !== 'unavailable') return outcome;
    return game.decisionTree ? 'unavailable' : 'claimed';
}

/**
 * Deja el reclamo como hecho con la caducidad de una partida.
 * @param {string} roomId - ID de sesión
 * @param {Object} game - Partida terminada
 * @returns {Promise<void>} Sin Redis solo lo registra
 */
async function markGameEndDone(roomId, game) {
    try {
        const redis = await getRedisClient();
        await redis.set(endClaimKey(roomId, game), 'done', { EX: END_DONE_TTL_SECONDS });
    } catch (error) {
        logger.warn('Fin de partida sin marcar como hecho en Redis', { roomId, error: error.message });
    }
}

module.exports = { reserveGameEnd, markGameEndDone };
