/**
 * @fileoverview Trivial individual: jugadores que entran con la partida empezada.
 *
 * Van en una lista de Redis propia y se incorporan al leer el estado. Escribirlos directamente en el estado perdería
 * al jugador (o la jugada) si coincide con una tirada: cada paso del turno lee el estado entero y lo vuelve a guardar.
 */

'use strict';

const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');

const LATE_JOINERS_TTL_SECONDS = 60 * 60 * 4; // como el estado de Trivial

const lateJoinersKey = roomId => `trivial:latejoiners:${roomId}`;

/**
 * Apunta a un jugador que entra tarde.
 * @param {string} roomId - ID de sesión
 * @param {string} nickname - Apodo
 * @returns {Promise<void>} Lanza si falla Redis
 */
async function rememberLateJoiner(roomId, nickname) {
    const client = await getRedisClient();
    await client.rPush(lateJoinersKey(roomId), nickname);
    await client.expire(lateJoinersKey(roomId), LATE_JOINERS_TTL_SECONDS);
}

/**
 * Apodos que han entrado tarde, por orden de llegada.
 * @param {Object} client - Cliente de Redis
 * @param {string} roomId - ID de sesión
 * @returns {Promise<string[]>} Vacío si falla Redis: la partida sigue y se incorporan en la siguiente lectura
 */
async function readLateJoiners(client, roomId) {
    try {
        return (await client.lRange(lateJoinersKey(roomId), 0, -1)) || [];
    } catch (error) {
        logger.warn('Trivial: no se pudo leer quién ha entrado tarde', { roomId, error: error.message });
        return [];
    }
}

/**
 * Olvida la lista al cerrar la partida.
 * @param {Object} client - Cliente de Redis
 * @param {string} roomId - ID de sesión
 * @returns {Promise<void>}
 */
async function forgetLateJoiners(client, roomId) {
    await client.del(lateJoinersKey(roomId));
}

/**
 * Añade al final del orden de turnos a quien aún no está en la partida. Solo modo individual: en equipos el turno es
 * del equipo y quien entra tarde no tiene ninguno.
 * @param {Object} state - Estado Trivial (se modifica)
 * @param {string[]} nicknames - Apodos por orden de llegada
 * @param {function(): Object} createPlayer - Crea un jugador sin quesitos en la casilla de salida
 * @returns {void}
 */
function addLateJoiners(state, nicknames, createPlayer) {
    for (const nickname of nicknames) {
        if (Object.hasOwn(state.players, nickname)) continue;
        state.players[nickname] = createPlayer();
        state.turnOrder.push(nickname);
    }
}

module.exports = { rememberLateJoiner, readLateJoiners, forgetLateJoiners, addLateJoiners };
