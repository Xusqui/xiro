/**
 * @fileoverview Trivial individual: incorpora a quien entra con la partida empezada, al final del orden de turnos.
 * Desde la siguiente pregunta se le espera para revelar; la que esté en pantalla no la recibe y no se le espera.
 */

'use strict';

const trivialState = require('../../services/TrivialGameState');
const { rememberLateJoiner } = require('../../services/TrivialLateJoiners');
const logger = require('../../../config/logger');

function canJoinLate(state, nickname) {
    return Boolean(state) && !state.teamMode && state.phase !== 'game_over' && !Object.hasOwn(state.players, nickname);
}

/**
 * Incorpora al jugador y avisa al presentador y a la TV (`trivial-player-added`: nickname, player y turnOrder). No hace
 * nada si la sala no tiene un Trivial individual en marcha o si el jugador ya estaba. Nunca lanza: entrar en la sala no
 * puede fallar por esto.
 * @param {Object} params
 * @param {Object} params.io - Instancia de Socket.IO
 * @param {string} params.roomId - ID de sesión
 * @param {string} params.nickname - Apodo
 * @returns {Promise<void>}
 */
async function addLateTrivialPlayer({ io, roomId, nickname }) {
    try {
        if (!canJoinLate(await trivialState.getTrivialState(roomId), nickname)) return;

        await rememberLateJoiner(roomId, nickname);
        const state = await trivialState.getTrivialState(roomId);
        const player = state?.players[nickname];
        if (!player) return;

        io.to(`${roomId}:presenter`).emit('trivial-player-added', { nickname, player, turnOrder: state.turnOrder });
        logger.info('Trivial: jugador incorporado con la partida empezada', {
            roomId,
            nickname,
            playerCount: state.turnOrder.length
        });
    } catch (error) {
        logger.error('Trivial: no se pudo incorporar a quien entra tarde', { roomId, error: error.message });
    }
}

module.exports = { addLateTrivialPlayer };
