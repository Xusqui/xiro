/**
 * @fileoverview ¿La partida está terminando? Mientras termina (en este worker, `ended`, o en otro que reclamó el
 * final, `ending`) nadie avanza, revisa ni elige camino: el resumen y los resultados se calculan sobre un camino
 * que ya no cambia. Quien espera a Redis lo vuelve a mirar antes de tocar la partida.
 *
 * ARQUITECTURA: Domain Service (funciones puras, sin I/O).
 *
 * @module domain/services/GameLifecyclePolicy
 */

'use strict';

/** Respuesta de un movimiento rechazado porque la partida está terminando. */
const GAME_ENDED_REFUSAL = Object.freeze({ success: false, reason: 'game-ended' });

/**
 * @param {Object} [game] - Partida en memoria
 * @returns {boolean} true si terminó o está terminando en algún worker
 */
function isGameFinishing(game) {
    return Boolean(game?.ended || game?.ending);
}

module.exports = { isGameFinishing, GAME_ENDED_REFUSAL };
