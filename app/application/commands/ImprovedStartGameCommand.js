/**
 * @fileoverview Comando mejorado para iniciar un juego
 * @module application/commands/ImprovedStartGameCommand
 *
 * Encapsula toda la lógica de inicio de juego:
 * - Validación de PIN
 * - Carga de preguntas
 * - Preparación de estado
 * - Emisión de eventos
 */

const Command = require('./Command');
const EventBus = require('../../domain/events/EventBus');
const { GameStartedEvent } = require('../../domain/events/GameEvents');
const dbService = require('../../services/db.service');
const { getStreakConfig } = require('../../services/db/streak-config.service');
const { getRandomPointsConfig } = require('../../services/db/random-points-config.service');
const { shouldShuffleQuestions } = require('../../services/db/question-order.service');
const { assignRandomPointsForCurrentQuestion } = require('../../sockets/utils/QuestionTransitionManager');
const { prepareQuestions } = require('../../sockets/utils/QuestionPreparation');
const { getPlayersInRoom, transitionPlayersToConnected } = require('../../sockets/utils/GameUtils');
const { initializeExpectedPlayers } = require('../../sockets/utils/AtomicAnswerCounter');
const { claimGameStart, releaseGameStart } = require('../../sockets/utils/GameStartClaim');
const { getOrCreateAdapter } = require('../../domain/state/GameStateAdapter');
const { decisionLaunchProblem } = require('../helpers/DecisionLaunchCheck');
const { startDecisionGame } = require('../../domain/services/DecisionPathEngine');
const sessionStore = require('../../services/SessionStore');
const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');

const DECISION_TEAMS_UNAVAILABLE = Object.freeze({
    message: 'Los juegos con decisiones no se juegan por equipos',
    reason: 'decision-teams-unavailable',
    code: 'DECISION_GAME_TEAMS_UNAVAILABLE'
});

/**
 * Comando CQRS que arranca una partida: carga y prepara las preguntas, guarda la sesión y avisa a los clientes y a los
 * demás workers.
 */
class ImprovedStartGameCommand extends Command {
    /**
     * @param {Object} payload
     * @param {string} payload.roomId - ID de la sala (formato: PIN-XXXX)
     * @param {Object} payload.io - Socket.IO instance
     */
    constructor(payload) {
        super(payload);
    }

    validate() {
        const errors = [];
        const { roomId, io } = this.payload;

        if (!roomId || typeof roomId !== 'string') {
            errors.push('roomId is required');
        }
        if (!io) {
            errors.push('io instance is required');
        }

        return { valid: errors.length === 0, errors };
    }

    async _resolvePlayersInLobby(roomId, io, lobbyPlayers) {
        // En clúster PM2, fetchSockets() (cross-worker vía Redis adapter)
        // puede no devolver todos los sockets remotos por latencia o saturación.
        // Se prioriza lobbyPlayers (pubsub) y se hace merge con sockets vivos.
        const lobbySnapshot = Array.isArray(lobbyPlayers.get(roomId)) ? lobbyPlayers.get(roomId).slice() : [];
        const socketSnapshot = await getPlayersInRoom(roomId, io);

        const playersInLobby = [...new Set([...lobbySnapshot, ...socketSnapshot])].filter(
            n => typeof n === 'string' && n.trim().length > 0 && n !== 'HOST'
        );

        logger.info('Start-game player set resolved', {
            roomId,
            lobbyCount: lobbySnapshot.length,
            socketCount: socketSnapshot.length,
            mergedCount: playersInLobby.length
        });

        return playersInLobby;
    }

    _buildGameState({ pin, roomId, customGame, preparedQuestions, playersInLobby, streakConfig, randomPointsConfig }) {
        const now = Date.now();

        const gameState = {
            pin,
            roomId,
            gameType: customGame.type || null,
            // «Juegos en curso» del admin: partida con sala o en modo solitario
            playMode: this.payload.isStandalone === true ? 'standalone' : 'lobby',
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

    _persistStartTimestamps(roomId, questionStartTime) {
        Promise.resolve(getRedisClient())
            .then(rc =>
                Promise.all([
                    rc.set(`game:started:${roomId}`, String(Date.now()), { EX: 86400 }),
                    rc.set(`game:questionstart:${roomId}`, String(questionStartTime), { EX: 7200 })
                ])
            )
            .catch(() => {});
    }

    async _initializeExpectedCounters(roomId, io, playersInLobby) {
        try {
            await initializeExpectedPlayers({ roomId, io, nicknames: playersInLobby, slot: 0 });
        } catch (counterErr) {
            logger.warn('Failed to initialize expected answer counters', {
                roomId,
                error: counterErr.message
            });
        }
    }

    _startStateMachine(roomId, preparedQuestions) {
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

    _emitGameStarted(roomId, pin, preparedQuestions, playersInLobby) {
        EventBus.emit(
            'game.started',
            new GameStartedEvent({
                gameId: roomId,
                pin,
                mode: 'individual',
                questionCount: preparedQuestions.length,
                playerCount: playersInLobby.length
            })
        );
    }

    _findEmptyTeam(roomId, teamConfigs) {
        const teamConfig = teamConfigs?.get(roomId);
        if (!teamConfig || !teamConfig.isTeamMode || !Array.isArray(teamConfig.teams)) {
            return null;
        }

        return teamConfig.teams.find(team => !Array.isArray(team.players) || team.players.length === 0) || null;
    }

    _emptyTeamFailure(emptyTeam) {
        return {
            success: false,
            error: `El equipo "${emptyTeam.name}" no tiene jugadores`,
            code: 'TEAM_WITHOUT_PLAYERS',
            // Dato aparte para que el presentador traduzca el mensaje
            params: { teamName: emptyTeam.name }
        };
    }

    async _prepareGameState({ pin, roomId, customGame, questions, playersInLobby, decisionTree }) {
        const { type, id } = customGame;
        const [streakConfig, randomPointsConfig, shuffleQuestions] = await Promise.all([
            getStreakConfig(type, id),
            getRandomPointsConfig(type, id),
            shouldShuffleQuestions(type, id)
        ]);
        // Juego con decisiones: el orden lo da el árbol (nunca se baraja) y se empieza solo con el inicio
        const prepared = prepareQuestions(questions, type, decisionTree ? false : shuffleQuestions);
        const decisionStart = decisionTree ? startDecisionGame(decisionTree, prepared) : null;
        const preparedQuestions = decisionStart ? decisionStart.questions : prepared;
        const gameState = this._buildGameState({
            pin,
            roomId,
            customGame,
            preparedQuestions,
            playersInLobby,
            streakConfig,
            randomPointsConfig
        });
        if (decisionStart) {
            gameState.decisionTree = decisionStart.decisionTree;
            gameState.decisionPath = decisionStart.decisionPath;
        }
        return { preparedQuestions, gameState };
    }

    async _activateGame(
        { pin, roomId, io, gameState, preparedQuestions, playersInLobby },
        { activeGames, lobbyPlayers, metrics, syncBus }
    ) {
        activeGames.set(roomId, gameState);

        this._persistStartTimestamps(roomId, gameState.questionStartTime);
        lobbyPlayers.delete(roomId);
        metrics.incrementGames();
        await sessionStore.save(roomId, gameState);

        await this._initializeExpectedCounters(roomId, io, playersInLobby);
        transitionPlayersToConnected(roomId);

        this._startStateMachine(roomId, preparedQuestions);
        this._emitGameStarted(roomId, pin, preparedQuestions, playersInLobby);

        if (syncBus) {
            await syncBus.publishGameStarted(roomId, gameState);
        }
    }

    async execute(deps) {
        const validation = this.validate();
        if (!validation.valid) {
            return { success: false, error: validation.errors.join(', ') };
        }

        const { roomId } = this.payload;
        // Extraer PIN del roomId (formato: "PIN-XXXX")
        const pin = roomId.split('-')[0];
        let claimed = false;

        try {
            const customGame = await dbService.validatePinInDatabase(pin);
            if (!customGame.valid) {
                return { success: false, error: 'PIN no válido', code: 'PIN_INVALID' };
            }

            // Dos «empezar» casi a la vez (doble clic, o presentador y mando): solo arranca uno
            if (deps.activeGames.has(roomId) || !(claimed = await claimGameStart(roomId))) {
                return { success: false, error: 'El juego ya está activo', code: 'GAME_ALREADY_ACTIVE' };
            }

            const result = await this._startClaimed(pin, customGame, deps);
            if (!result.success) await releaseGameStart(roomId);
            return result;
        } catch (error) {
            logger.error('Error en ImprovedStartGameCommand', { error: error.message, stack: error.stack });
            if (claimed) await releaseGameStart(roomId);
            return { success: false, error: error.message || 'Error al iniciar el juego' };
        }
    }

    /**
     * Arranca la partida una vez reservado el arranque.
     * @private
     * @param {string} pin - PIN del juego
     * @param {Object} customGame - Resultado de validatePinInDatabase
     * @param {Object} deps - { activeGames, lobbyPlayers, teamConfigs, metrics, syncBus }
     * @returns {Promise<Object>} { success, ... } o el motivo del fallo
     */
    async _startClaimed(pin, customGame, { activeGames, lobbyPlayers, teamConfigs, metrics, syncBus }) {
        const { roomId, io } = this.payload;
        const playersInLobby = await this._resolvePlayersInLobby(roomId, io, lobbyPlayers);

        if (playersInLobby.length === 0) {
            return { success: false, error: 'No hay jugadores en el lobby', code: 'NO_PLAYERS_IN_LOBBY' };
        }

        const emptyTeam = this._findEmptyTeam(roomId, teamConfigs);
        if (emptyTeam) return this._emptyTeamFailure(emptyTeam);

        const questions = await this._loadQuestions(customGame);
        if (!questions || questions.length === 0) {
            return { success: false, error: 'No hay preguntas disponibles', code: 'NO_QUESTIONS_AVAILABLE' };
        }
        const isTeamMode = teamConfigs?.get(roomId)?.isTeamMode === true;
        const decision = await this._decisionLaunch(customGame, questions, isTeamMode);
        if (decision.blocked) return { success: false, error: decision.blocked.message, ...decision.blocked };

        const { preparedQuestions, gameState } = await this._prepareGameState({
            pin,
            roomId,
            customGame,
            questions,
            playersInLobby,
            decisionTree: decision.tree
        });

        const runtime = { activeGames, lobbyPlayers, metrics, syncBus };
        await this._activateGame({ pin, roomId, io, gameState, preparedQuestions, playersInLobby }, runtime);

        return { success: true, gameState, preparedQuestions, playersInLobby };
    }

    /**
     * Juego con decisiones: se vuelve a comprobar al empezar, porque el banco puede cambiar después de
     * abrir la sala.
     * @private
     * @returns {Promise<{blocked: ?Object, tree: ?Object}>} blocked: motivo si no se puede lanzar;
     *   tree: el árbol del juego (null si es lineal)
     */
    async _decisionLaunch(customGame, questions, isTeamMode) {
        if (customGame.type !== 'custom_game') return { blocked: null, tree: null };
        const tree = await dbService.getCustomGameDecisionTree(customGame.id);
        const problem = decisionLaunchProblem({ tree, items: questions });
        // Sin puntos, el equipo no influye: estos juegos no se juegan por equipos (decisión 18)
        const teamsProblem = tree && isTeamMode ? DECISION_TEAMS_UNAVAILABLE : null;
        return { blocked: problem || teamsProblem, tree: tree || null };
    }

    /**
     * Carga preguntas según el tipo de juego
     * @private
     */
    async _loadQuestions(customGame) {
        const { type, id } = customGame;

        switch (type) {
            case 'custom_game':
                return await dbService.getCustomGameQuestionsForPlay(id);
            case 'bank':
                return await dbService.getBankQuestions(id);
            case 'game':
                return await dbService.getGameQuestions(id);
            case 'quiz':
                return await dbService.getQuizQuestions(id);
            case 'trivial':
                // Los juegos trivial tienen su propio flujo (trivial-start socket).
                // Si llega aquí es que el presentador emitió start-game en lugar de trivial-start.
                logger.error('Tipo de juego desconocido', { type });
                throw new Error('Este juego es de tipo Trivial. Recarga la página y vuelve a intentarlo.');
            default:
                logger.error('Tipo de juego desconocido', { type });
                return [];
        }
    }
}

module.exports = ImprovedStartGameCommand;
