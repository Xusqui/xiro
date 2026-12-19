const { buildReconnectRandomPointsState } = require('../utils/RandomPointsRevealManager');
const { buildReconnectIntroState } = require('../utils/GameIntroManager');
const { canGoBack } = require('../../domain/services/SlideNavigationPolicy');
const { answerAvailability } = require('../../domain/services/AnswerAvailabilityPolicy');
const { decisionStepState } = require('../utils/DecisionStepInfo');

// Lazy-loaded to avoid circular dependencies (GameStateAdapter ↔ services)
let _getAdapter = null;
function getAdapterLazy(roomId) {
    if (!_getAdapter) {
        _getAdapter = require('../../domain/state/GameStateAdapter').getAdapter;
    }
    return _getAdapter(roomId);
}

/**
 * Construye snapshot para reconexión de presentador
 */
function normalizePresenterSnapshotInput(input, legacyArgs) {
    if (input && typeof input === 'object' && input.player) {
        return input;
    }

    return {
        player: input,
        roomId: legacyArgs[0],
        game: legacyArgs[1],
        teamConfigs: legacyArgs[2],
        lobbyPlayers: legacyArgs[3],
        players: legacyArgs[4]
    };
}

function buildPresenterBaseSnapshot(player, roomId) {
    return {
        playerId: player.id,
        nickname: player.nickname,
        roomId,
        pin: roomId.includes('-') ? roomId.split('-')[0] : roomId,
        sessionId: roomId
    };
}

function collectAllPlayersInRoom(players, roomId) {
    if (!players) {
        return null;
    }

    const allPlayersInRoom = [];
    for (const [id, player] of players.entries()) {
        if (player.roomId !== roomId || player.nickname === 'HOST') {
            continue;
        }

        allPlayersInRoom.push({
            playerId: id,
            nickname: player.nickname,
            score: player.score || 0,
            status: player.status || 'connected',
            lastSeen: player.lastSeen,
            expiresAt: player.expiresAt
        });
    }

    return allPlayersInRoom;
}

function resolvePresenterCurrentQuestion(game, roomId) {
    const adapter = getAdapterLazy(roomId);
    let currentQuestionIndex = game.currentIndex;

    if (adapter && typeof adapter.syncWithLegacy === 'function') {
        adapter.syncWithLegacy(game);
        const adapterIndex = adapter.getCurrentQuestionIndex();
        if (adapterIndex === game.currentIndex) {
            currentQuestionIndex = adapterIndex;
        }
    }

    return { currentQuestionIndex };
}

function buildPresenterGameState(game, roomId) {
    const { currentQuestionIndex } = resolvePresenterCurrentQuestion(game, roomId);
    const gameState = {
        currentQuestionIndex,
        totalQuestions: game.questions.length,
        isGameActive: game.questions && game.questions.length > 0,
        canAnswer: answerAvailability(game).canAcceptAnswers,
        // Juegos personalizados: revisión (sin cuenta atrás) y botón «Anterior»
        reviewMode: Boolean(game.reviewMode),
        canGoBack: canGoBack(game),
        players: game.players || [],
        scores: game.scores || {},
        ...buildReconnectIntroState(game),
        ...buildReconnectRandomPointsState(game),
        // Para recolocar la cuenta atrás y la música del presentador al reconectar
        questionStartedAt: game.questionStartTime || null,
        serverNow: Date.now(),
        // Juegos con decisiones: paso, decisión y elección pendiente
        ...decisionStepState(game, currentQuestionIndex)
    };

    if (game.questions && game.questions[currentQuestionIndex]) {
        gameState.currentQuestion = game.questions[currentQuestionIndex];
    }

    return gameState;
}

function appendPresenterTeamAndLobby(snapshot, roomId, teamConfigs, lobbyPlayers) {
    const teamConfig = teamConfigs.get(roomId);
    if (teamConfig && teamConfig.isTeamMode) {
        snapshot.teamMode = teamConfig;
    }

    const lobbyList = lobbyPlayers.get(roomId);
    if (lobbyList) {
        snapshot.lobbyPlayers = lobbyList;
    }
}

/**
 * Construye la instantánea que recibe el presentador al reconectar: sus datos, todos los jugadores de la sala
 * (conectados o no), el estado de la partida, los equipos y el lobby.
 * @param {Object} input - { player, roomId, game, teamConfigs, lobbyPlayers, players }; también admite la firma antigua
 *   (player, roomId, game, teamConfigs, lobbyPlayers, players)
 * @param {...*} legacyArgs - Resto de argumentos de la firma antigua
 * @returns {Object} Instantánea serializable
 */
function buildPresenterSnapshot(input, ...legacyArgs) {
    const { player, roomId, game, teamConfigs, lobbyPlayers, players } = normalizePresenterSnapshotInput(
        input,
        legacyArgs
    );

    const snapshot = {
        ...buildPresenterBaseSnapshot(player, roomId)
    };

    // Incluir información de TODOS los jugadores (conectados y desconectados)
    const allPlayersInRoom = collectAllPlayersInRoom(players, roomId);
    if (allPlayersInRoom) {
        snapshot.allPlayers = allPlayersInRoom;
    }

    if (game) {
        snapshot.gameState = buildPresenterGameState(game, roomId);
    }

    appendPresenterTeamAndLobby(snapshot, roomId, teamConfigs, lobbyPlayers);

    return snapshot;
}

module.exports = { getAdapterLazy, buildPresenterSnapshot };
