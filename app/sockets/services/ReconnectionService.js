/**
 * @fileoverview Reconnection Service - Lógica compartida para reconexiones
 */

const logger = require('../../config/logger');
const TrivialReconnectService = require('./TrivialReconnectService');
const { buildPlayerSnapshot } = require('./ReconnectPlayerSnapshot');
const { buildPresenterSnapshot } = require('./ReconnectPresenterSnapshot');
const { restorePlayerStreaksFromRedis } = require('./ReconnectStreaks');

/**
 * Verifica si un nickname está duplicado en lobby o juego
 */
function checkNicknameDuplicate(nickname, roomId, lobbyPlayers, game) {
    const normalizedNickname = nickname.toLowerCase();

    // Verificar en lobby
    const lobby = lobbyPlayers.get(roomId);
    if (lobby) {
        const isDuplicateInLobby = lobby.some(p => p.toLowerCase() === normalizedNickname && p !== nickname);
        if (isDuplicateInLobby) {
            return { duplicate: true, location: 'lobby' };
        }
    }

    // Verificar en juego
    if (game && game.players) {
        const isDuplicateInGame = game.players.some(p => p.toLowerCase() === normalizedNickname && p !== nickname);
        if (isDuplicateInGame) {
            return { duplicate: true, location: 'game' };
        }
    }

    return { duplicate: false };
}

/**
 * Desconecta socket anterior si existe (maneja colisiones)
 */
function disconnectOldSocket(player, socket, io, socketToPlayer) {
    if (player.socketId && player.socketId !== socket.id) {
        const oldSocketId = player.socketId;
        io.to(oldSocketId).emit('force-disconnect', { reason: 'replaced' });
        const oldSocket = io.sockets.sockets.get(oldSocketId);
        if (oldSocket) {
            oldSocket.disconnect(true);
        }
        socketToPlayer.delete(oldSocketId);
    }
}

/**
 * Actualiza estado del jugador al reconectar
 */
function updatePlayerState(player, socket, playerId, game, socketToPlayer) {
    player.socketId = socket.id;
    player.status = game ? 'connected' : 'lobby_waiting';
    player.lastSeen = Date.now();
    player.disconnectedAt = null;
    player.expiresAt = null;

    // CRITICAL: Normalize answeredQuestions to Set (may be Array or plain object after Redis sync)
    if (!(player.answeredQuestions instanceof Set)) {
        if (Array.isArray(player.answeredQuestions)) {
            player.answeredQuestions = new Set(player.answeredQuestions);
        } else if (player.answeredQuestions && typeof player.answeredQuestions === 'object') {
            player.answeredQuestions = new Set(Object.values(player.answeredQuestions));
        } else {
            player.answeredQuestions = new Set();
        }
    }

    socketToPlayer.set(socket.id, playerId);
}

/**
 * Configura rooms y socket.data para un jugador
 */
async function setupPlayerSocket(socket, roomId, nickname, playerId, isPresenter) {
    await socket.join(roomId);

    if (isPresenter) {
        await socket.join(roomId + ':presenter');
        socket.data.role = 'presenter';
    } else {
        await socket.join(roomId + ':players');
        socket.data.role = 'player';
    }

    socket.data.pin = roomId;
    socket.data.nickname = nickname;
    socket.data.playerId = playerId;
    socket.data.answeredQuestions = [];
    socket.data.answers = {};
}

/**
 * Re-añade jugador a lobby/game si es necesario
 */
function reAddToLobbyOrGame(nickname, roomId, game, lobbyPlayers) {
    if (game && game.players && !game.players.includes(nickname)) {
        game.players.push(nickname);
    }

    const lobby = lobbyPlayers.get(roomId);
    if (!game && lobby && !lobby.includes(nickname)) {
        lobby.push(nickname);
    }
}

// Buscar jugador por nickname en el mapa de players
function findPlayerEntry(players, nickname, roomId) {
    for (const [id, p] of players.entries()) {
        if (p.nickname === nickname && p.roomId === roomId) {
            return [id, p];
        }
    }
    return [null, null];
}

function publishReconnectedPlayer(playerId, player) {
    // Sync updated player data to all workers so the new socketId is visible
    // cross-worker (prevents stale socketId collisions on future reconnects).
    try {
        const { RedisSyncBus } = require('../sync/RedisSyncBus');
        const syncBus = RedisSyncBus.getInstance();
        const serializablePlayer = {
            ...player,
            answeredQuestions:
                player.answeredQuestions instanceof Set
                    ? Array.from(player.answeredQuestions)
                    : Array.isArray(player.answeredQuestions)
                      ? player.answeredQuestions
                      : []
        };
        syncBus.publishPlayerData(playerId, serializablePlayer).catch(err => {
            logger.warn('[RECONNECT] Failed to publish player-data-sync', { playerId, error: err.message });
        });
    } catch (syncErr) {
        logger.warn('[RECONNECT] Failed to sync player data after reconnect', { playerId, error: syncErr.message });
    }
}

/**
 * Orquesta la reconexión completa de un jugador.
 * Busca al jugador, desconecta el socket anterior, actualiza estado,
 * configura el nuevo socket y lo re-añade a la sala/lobby.
 * @param {Object} params
 * @returns {Promise<{success: boolean, player?: Object, reason?: string, message?: string}>}
 */
async function reconnectPlayer({ socket, nickname, roomId, game, players, socketToPlayer, lobbyPlayers, io }) {
    const [playerId, player] = findPlayerEntry(players, nickname, roomId);

    if (!player) {
        return {
            success: false,
            reason: 'player-not-found',
            message: 'Jugador no encontrado en la partida'
        };
    }

    try {
        // 1. Desconectar socket anterior si existe
        if (io) {
            disconnectOldSocket(player, socket, io, socketToPlayer);
        }

        // 2. Actualizar estado del jugador
        updatePlayerState(player, socket, playerId, game, socketToPlayer);

        publishReconnectedPlayer(playerId, player);

        // 3. Configurar rooms y socket.data
        await setupPlayerSocket(socket, roomId, nickname, playerId, false);

        // 4. Re-añadir a lobby/game si es necesario
        if (lobbyPlayers) {
            reAddToLobbyOrGame(nickname, roomId, game, lobbyPlayers);
        }

        logger.info('Player reconnected successfully via ReconnectionService', {
            nickname,
            playerId,
            roomId,
            hasGame: !!game
        });

        return { success: true, player };
    } catch (error) {
        logger.error('Error in ReconnectionService.reconnectPlayer', {
            error: error.message,
            nickname,
            roomId
        });
        return {
            success: false,
            reason: 'reconnect-error',
            message: 'Error al reconectar jugador'
        };
    }
}

/**
 * Emite el snapshot de reconexión completo (jugador + sala) para un jugador
 * que ya fue restaurado (vía reconnectPlayer). Compartido entre el flujo de
 * `reconnect-player` y el flujo de rescate desde `join-lobby` (jugador
 * desconectado que reclama su nickname mientras la partida sigue en curso),
 * para que ambas rutas devuelvan exactamente el mismo estado al jugador y
 * la misma notificación al presentador.
 */
async function emitReconnectionSuccess({ socket, io, nickname, playerId, player, roomId, game, teamConfigs }) {
    if (game) {
        await restorePlayerStreaksFromRedis(game, nickname, roomId);
    }

    const trivialBoardInfo = await TrivialReconnectService.getTrivialBoardInfo(roomId);
    const snapshot = await buildPlayerSnapshot(player, roomId, game, teamConfigs, trivialBoardInfo);

    socket.emit('reconnected-success', snapshot);

    if (trivialBoardInfo?.isBoardPhase) {
        TrivialReconnectService.emitBoardEventToSocket(socket, trivialBoardInfo);
    }

    io.to(roomId).emit('player-rejoined', {
        nickname,
        playerId,
        score: player.score || 0,
        streak: game?.playerStreaks?.[nickname] || 0,
        streakInfo: game?.playerStreakInfos?.[nickname] || null,
        teamIndex: player.teamIndex,
        teamName: player.teamName
    });
}

module.exports = {
    checkNicknameDuplicate,
    disconnectOldSocket,
    updatePlayerState,
    setupPlayerSocket,
    reAddToLobbyOrGame,
    reconnectPlayer,
    restorePlayerStreaksFromRedis,
    buildPlayerSnapshot,
    buildPresenterSnapshot,
    emitReconnectionSuccess
};
