/**
 * @fileoverview Handlers de mensajes Redis entrantes sobre el estado de la partida: inicio, puntuaciones,
 * avance de pregunta, revisión de diapositivas y revelado. Son métodos de RedisSyncBus (usan this.state):
 * RedisSyncBus.js los añade a su prototipo.
 */

const logger = require('../../config/logger');
const { clearGameTimer } = require('../../state/globalState');
const { parseRedisMessage, buildSyncedGameState } = require('./redis-sync-payloads');
const { applyNextQuestionSync, applySlideReviewSync } = require('./redis-sync-navigation');

/** Trivial: el revelado trae su ronda y no es la abierta en este worker (sin ronda, se aplica como siempre). */
function isFromOtherTrivialRound(game, data) {
    return Boolean(
        game?.isTrivial &&
        Number.isInteger(data.trivialQuestionEpoch) &&
        Number.isInteger(game.trivialQuestionEpoch) &&
        data.trivialQuestionEpoch !== game.trivialQuestionEpoch
    );
}

/**
 * ¿La puntuación puede mover la posición de este worker? En revisión manda la diapositiva revisada: una puntuación
 * tardía de la pregunta más avanzada no debe devolver este worker a ella. Sin época no se sabe de qué pregunta es.
 * Tampoco la mueve una de antes del último movimiento conocido (orden de navegación).
 */
function scoreMovesPosition(game, { _epoch: incomingEpoch, navRevision }) {
    const isBeforeKnownMove = Number.isInteger(navRevision) && navRevision < game.navRevision;
    return !game.reviewMode && incomingEpoch !== undefined && !isBeforeKnownMove;
}

module.exports = {
    /**
     * `game-started`: crea la partida local a partir del estado ligero. No pisa una partida existente salvo en Trivial,
     * que publica una por pregunta.
     * @param {string} message - Mensaje JSON recibido del canal
     * @returns {void}
     */
    handleGameStartedSync(message) {
        const data = parseRedisMessage(message, 'game-started');
        if (!data) {
            return;
        }

        const { roomId, gameState = {} } = data;
        const existing = this.state.activeGames.get(roomId);
        if (existing && !gameState.isTrivial) {
            return;
        }

        this.state.activeGames.set(roomId, buildSyncedGameState(roomId, gameState, existing));
    },

    /**
     * `game-state-updated`: aplica la puntuación de un jugador. Descarta los deltas de una época anterior y, en
     * revisión, no mueve `currentIndex`.
     * @param {string} message - Mensaje JSON recibido del canal
     * @returns {void}
     */
    handleGameStateUpdatedSync(message) {
        const data = parseRedisMessage(message, 'game-state-updated');
        if (!data) {
            return;
        }

        const { roomId, nickname, score, currentIndex, originWorkerId, _epoch: incomingEpoch } = data;
        const game = this.state.activeGames.get(roomId);
        if (!game) {
            logger.debug(`Redis sync para juego inexistente: worker=${process.pid}, room=${roomId}`);
            return;
        }

        const localEpoch = game._epoch || 0;
        if (incomingEpoch !== undefined && incomingEpoch < localEpoch) {
            logger.debug(
                `Redis sync ignorado (stale epoch): incoming=${incomingEpoch} < local=${localEpoch}, room=${roomId}`
            );
            return;
        }

        if (incomingEpoch !== undefined) {
            game._epoch = incomingEpoch;
        }

        const debugEnabled = typeof logger.isDebugEnabled !== 'function' || logger.isDebugEnabled();
        const oldScore = game.scores[nickname] || 0;
        if (nickname && score !== undefined) {
            game.scores[nickname] = score;
        }
        if (scoreMovesPosition(game, data)) {
            game.currentIndex = currentIndex;
        }

        if (debugEnabled) {
            logger.debug(
                `Redis sync recibido: worker=${process.pid}, origin=${originWorkerId}, room=${roomId}, oldScore=${oldScore}, newScore=${score}, epoch=${incomingEpoch}, players=${Object.keys(game.scores).length}`
            );
        }
    },

    /**
     * `next-question-sync`: pasa la partida local a la nueva pregunta con el inicio y los puntos aleatorios del worker
     * de origen. Un avance más viejo que lo ya sabido se descarta (redis-sync-navigation).
     * @param {string} message - Mensaje JSON recibido del canal
     * @returns {void}
     */
    handleNextQuestionSync(message) {
        const data = parseRedisMessage(message, 'next-question-sync');
        if (!data) {
            return;
        }

        const game = this.state.activeGames.get(data.roomId);
        if (game) {
            applyNextQuestionSync(game, data.roomId, data);
        }
    },

    /** El presentador revisa una diapositiva ya mostrada (juegos personalizados). */
    handleSlideReviewSync(message) {
        const data = parseRedisMessage(message, 'slide-review-sync');
        if (!data || data.originWorkerId === process.pid) {
            return;
        }

        const game = this.state.activeGames.get(data.roomId);
        if (!game || !applySlideReviewSync(game, data)) {
            return;
        }

        try {
            clearGameTimer(data.roomId);
        } catch (err) {
            logger.warn('Failed to clear timer after slide-review sync', { roomId: data.roomId, error: err.message });
        }
    },

    /**
     * `question-revealed`: marca la pregunta como revelada, cierra o no las respuestas tardías, guarda el payload del
     * presentador y cancela el temporizador. Ignora los mensajes de este mismo worker.
     * @param {string} message - Mensaje JSON recibido del canal
     * @returns {void}
     */
    handleQuestionRevealedSync(message) {
        const data = parseRedisMessage(message, 'question-revealed');
        if (!data || data.originWorkerId === process.pid) {
            return;
        }

        const { roomId, questionIndex, trigger } = data;
        const game = this.state.activeGames.get(roomId);
        // Trivial: un revelado de una ronda anterior (mismo índice 0) no toca la ronda que está abierta
        if (isFromOtherTrivialRound(game, data)) return;
        // Un revelado que llega tarde (este worker ya abrió otra pregunta) se guarda como historia, pero no
        // cierra las respuestas ni para el temporizador de la pregunta que está abierta ahora
        const isStale = Number.isInteger(game?.currentIndex) && game.currentIndex !== questionIndex;

        if (game) {
            if (!game.revealedQuestions || typeof game.revealedQuestions !== 'object') {
                game.revealedQuestions = {};
            }

            game.revealedQuestions[questionIndex] = {
                trigger: trigger || 'sync',
                revealedAt: Date.now()
            };
            if (!isStale) game.canAnswer = false;

            if (data.presenterPayload) {
                game.revealPayloads = game.revealPayloads || {};
                game.revealPayloads[questionIndex] = data.presenterPayload;
            }
        }

        if (isStale) return;
        try {
            clearGameTimer(roomId);
        } catch (err) {
            logger.warn('Failed to clear timer after question-revealed sync', {
                roomId,
                questionIndex,
                error: err.message
            });
        }
    }
};
