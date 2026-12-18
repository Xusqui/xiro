/**
 * @fileoverview Handler para el evento QuestionRevealedEvent
 * @module domain/events/handlers/QuestionRevealedHandler
 *
 * Responsabilidades:
 * - Emitir pregunta a jugadores (con/sin respuestas según configuración)
 * - Emitir pregunta completa al presentador
 * - Iniciar timer de pregunta
 * - Reset de estado de respuestas
 */

const EventHandler = require('./EventHandler');
const { canGoBack } = require('../../services/SlideNavigationPolicy');
const { decisionStepInfo } = require('../../../sockets/utils/DecisionStepInfo');

/**
 * Reacciona a 'question.revealed': envía 'new-question' a jugadores (sin datos de solución) y presentador.
 */
class QuestionRevealedHandler extends EventHandler {
    constructor(eventBus, io, dependencies = {}) {
        super(eventBus, io, dependencies);
    }

    register() {
        this.subscribe('question.revealed', this.handleQuestionRevealed.bind(this), 8);
        this.log('info', 'QuestionRevealedHandler registered');
    }

    emitTimerStarted({ roomId, question, questionIndex, timeLimit }) {
        const duration = timeLimit || question.time_limit;
        if (!duration) return;

        this.eventBus.emit('timer.started', {
            roomId,
            duration,
            questionIndex,
            questionType: question?.question_type || question?.slide_type,
            startedAt: Date.now()
        });
    }

    async handleQuestionRevealed(event) {
        const {
            roomId,
            gameId,
            question,
            questionIndex,
            timeLimit,
            totalQuestions
        } = event.payload || event;
        const actualRoomId = roomId || gameId;

        try {
            this.log('info', 'Processing question revealed event', {
                roomId: actualRoomId,
                questionIndex,
                questionType: question?.question_type || question?.slide_type,
                timeLimit: question?.time_limit,
                hasQuestion: !!question
            });

            // Validación: asegurar que question existe
            if (!question) {
                this.log('error', 'Question is undefined in event', { event });
                throw new Error('Question is required in QuestionRevealedEvent');
            }

            // Obtener totalQuestions del activeGame si no viene en el evento
            const activeGames = this.dependencies.activeGames;
            const game = activeGames?.get(actualRoomId);
            const total = totalQuestions || game?.questions?.length || 0;

            // Valor sorteado de la puntuación aleatoria de esta pregunta (o null)
            const randomPoints = game?.currentRandomPoints ?? null;

            // 1. Emitir a jugadores (payload compatible con frontend actual)
            await this.notifyPlayers(actualRoomId, question, questionIndex, total, randomPoints);

            // 2. Emitir a presentador (payload compatible con frontend actual)
            await this.notifyPresenter(actualRoomId, question, questionIndex, total, randomPoints);

            // 3. Emitir evento de timer iniciado
            this.emitTimerStarted({ roomId: actualRoomId, question, questionIndex, timeLimit });

            this.log('info', 'Question revealed event processed', {
                roomId: actualRoomId,
                questionIndex,
                questionType: question?.question_type || question?.slide_type,
                timeLimit: question?.time_limit,
                totalQuestions: total
            });
        } catch (error) {
            this.log('error', 'Error processing question revealed event', {
                roomId: actualRoomId,
                questionIndex,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Notificar a jugadores (formato compatible con frontend actual)
     * Frontend espera: { question: {...}, currentIndex: N, totalQuestions: N }
     */
    notifyPlayers(roomId, question, questionIndex, totalQuestions, randomPoints = null) {
        const playersRoom = `${roomId}:players`;

        // Sanitizar pregunta para jugadores (sin respuestas correctas)
        const { sanitizeQuestionForPlayers } = require('../../../services/payload.sanitizer');
        const sanitizedQuestion = sanitizeQuestionForPlayers(question);

        const game = this.dependencies.activeGames?.get(roomId);
        const payload = {
            question: sanitizedQuestion,
            currentIndex: questionIndex,
            totalQuestions,
            // Hora de envío: el móvil mide cuánto tarda en llegar (panel de salud, docs/DEVICE_LOGS.md)
            sentAt: Date.now(),
            ...(typeof randomPoints === 'number' && { randomPoints }),
            // En Trivial el índice es siempre 0: el móvil devuelve la ronda al responder
            ...(game?.isTrivial && Number.isInteger(game.trivialQuestionEpoch) && { questionEpoch: game.trivialQuestionEpoch }),
            // Juegos con decisiones: «Paso N» y si es el último (los lineales no llevan nada)
            ...decisionStepInfo(game, questionIndex)
        };

        // Broadcast via Redis Adapter (multi-worker compatible)
        this.io.to(playersRoom).emit('new-question', payload);

        this.log('debug', 'Notified players of new question', {
            roomId,
            questionIndex,
            totalQuestions
        });
    }

    /**
     * Notificar al presentador (formato compatible con frontend actual)
     * Frontend espera: { question: {...}, currentIndex: N, totalQuestions: N }
     */
    notifyPresenter(roomId, question, questionIndex, totalQuestions, randomPoints = null) {
        const presenterRoom = `${roomId}:presenter`;
        const game = this.dependencies.activeGames?.get(roomId);
        const serverNow = Date.now();

        const payload = {
            question,
            currentIndex: questionIndex,
            totalQuestions,
            ...(typeof randomPoints === 'number' && { randomPoints }),
            // Reloj de la pregunta para la música del presentador (tensión con la hora
            // del servidor, no con un contador local)
            questionStartedAt: game?.questionStartTime || serverNow,
            serverNow,
            // Juegos personalizados: botón "Anterior" (slides sin respuesta; las preguntas, al revelar)
            canGoBack: canGoBack(game),
            ...decisionStepInfo(game, questionIndex)
        };

        // Broadcast via Redis Adapter (multi-worker compatible)
        this.io.to(presenterRoom).emit('new-question', payload);

        this.log('debug', 'Notified presenter of new question', {
            roomId,
            questionIndex,
            totalQuestions
        });
    }
}

module.exports = QuestionRevealedHandler;
