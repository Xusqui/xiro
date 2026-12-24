'use strict';

/**
 * @fileoverview Trivial - reparto de la tirada. Quien tira recibe el número al momento, para que su dado gire
 * hasta esa cara; el resto (presentador, TV y demás jugadores) lo recibe cuando el dado ya se ha parado. Si no,
 * las casillas iluminadas del tablero desvelan el número antes que el dado.
 */

const logger = require('../../../config/logger');
const trivialState = require('../../services/TrivialGameState');

const DICE_ROLLED_EVENT = 'trivial-dice-rolled';

// El dado gira 1,2 s en el móvil (public/js/player/dice3d.js); el resto es margen para la red
const DICE_REVEAL_DELAY_MS = 1500;

/** Sin poder leer el estado se da por vigente: peor es dejar el tablero sin casillas. */
async function isRollStillPending(roomId) {
    try {
        const state = await trivialState.getTrivialState(roomId);
        return state?.phase === 'waiting_move';
    } catch (err) {
        logger.warn('trivial: could not check the roll before revealing it', { roomId, error: err.message });
        return true;
    }
}

async function revealRollToOthers({ io, rollerSocketId, roomId, payload }) {
    if (!(await isRollStillPending(roomId))) return;
    io.to(roomId).except(rollerSocketId).emit(DICE_ROLLED_EVENT, payload);
}

/**
 * Envía el resultado de una tirada a la sala.
 * @param {Object} params
 * @param {Object} params.io - Instancia de Socket.IO
 * @param {Object} params.socket - Socket que pidió la tirada
 * @param {string} params.roomId - Sala de la partida
 * @param {Object} params.payload - Datos de `trivial-dice-rolled`
 * @param {boolean} params.isDiceAnimated - true si tira un jugador, que ve girar su dado; false si tira el presentador
 * @returns {void}
 */
function broadcastRoll({ io, socket, roomId, payload, isDiceAnimated }) {
    if (!isDiceAnimated) {
        io.to(roomId).emit(DICE_ROLLED_EVENT, payload);
        return;
    }

    socket.emit(DICE_ROLLED_EVENT, payload);
    setTimeout(() => {
        revealRollToOthers({ io, rollerSocketId: socket.id, roomId, payload }).catch(err =>
            logger.error('trivial: could not reveal the roll to the room', { roomId, error: err.message })
        );
    }, DICE_REVEAL_DELAY_MS).unref();
}

module.exports = { broadcastRoll, DICE_REVEAL_DELAY_MS };
