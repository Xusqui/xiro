/**
 * @fileoverview Abandon Game Handler
 * Permite al presentador abandonar una sesion y expulsar a todos los jugadores.
 */

const { validateSocket, schemas } = require('../../validation');
const { closeSession } = require('../services/SessionCloser');
const { pushSessionLog } = require('../../services/game-logs.service');
const logger = require('../../config/logger');

function resolveRoomId(roomIdOrPin, activeGames, lobbyPlayers) {
    const raw = String(roomIdOrPin || '').trim();

    if (!raw) {
        return null;
    }

    if (activeGames.has(raw) || lobbyPlayers.has(raw)) {
        return raw;
    }

    const normalized = raw.toUpperCase();

    // Aceptar sessionId completo (p.ej. PIN-UUID) aunque ya no exista en Maps.
    // Esto permite cerrar la sesión tras el podio final, cuando activeGames ya
    // se limpió, pero los sockets todavía siguen en la room.
    if (raw.includes('-') && raw.length >= 8) {
        return normalized;
    }

    const sessionIdPattern = /^[A-Z0-9]{4,10}-\d{4}$/;
    if (sessionIdPattern.test(normalized)) {
        return raw;
    }

    if (!raw.includes('-')) {
        const prefix = `${normalized}-`;
        for (const roomId of lobbyPlayers.keys()) {
            if (String(roomId).toUpperCase().startsWith(prefix)) return roomId;
        }
        for (const roomId of activeGames.keys()) {
            if (String(roomId).toUpperCase().startsWith(prefix)) return roomId;
        }
    }

    return null;
}

/**
 * Crea el handler del evento 'abandon-game'. Cierra la sesión sin terminar la partida y lo propaga al resto de workers.
 * @param {Object} dependencies - Maps de globalState, io y servicios (ver socket.handlers.js)
 * @returns {function(socket, data): Promise<void>} Handler
 */
function createAbandonGameHandler(dependencies) {
    const { activeGames, lobbyPlayers } = dependencies;

    return async function handleAbandonGame(socket, data) {
        const validation = validateSocket(schemas.abandonGame, data);
        if (!validation.valid) {
            socket.emit('error', { message: validation.error });
            return;
        }

        const { roomIdOrPin, reason } = validation.value;
        const roomId = resolveRoomId(roomIdOrPin, activeGames, lobbyPlayers);

        if (!roomId) {
            socket.emit('error', { message: 'Sesion no encontrada para abandonar', code: 'ABANDON_SESSION_NOT_FOUND' });
            return;
        }

        logger.warn('Presenter abandoned game', {
            roomId,
            reason,
            socketId: socket.id
        });

        await pushSessionLog(roomId, {
            level: 'warn',
            event: 'game-abandoned',
            actor: 'presenter',
            message: 'Presenter abandoned session',
            data: { reason }
        });

        await closeSession({ roomId, reason, dependencies });
    };
}

module.exports = createAbandonGameHandler;
