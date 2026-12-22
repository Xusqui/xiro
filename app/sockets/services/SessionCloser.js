/**
 * @fileoverview Cierre de una sesión sin terminar la partida: guarda lo jugado, avisa y desconecta a todos,
 * limpia la memoria de este worker y Redis, y lo propaga al resto. Lo usan «Cerrar sin podio»
 * (AbandonGameHandler) y el cierre por inactividad (InactivityMonitor).
 */

'use strict';

const { removeAdapter } = require('../../domain/state/GameStateAdapter');
const { saveAbortedSession } = require('../utils/AbortedSessionSave');
const SessionStore = require('../../services/SessionStore');
const { bestEffort } = require('../../services/best-effort');

// Margen para que 'game-abandoned' llegue antes del corte
const DISCONNECT_DELAY_MS = 200;
const TOMBSTONE_TTL_SECONDS = 60;

const CLOSE_NOTICES = {
    concluded: { message: 'Juego concluido, puede cerrar el navegador.', code: 'GAME_ENDED' },
    inactivity: { message: 'La partida se ha cerrado por inactividad.', code: 'SESSION_INACTIVE' }
};
const DEFAULT_NOTICE = { message: 'El presentador ha abandonado la sesión.' };

function buildClosePayload(roomId, reason) {
    const notice = Object.hasOwn(CLOSE_NOTICES, reason) ? CLOSE_NOTICES[reason] : DEFAULT_NOTICE;
    return { roomId, reason, ...notice };
}

async function disconnectRoomSockets(io, roomId, payload) {
    const socketsById = new Map();
    for (const room of [roomId, `${roomId}:players`, `${roomId}:presenter`]) {
        const roomSockets = await io.in(room).fetchSockets();
        roomSockets.forEach(socket => socketsById.set(socket.id, socket));
    }

    const sockets = Array.from(socketsById.values());
    sockets.forEach(socket => socket.emit('game-abandoned', payload));
    setTimeout(() => sockets.forEach(socket => socket.disconnect(true)), DISCONNECT_DELAY_MS);
    return sockets;
}

/** Guarda lo jugado si la partida se corta a mitad; 'concluded' llega cuando ya se guardó al terminar. */
async function saveIfAborted(roomId, reason, { activeGames, teamConfigs }) {
    if (reason === 'concluded') return;
    await saveAbortedSession({ roomId, game: activeGames.get(roomId), teamConfig: teamConfigs?.get(roomId) });
}

// Lápida + borrado, como EndGameUseCase: GetActiveSessionsQuery la filtra aunque falle el borrado
async function markSessionEnded(roomId) {
    await bestEffort('flush y cierre del guardado de sesión', { roomId }, async () => {
        const SessionSaveDebouncer = require('../../services/SessionSaveDebouncer');
        await SessionSaveDebouncer.flush(roomId);
        SessionSaveDebouncer.markClosed(roomId);
    });
    await bestEffort('lápida de sesión en Redis', { roomId }, () =>
        SessionStore.save(roomId, { ended: true, savedAt: Date.now() }, TOMBSTONE_TTL_SECONDS)
    );
    await bestEffort('invalidación de sesión en Redis', { roomId }, () => SessionStore.invalidate(roomId));
}

function cleanupRoomState(roomId, dependencies, sockets) {
    const { activeGames, lobbyPlayers, teamConfigs, players, socketToPlayer, clearGameTimer, timerPausedState } =
        dependencies;

    activeGames.delete(roomId);
    removeAdapter(roomId);
    lobbyPlayers.delete(roomId);
    teamConfigs.delete(roomId);
    clearGameTimer(roomId);
    timerPausedState?.delete(roomId);
    sockets.forEach(socket => socketToPlayer.delete(socket.id));

    for (const [playerId, player] of players.entries()) {
        if (player.roomId === roomId) players.delete(playerId);
    }
}

/**
 * Cierra la sesión en todo el clúster.
 * @param {Object} params
 * @param {string} params.roomId - ID de sesión (PIN-XXXX)
 * @param {'abandoned'|'concluded'|'inactivity'} params.reason - Motivo; viaja a los clientes
 * @param {Object} params.dependencies - Maps de globalState, io y syncBus (ver socket.handlers.js)
 * @returns {Promise<void>}
 */
async function closeSession({ roomId, reason, dependencies }) {
    const { io, syncBus } = dependencies;
    const sockets = await disconnectRoomSockets(io, roomId, buildClosePayload(roomId, reason));
    await saveIfAborted(roomId, reason, dependencies);
    await markSessionEnded(roomId);
    cleanupRoomState(roomId, dependencies, sockets);
    if (syncBus?.publishSessionAbandoned) await syncBus.publishSessionAbandoned(roomId, reason);
}

module.exports = { closeSession };
