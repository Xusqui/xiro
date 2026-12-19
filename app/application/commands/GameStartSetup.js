const EventBus = require('../../domain/events/EventBus');
const { GameStartedEvent } = require('../../domain/events/GameEvents');
const { assignRandomPointsForCurrentQuestion } = require('../../sockets/utils/QuestionTransitionManager');
const { initializeExpectedPlayers } = require('../../sockets/utils/AtomicAnswerCounter');
const { getOrCreateAdapter } = require('../../domain/state/GameStateAdapter');
const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');

function buildGameState({ isStandalone, pin, roomId, customGame, preparedQuestions, playersInLobby, streakConfig, randomPointsConfig }) {
    const now = Date.now();

    const gameState = {
        pin,
        roomId,
        gameType: customGame.type || null,
        // «Juegos en curso» del admin: partida con sala o en modo solitario
        playMode: isStandalone === true ? 'standalone' : 'lobby',
        questions: preparedQuestions,
        currentIndex: 0,
        // Navegación de los juegos personalizados (SlideNavigationPolicy)
        maxShownIndex: 0,
        reviewMode: false,
        scores: {},
        players: playersInLobby,
        answerStats: {},
        canAnswer: true,
        startTime: now,
        gameStartTime: now,
        questionStartTime: now,
        playerAnswers: {},
        teamRevealed: {},
        answeredCurrent: new Set(),
        ...streakConfig,
        ...randomPointsConfig,
        currentRandomPoints: null
    };

    // La primera pregunta no pasa por AdvanceQuestionUseCase: se sortea aquí
    assignRandomPointsForCurrentQuestion(gameState, roomId);

    playersInLobby.forEach(nickname => {
        if (nickname !== 'HOST') {
            gameState.scores[nickname] = 0;
        }
    });

    return gameState;
}

function persistStartTimestamps(roomId, questionStartTime) {
    Promise.resolve(getRedisClient())
        .then(rc =>
            Promise.all([
                rc.set(`game:started:${roomId}`, String(Date.now()), { EX: 86400 }),
                rc.set(`game:questionstart:${roomId}`, String(questionStartTime), { EX: 7200 })
            ])
        )
        .catch(() => {});
}

async function initializeExpectedCounters(roomId, io, playersInLobby) {
    try {
        await initializeExpectedPlayers({ roomId, io, nicknames: playersInLobby, slot: 0 });
    } catch (counterErr) {
        logger.warn('Failed to initialize expected answer counters', {
            roomId,
            error: counterErr.message
        });
    }
}

function startStateMachine(roomId, preparedQuestions) {
    try {
        const adapter = getOrCreateAdapter(roomId, preparedQuestions, false);
        adapter.startGame();
        const validation = adapter.validateSync();
        if (!validation.valid) {
            logger.warn('State validation after START:', { errors: validation.errors });
        }
    } catch (err) {
        logger.error('State machine error (non-blocking):', { error: err.message });
    }
}

function emitGameStarted(roomId, pin, preparedQuestions, playersInLobby, isTeamMode) {
    EventBus.emit(
        'game.started',
        new GameStartedEvent({
            gameId: roomId,
            pin,
            mode: isTeamMode ? 'teams' : 'individual',
            questionCount: preparedQuestions.length,
            playerCount: playersInLobby.length
        })
    );
}


module.exports = { buildGameState, persistStartTimestamps, initializeExpectedCounters, startStateMachine, emitGameStarted };
