/**
 * @fileoverview Next Question and Manual Points Handlers (REFACTORED with Use Cases)
 */

const AdvanceQuestionUseCase = require('../../application/use-cases/AdvanceQuestionUseCase');
const { validateSocket, schemas } = require('../../validation');
const { roundScore } = require('../../domain/services/ScoringService');
const { revealAnswer } = require('../utils/GameEndManager');
const { resetStreaksOfNonAnswering } = require('../utils/TimerManager');
const GameStateUpdateService = require('../../domain/services/GameStateUpdateService');
const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');
const { pushSessionLog } = require('../../services/game-logs.service');

/**
 * Next Question Handler (Use Case Pattern)
 * Delega toda la lógica de negocio a AdvanceQuestionUseCase
 */
function createNextQuestionHandler(dependencies) {
    return async function handleNextQuestion(socket, roomIdOrPin, fromIndex) {
        logger.info('📥 next-question event received', {
            roomIdOrPin,
            socketId: socket.id,
            fromIndex
        });

        // Crear instancia del Use Case
        const useCase = new AdvanceQuestionUseCase();

        // Ejecutar con contexto completo
        const result = await useCase.execute({
            socket,
            data: { roomIdOrPin, fromIndex },
            dependencies
        });

        logger.info('📤 next-question result', {
            success: result.success,
            reason: result.reason
        });

        if (result.success) {
            const roomId = String(roomIdOrPin);
            const game = dependencies.activeGames.get(roomId);
            const currentQuestion = game?.questions?.[game?.currentIndex] || {};
            pushSessionLog(roomId, {
                level: 'info',
                event: 'question-started',
                actor: 'presenter',
                message: 'Presenter advanced to next question',
                data: {
                    questionIndex: game?.currentIndex,
                    questionType: currentQuestion.question_type || currentQuestion.type || null
                }
            });
        }

        // Enviar respuesta al presentador
        if (!result.success) {
            socket.emit('next-question-error', {
                message: result.reason || 'Error al avanzar pregunta',
                ...(result.code && { code: result.code }),
                // Avance rechazado: el presentador vuelve a la pregunta del servidor
                ...(Number.isInteger(result.currentIndex) && { currentIndex: result.currentIndex }),
                // Juego con decisiones: empate recalculado al avanzar (no llegó con el revelado), para elegir
                ...(result.decision && {
                    decision: result.decision,
                    decisionLabels: result.decisionLabels,
                    isFinalStep: result.isFinalStep
                })
            });
        }
    };
}

/**
 * Reveal Answer Handler (manual desde presentador)
 */
function createRevealAnswerHandler(dependencies) {
    const { activeGames, io, clearGameTimer } = dependencies;

    return async function handleRevealAnswer(socket, roomIdOrPin) {
        const validation = validateSocket(schemas.nextQuestion, { roomIdOrPin });
        if (!validation.valid) {
            socket.emit('reveal-answer-error', { message: validation.error });
            return;
        }

        const roomId = String(roomIdOrPin);
        const game = activeGames.get(roomId);
        if (!game) {
            socket.emit('reveal-answer-error', { message: 'Partida no encontrada', code: 'GAME_NOT_FOUND' });
            return;
        }

        logger.info('📥 reveal-answer event received', {
            roomId,
            socketId: socket.id,
            currentIndex: game.currentIndex
        });

        // La pregunta aún no se ha mostrado (pantalla de puntos aleatorios): revelarla
        // ahora la dejaría marcada como revelada y ya no se revelaría al responder todos
        if (game.randomPointsReveal) {
            logger.warn('reveal-answer ignorado: la pregunta aún no se ha mostrado', {
                roomId,
                socketId: socket.id,
                currentIndex: game.currentIndex
            });
            return;
        }

        pushSessionLog(roomId, {
            level: 'info',
            event: 'answer-revealed',
            actor: 'presenter',
            message: 'Presenter revealed answer',
            data: {
                questionIndex: game.currentIndex
            }
        });

        if (typeof clearGameTimer === 'function') {
            clearGameTimer(roomId);
        }

        const revealed = await revealAnswer({
            roomId,
            game,
            io,
            timeExpired: false
        });

        // Igual que con el tiempo agotado: quien no respondió pierde la racha. Solo si
        // esta llamada ha revelado (si ya lo hizo el temporizador, ya se reinició).
        if (revealed) {
            await resetStreaksOfNonAnswering(roomId, game);
        }
    };
}

async function applyManualPoints(game, sPin, nick, points) {
    game.scores[nick] = roundScore((game.scores[nick] || 0) + points);

    // El hash game:scores en Redis es la fuente canónica: submit-answer
    // sobrescribe el score local con su total, así que los puntos
    // manuales deben incrementarse también ahí o se pierden.
    try {
        const redisClient = await getRedisClient();
        const scoreKey = `game:scores:${sPin}`;
        const redisTotal = await redisClient.hIncrByFloat(scoreKey, nick, points);
        redisClient.expire(scoreKey, 7200).catch(() => {});

        if (redisTotal !== null && !isNaN(Number(redisTotal))) {
            game.scores[nick] = roundScore(Number(redisTotal));
        }
    } catch (err) {
        logger.warn('Manual points Redis increment failed, using local score', {
            roomId: sPin,
            nickname: nick,
            error: err.message
        });
    }
}

function publishManualScore(game, sPin, nick, syncBus) {
    GameStateUpdateService.publishScoreUpdate({
        roomId: sPin,
        nickname: nick,
        score: game.scores[nick],
        currentIndex: game.currentIndex,
        allScores: game.scores,
        syncBus,
        logger
    }).catch(err => {
        logger.warn('Manual points sync failed', { roomId: sPin, nickname: nick, error: err.message });
    });
}

/**
 * Manual Points Handler
 */
function createManualPointsHandler(dependencies) {
    const { activeGames, io, syncBus } = dependencies;

    return async function handleManualPoints(socket, data) {
        const validation = validateSocket(schemas.manualPoints, data);
        if (!validation.valid) {
            return;
        }

        const { pin, sessionId, nickname, nicknames, points } = validation.value;
        const roomId = sessionId || pin;
        const sPin = String(roomId);

        const game = activeGames.get(sPin);
        if (!game) return;

        // Una Actividad revisada (juegos personalizados) es de solo lectura
        if (game.reviewMode && game.questions?.[game.currentIndex]?.slide_type === 'comment') return;

        // Soportar tanto nickname único como array de nicknames (para equipos)
        const playersToUpdate = (nicknames || [nickname]).filter(Boolean);

        for (const nick of playersToUpdate) {
            await applyManualPoints(game, sPin, nick, points);
        }

        // Sincronizar scores cross-worker
        if (syncBus) {
            playersToUpdate.forEach(nick => publishManualScore(game, sPin, nick, syncBus));
        }

        const ranking = Object.entries(game.scores)
            .map(([nickname, score]) => ({ nickname, score: roundScore(score) }))
            .sort((a, b) => b.score - a.score);

        // Solo enviar ranking al presentador
        io.to(sPin + ':presenter').emit('ranking-update', { ranking });
    };
}

module.exports = {
    createNextQuestionHandler,
    createRevealAnswerHandler,
    createManualPointsHandler
};
