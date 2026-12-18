/**
 * @fileoverview Advance Question Use Case - Flujo completo para avanzar pregunta
 * @module application/use-cases/AdvanceQuestionUseCase
 *
 * Encapsula todo el flujo de negocio para avanzar a la siguiente pregunta:
 * 1. Validación
 * 2. Preparación de siguiente pregunta
 * 3. Emisión de evento de dominio (QuestionRevealedEvent)
 * 4. Respuesta al cliente
 *
 * MIGRADO: Ya no usa NextQuestionCommand (eliminado)
 * Ahora usa prepareNextQuestion + EventBus directamente
 */

const EventBus = require('../../domain/events/EventBus');
const { QuestionRevealedEvent } = require('../../domain/events/GameEvents');
const { prepareNextQuestion } = require('../../sockets/utils/QuestionTransitionManager');
const { endGameAutomatically } = require('../../sockets/utils/GameEndManager');
const { validateSocket, schemas } = require('../../validation');
const { startTimer } = require('../../sockets/utils/TimerManager');
const { hasTimer } = require('../../domain/services/QuestionScoringPolicy');
const { runRandomPointsReveal } = require('../../sockets/utils/RandomPointsRevealManager');
const { forwardMode, isNavigable } = require('../../domain/services/SlideNavigationPolicy');
const NavigateSlideUseCase = require('./NavigateSlideUseCase');
const { claimAdvance } = require('../../sockets/utils/QuestionClosure');
const { planDecisionStep, applyDecisionStep } = require('../../sockets/utils/DecisionAdvance');
const { reserveNavigation } = require('../../sockets/utils/NavigationOrder');
const { isGameFinishing, GAME_ENDED_REFUSAL } = require('../../domain/services/GameLifecyclePolicy');
const logger = require('../../config/logger');

/**
 * Caso de uso: pasa a la siguiente pregunta (o cierra la partida si era la última) y arranca su temporizador.
 */
class AdvanceQuestionUseCase {
    /**
     * Reserva el avance desde la pregunta actual. Falla si quien lo pide veía otra pregunta, si otro avance
     * (de cualquier worker) ya partió de ella o si otro movimiento (una revisión) ganó en el orden global.
     * @param {Object} game - Partida activa
     * @param {string} roomId - ID de la sala
     * @param {number} [fromIndex] - Pregunta que veía quien pide avanzar
     * @returns {Promise<'reserved'|'stale'|'unavailable'>} unavailable: juego con decisiones sin Redis
     */
    async _reserveAdvance(game, roomId, fromIndex) {
        const startIndex = game.currentIndex;
        if (Number.isInteger(fromIndex) && fromIndex !== startIndex) return 'stale';

        const outcome = await claimAdvance(roomId, startIndex);
        // Sin Redis, un juego con decisiones no avanza: dos workers podrían tomar caminos distintos
        if (outcome === 'unavailable' && game.decisionTree) return 'unavailable';
        if (outcome === 'taken' || game.currentIndex !== startIndex) return 'stale';
        return reserveNavigation(game, roomId, `${startIndex + 1}:p`);
    }

    /**
     * Resuelve un fallo de prepareNextQuestion: si es fin de partida la cierra; si no, devuelve el motivo.
     * @param {Object} result - Resultado de prepareNextQuestion
     * @param {Object} game - Partida activa
     * @param {string} roomId - ID de la sala
     * @param {Object} dependencies - { activeGames, io, teamConfigs, players, ... }
     * @returns {Object|Promise<Object>} { success: false, reason }
     */
    _handlePrepareFailure(result, game, roomId, dependencies) {
        if (!result.isGameEnd) {
            return { success: false, reason: result.error || result.reason || 'prepare-failed' };
        }

        return this._finishGame(game, roomId, dependencies);
    }

    async _finishGame(game, roomId, dependencies) {
        logger.info('Game end detected - calling endGameAutomatically', { roomId });
        const ended = await endGameAutomatically({
            game,
            roomId,
            io: dependencies.io,
            activeGames: dependencies.activeGames,
            teamConfigs: dependencies.teamConfigs,
            players: dependencies.players,
            socketToPlayer: dependencies.socketToPlayer,
            lobbyPlayers: dependencies.lobbyPlayers,
            clearGameTimer: dependencies.clearGameTimer
        });
        return { success: false, reason: ended ? 'game-ended' : 'end-failed' };
    }

    /**
     * Motivo por el que este avance no puede seguir (decisión pendiente o avance ya reservado), o null.
     * @param {Object} game - Partida activa
     * @param {string} roomId - ID de la sala
     * @param {number} fromIndex - Posición al empezar a procesar el avance
     * @param {Object} dependencies - Servicios para finalizar la partida
     * @returns {Promise<Object|null>} { success: false, reason, currentIndex } o null
     */
    async _advanceBlocked(game, roomId, fromIndex, dependencies) {
        // Juego con decisiones: el paso siguiente se calcula antes de reservar (si aún no se ha decidido no se
        // reserva nada y se puede reintentar) y se añade después (si la reserva falla, el camino no cambia)
        const plan = game.decisionTree ? await planDecisionStep(game) : null;
        // El final pudo llegar mientras se leía Redis: el camino ya no cambia
        if (isGameFinishing(game)) return { ...GAME_ENDED_REFUSAL };
        if (game.currentIndex !== fromIndex) {
            return { success: false, reason: 'stale-question', currentIndex: game.currentIndex };
        }
        if (plan?.kind === 'pending') {
            const { currentIndex } = game;
            return { success: false, reason: 'decision-pending', currentIndex, ...plan.decisionInfo };
        }
        // El fin reserva «end» por sí mismo. Reservar antes una diapositiva inexistente
        // impediría a otro worker recuperar el fin tras perder la respuesta de Redis.
        if (plan?.kind === 'end' || (!plan && isNavigable(game) && fromIndex === game.questions.length - 1)) {
            return this._finishGame(game, roomId, dependencies);
        }
        const reservation = await this._reserveAdvance(game, roomId, fromIndex);
        if (reservation === 'reserved') {
            if (isGameFinishing(game)) return { ...GAME_ENDED_REFUSAL };
            if (plan) applyDecisionStep(game, plan);
            return null;
        }
        const reason = reservation === 'unavailable' ? 'redis-unavailable' : 'stale-question';
        return { success: false, reason, currentIndex: game.currentIndex };
    }

    _prepareNext(game, dependencies) {
        // NOTE: prepareNextQuestion sets game.questionStartTime = Date.now() internally and
        // broadcasts it as the canonical epoch to all workers. We align questionStartTime
        // here immediately before that call so both fields share the same instant.
        game.questionStartTime = Date.now();
        return prepareNextQuestion({
            game,
            players: dependencies.players,
            syncBus: dependencies.syncBus,
            clearGameTimer: dependencies.clearGameTimer,
            io: dependencies.io
        });
    }

    _emitQuestionRevealed(roomId, game, question) {
        // QuestionRevealedHandler lo procesará
        EventBus.emit(
            'question.revealed',
            new QuestionRevealedEvent({
                roomId,
                question,
                questionIndex: game.currentIndex,
                totalQuestions: game.questions.length,
                timestamp: Date.now()
            })
        );
    }

    _startTimerIfAnswerable(roomId, question, io) {
        // comment/info/text/image/text-image: slides sin respuestas ni cuenta atrás
        // (la lista vive en QuestionScoringPolicy, compartida con MaxScoreCalculator)
        if (hasTimer(question) && typeof question.time_limit === 'number') {
            startTimer(roomId, question.time_limit, io);
        }
    }

    /**
     * Ejecutar: avanzar a la siguiente pregunta
     * @param {Object} context
     * @param {Object} context.socket - Socket del presentador
     * @param {Object} context.data - { roomIdOrPin, fromIndex }
     * @param {Object} context.dependencies - { activeGames, io, ... }
     * @returns {Promise<Object>} { success, reason?, message? }
     */
    async execute(context) {
        try {
            const { data, dependencies } = context;
            const { roomIdOrPin: roomId, fromIndex } = data;
            const { activeGames, io } = dependencies;

            const validation = validateSocket(schemas.nextQuestion, data);
            if (!validation.valid) {
                return { success: false, reason: 'validation-error', errors: validation.errors };
            }

            const game = activeGames.get(roomId);
            if (!game) return { success: false, reason: 'game-not-found' };
            if (isGameFinishing(game)) return { ...GAME_ENDED_REFUSAL };
            // También en revisión, un clic anterior no debe mover la diapositiva actual.
            if (Number.isInteger(fromIndex) && fromIndex !== game.currentIndex) {
                return { success: false, reason: 'stale-question', currentIndex: game.currentIndex };
            }

            // Juegos personalizados en revisión: lo ya mostrado no se vuelve a jugar
            if (forwardMode(game) === 'review') {
                return new NavigateSlideUseCase().execute({ ...context, data: { roomIdOrPin: roomId, direction: 'forward' } });
            }

            const blocked = await this._advanceBlocked(game, roomId, game.currentIndex, dependencies);
            if (blocked) return blocked;

            const result = await this._prepareNext(game, dependencies);
            if (!result.success) {
                return this._handlePrepareFailure(result, game, roomId, dependencies);
            }

            const currentQuestion = result.currentQuestion;

            // Pantalla "JUGÁIS POR XXX PUNTOS" si la pregunta usa puntuación aleatoria. Espera su
            // duración y vuelve a sellar questionStartTime: el bonus de tiempo se mide desde que se ve.
            const shouldReveal = await runRandomPointsReveal({
                game,
                question: currentQuestion,
                roomId,
                io,
                syncBus: dependencies.syncBus
            });
            if (!shouldReveal) {
                return { success: false, reason: 'reveal-aborted' };
            }
            // El final pudo llegar durante la preparación o la pantalla de puntos: ni se muestra ni corre su tiempo
            if (isGameFinishing(game)) return { ...GAME_ENDED_REFUSAL };

            this._emitQuestionRevealed(roomId, game, currentQuestion);
            this._startTimerIfAnswerable(roomId, currentQuestion, io);
            return { success: true };
        } catch (error) {
            logger.error('Error in AdvanceQuestionUseCase', { error: error.message, stack: error.stack });
            return {
                success: false,
                reason: 'server-error',
                message: 'Error al avanzar pregunta',
                code: 'ADVANCE_QUESTION_FAILED'
            };
        }
    }
}

module.exports = AdvanceQuestionUseCase;
