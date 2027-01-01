/**
 * @fileoverview Handler para disconnect event
 */

const runtimeConfig = require('../../config/runtime-config');
const EventBus = require('../../domain/events/EventBus');
const { PlayerDisconnectedEvent } = require('../../domain/events/GameEvents');
const { applyTeamMembership, emitLocalTeamUpdate } = require('../utils/TeamMembershipSync');
const { scheduleAbsenceRecheck } = require('../utils/AbsenceRecheck');

function serializeAnsweredQuestions(answeredQuestions) {
    if (answeredQuestions instanceof Set) {
        return Array.from(answeredQuestions);
    }
    if (Array.isArray(answeredQuestions)) {
        return answeredQuestions;
    }
    return [];
}

// El presentador tiene su propia ventana (más larga): si su equipo entra en reposo,
// la sesión entera se cierra al expirar, no solo un jugador.
function getReconnectionWindow(isPresenter) {
    return runtimeConfig.get(isPresenter ? 'PRESENTER_RECONNECTION_TIMEOUT' : 'RECONNECTION_TIMEOUT');
}

function markPlayerAsDisconnected(player, isPresenter) {
    player.status = isPresenter ? 'presenter_disconnected' : 'disconnected';
    player.lastSeen = Date.now();
    player.expiresAt = Date.now() + getReconnectionWindow(isPresenter);
}

/**
 * Si una reconexión ya asignó otro socket al jugador, la desconexión del antiguo se ignora.
 * @param {Object} context - { socket, player, playerId, socketToPlayer, metrics, logger }
 * @returns {boolean} true si el socket estaba sustituido y ya se ha liberado
 */
function releaseReplacedSocket(context) {
    const { socket, player, playerId, socketToPlayer, metrics, logger } = context;
    if (!player.socketId || player.socketId === socket.id) {
        return false;
    }
    socketToPlayer.delete(socket.id);
    logger.debug('Desconexión de un socket sustituido por una reconexión', { socketId: socket.id, playerId });
    metrics.decrementPlayers();
    return true;
}

async function publishPlayerDisconnected(playerId, player, disconnectedSocketId) {
    const { RedisSyncBus } = require('../sync/RedisSyncBus');
    const syncBus = RedisSyncBus.getInstance();

    await syncBus.publishPlayerDisconnected(playerId, {
        id: playerId,
        nickname: player.nickname,
        roomId: player.roomId,
        role: player.role,
        status: player.status,
        lastSeen: player.lastSeen,
        expiresAt: player.expiresAt,
        socketId: null,
        disconnectedSocketId: disconnectedSocketId || null,
        score: player.score,
        answeredQuestions: serializeAnsweredQuestions(player.answeredQuestions),
        teamIndex: player.teamIndex,
        teamName: player.teamName
    });
}

function findPresenterInRoom({ roomPresenterMap, players, roomId }) {
    let presenterPlayerId = roomPresenterMap?.get(roomId) || null;
    let presenterPlayer = presenterPlayerId ? players.get(presenterPlayerId) : null;

    if (presenterPlayer) {
        return { presenterPlayerId, presenterPlayer };
    }

    for (const [pid, player] of players.entries()) {
        const isPresenter = player.role === 'presenter' || player.nickname === 'HOST';
        const isActivePresenterStatus = player.status === 'presenter_lobby' || player.status === 'presenter_connected';
        if (player.roomId === roomId && isPresenter && isActivePresenterStatus) {
            presenterPlayerId = pid;
            presenterPlayer = player;
            break;
        }
    }

    return { presenterPlayerId, presenterPlayer };
}

function emitPresenterDisconnected(io, roomId) {
    io.to(roomId + ':players').emit('presenter-disconnected', {
        message: 'El presentador se ha desconectado temporalmente',
        code: 'PRESENTER_DISCONNECTED_TEMP'
    });
}

async function removeDisconnectedPlayerFromTeamsIfLobby(context) {
    const { roomId, nickname, activeGames, teamConfigs, io, logger } = context;

    if (!roomId || !nickname || !teamConfigs || activeGames?.has(roomId)) {
        return;
    }

    const teamConfig = teamConfigs.get(roomId);
    if (!teamConfig) {
        return;
    }

    const changed = applyTeamMembership(teamConfig, { nickname, teamIndex: null });
    if (!changed) {
        return;
    }

    try {
        const { RedisSyncBus } = require('../sync/RedisSyncBus');
        const syncBus = RedisSyncBus.getInstance();
        await syncBus.publishTeamMembership(roomId, nickname, null);
        emitLocalTeamUpdate(io, roomId, teamConfig);

        logger.debug('Disconnected player removed from team config (lobby)', {
            roomId,
            nickname
        });
    } catch (error) {
        logger.warn('Failed to sync team cleanup on disconnect', {
            roomId,
            nickname,
            error: error.message
        });
    }
}

async function handleFallbackPresenterDisconnect(context) {
    const { socket, fallbackRoomId, players, roomPresenterMap, io, logger } = context;
    const { presenterPlayerId, presenterPlayer } = findPresenterInRoom({
        roomPresenterMap,
        players,
        roomId: fallbackRoomId
    });

    if (!presenterPlayer || !presenterPlayerId) {
        logger.debug('Presenter fallback disconnect: no active presenter found for room', {
            socketId: socket.id,
            fallbackRoomId
        });
        return;
    }

    markPlayerAsDisconnected(presenterPlayer, true);
    emitPresenterDisconnected(io, fallbackRoomId);
    await publishPlayerDisconnected(presenterPlayerId, presenterPlayer, socket.id);

    logger.warn('[DIAG] Presenter disconnect via fallback path — state fixed', {
        socketId: socket.id,
        fallbackRoomId,
        presenterPlayerId,
        expiresAt: new Date(presenterPlayer.expiresAt).toISOString()
    });
}

async function handleFallbackPlayerDisconnect(context) {
    const { fallbackNickname, fallbackRoomId, lobbyPlayers, activeGames, teamConfigs, players, io, logger } = context;
    const { removePlayerFromLobby } = require('../utils/LobbyManager');
    const { getPlayersInRoom } = require('../utils/GameUtils');
    const { removePlayerFromActiveGame } = require('../utils/GamePlayerRemover');

    logger.debug('Socket disconnected without playerId - fallback cleanup', {
        nickname: fallbackNickname,
        roomId: fallbackRoomId
    });

    await removePlayerFromLobby(lobbyPlayers, fallbackRoomId, fallbackNickname);
    await removeDisconnectedPlayerFromTeamsIfLobby({
        roomId: fallbackRoomId,
        nickname: fallbackNickname,
        activeGames,
        teamConfigs,
        io,
        logger
    });

    const playersInRoom = await getPlayersInRoom(fallbackRoomId, io);

    io.to(fallbackRoomId).emit('player-left', {
        nickname: fallbackNickname,
        players: playersInRoom
    });

    await removePlayerFromActiveGame({
        roomId: fallbackRoomId,
        nickname: fallbackNickname,
        activeGames,
        players,
        io
    });
}

async function handleDisconnectWithoutPlayerId(context) {
    const { socket, lobbyPlayers, activeGames, teamConfigs, players, roomPresenterMap, metrics, io, logger } = context;

    const fallbackNickname = socket.data?.nickname;
    const fallbackRoomId = socket.data?.roomId;
    const isPresenterFallback = fallbackNickname === 'HOST';

    if (!fallbackNickname || !fallbackRoomId) {
        logger.debug('Socket disconnected without playerId', { socketId: socket.id });
        metrics.decrementPlayers();
        return;
    }

    if (isPresenterFallback) {
        await handleFallbackPresenterDisconnect({
            socket,
            fallbackRoomId,
            players,
            roomPresenterMap,
            io,
            logger
        });
        metrics.decrementPlayers();
        return;
    }

    await handleFallbackPlayerDisconnect({
        fallbackNickname,
        fallbackRoomId,
        lobbyPlayers,
        activeGames,
        teamConfigs,
        players,
        io,
        logger
    });

    metrics.decrementPlayers();
}

async function removePlayerAndNotifyRoom({ lobbyPlayers, activeGames, teamConfigs, io, logger }, roomId, nickname) {
    const { removePlayerFromLobby } = require('../utils/LobbyManager');
    const { getPlayersInRoom } = require('../utils/GameUtils');

    await removePlayerFromLobby(lobbyPlayers, roomId, nickname);
    await removeDisconnectedPlayerFromTeamsIfLobby({
        roomId,
        nickname,
        activeGames,
        teamConfigs,
        io,
        logger
    });

    if (roomId) {
        const playersInRoom = await getPlayersInRoom(roomId, io);
        io.to(roomId).emit('player-left', {
            nickname,
            players: playersInRoom
        });
    }
}

/** Marca la desconexión y, si es un jugador, programa dejar de esperarle en la pregunta en curso. */
function registerAbsence({ player, players, activeGames, io }, isPresenter) {
    markPlayerAsDisconnected(player, isPresenter);
    if (isPresenter) return;
    scheduleAbsenceRecheck({ roomId: player.roomId, nickname: player.nickname, activeGames, players, io });
}

async function handleKnownPlayerDisconnect(context) {
    const { socket, playerId, player, metrics, io, logger } = context;
    const { nickname, roomId } = player;
    const isPresenter = player.role === 'presenter' || nickname === 'HOST';

    if (!isPresenter) {
        await removePlayerAndNotifyRoom(context, roomId, nickname);
    } else if (roomId) {
        emitPresenterDisconnected(io, roomId);
        logger.info('[DIAG] Presenter disconnected — keeping lobby/game intact', {
            nickname,
            roomId,
            playerId,
            reason: context.reason,
            oldSocketId: socket.id,
            previousStatus: player.status,
            willExpireAt: new Date(Date.now() + getReconnectionWindow(true)).toISOString()
        });
    }

    // La reconexión pudo completarse mientras se avisaba a la sala
    if (releaseReplacedSocket(context)) {
        return;
    }

    registerAbsence(context, isPresenter);

    logger.debug('Jugador marcado como desconectado:', {
        playerId,
        nickname,
        roomId,
        role: isPresenter ? 'presenter' : 'player',
        status: player.status,
        expiresAt: new Date(player.expiresAt).toISOString(),
        reconnectionWindowMinutes: getReconnectionWindow(isPresenter) / 60000
    });

    await publishPlayerDisconnected(playerId, player, socket.id);

    EventBus.emit(
        'player.disconnected',
        new PlayerDisconnectedEvent({
            gameId: roomId,
            playerId,
            nickname,
            reason: 'connection_lost'
        })
    );

    logger.info('Player disconnected', {
        playerId,
        nickname,
        roomId,
        expiresAt: new Date(player.expiresAt).toISOString()
    });

    context.socketToPlayer.delete(socket.id);
    metrics.decrementPlayers();
}

// [DIAG] Always log every disconnect with reason + socket role so we can correlate
function logSocketDisconnect(logger, socket, reason, playerId) {
    logger.info('[DIAG] socket disconnect', {
        socketId: socket.id,
        reason,
        hasPlayerId: !!playerId,
        playerIdPreview: playerId ? String(playerId).slice(0, 8) + '…' : null,
        socketDataRole: socket.data?.role || null,
        socketDataNickname: socket.data?.nickname || null,
        socketDataRoomId: socket.data?.roomId || null
    });
}

/**
 * Crea el handler del evento 'disconnect'. Marca al jugador o al presentador como desconectado y limpia lo que
 * corresponda.
 * @param {Object} dependencies - Maps de globalState, io y servicios (ver socket.handlers.js)
 * @returns {function(socket, reason): Promise<void>} Handler
 */
module.exports = function createDisconnectHandler(dependencies) {
    const { players, socketToPlayer, lobbyPlayers, activeGames, teamConfigs, roomPresenterMap, metrics, io } =
        dependencies;

    return async function handleDisconnect(socket, reason) {
        const logger = require('../../config/logger');
        const playerId = socketToPlayer.get(socket.id);

        logSocketDisconnect(logger, socket, reason, playerId);

        if (!playerId) {
            await handleDisconnectWithoutPlayerId({
                socket,
                lobbyPlayers,
                activeGames,
                teamConfigs,
                players,
                roomPresenterMap,
                metrics,
                io,
                logger
            });
            return;
        }

        const player = players.get(playerId);
        if (!player) {
            socketToPlayer.delete(socket.id);
            logger.debug('Socket disconnected but player not found', { socketId: socket.id, playerId });
            metrics.decrementPlayers();
            return;
        }

        const context = {
            socket,
            reason,
            playerId,
            player,
            players,
            socketToPlayer,
            lobbyPlayers,
            activeGames,
            teamConfigs,
            metrics,
            io,
            logger
        };
        if (releaseReplacedSocket(context)) {
            return;
        }
        await handleKnownPlayerDisconnect(context);
    };
};
