/**
 * @fileoverview Jugadores ausentes: los que llevan desconectados más que el margen de gracia. No se les espera
 * para revelar la respuesta. El margen cubre los cortes breves (bloquear el móvil, cambiar de aplicación), para no
 * cerrar la pregunta a quien está volviendo.
 */

'use strict';

const ABSENCE_GRACE_MS = 15000;
const DISCONNECTED_STATUSES = new Set(['disconnected', 'presenter_disconnected']);

function isPresent(player, now) {
    return !DISCONNECTED_STATUSES.has(player.status) || now - (player.lastSeen || 0) < ABSENCE_GRACE_MS;
}

/**
 * Apodos de la sala a los que todavía hay que esperar (conectados o dentro del margen de gracia).
 * @param {Map<string, Object>} players - Map global de jugadores
 * @param {string} roomId - ID de sesión
 * @param {number} [now] - Hora actual en ms
 * @returns {Set<string>}
 */
function presentNicknames(players, roomId, now = Date.now()) {
    const present = new Set();
    for (const player of players.values()) {
        if (player.roomId === roomId && isPresent(player, now)) present.add(player.nickname);
    }
    return present;
}

/**
 * Indica si todos los que faltan por responder están ausentes. Un apodo que ya no está en el Map (caducó) cuenta
 * como ausente. Si en la sala no queda nadie presente devuelve false: no hay para quién adelantar el revelado.
 * @param {string[]} pendingNicknames - Jugadores esperados que no han respondido
 * @param {Map<string, Object>} players - Map global de jugadores
 * @param {string} roomId - ID de sesión
 * @returns {boolean}
 */
function areAllAbsent(pendingNicknames, players, roomId) {
    const present = presentNicknames(players, roomId);
    present.delete('HOST');
    return present.size > 0 && pendingNicknames.every(nickname => !present.has(nickname));
}

module.exports = { ABSENCE_GRACE_MS, presentNicknames, areAllAbsent };
