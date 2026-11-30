/**
 * @fileoverview Redis distributed lock for submit-answer idempotency cross-worker.
 * @module application/commands/submit-answer/distributedLock
 */

const logger = require('../../../config/logger');
const { getRedisClient } = require('../../../config/redis');
const { recordAnswerLockMetric } = require('./lockMetrics');

const LOCK_PREFIX = 'submit-answer-lock';
// La clave ya identifica sala, pregunta y apodo: puede durar más que cualquier pausa de la pregunta
const LOCK_SECONDS = 2 * 60 * 60;

function buildAnswerLockKey({ roomId, nickname, questionIndex, questionEpoch }) {
    return `${LOCK_PREFIX}:${roomId}:${questionIndex}:${questionEpoch}:${nickname}`;
}

function resolveQuestionEpoch(game) {
    if (Number.isInteger(game?.trivialQuestionEpoch)) {
        return game.trivialQuestionEpoch;
    }
    if (Number.isFinite(Number(game?.questionStartTime))) {
        return Number(game.questionStartTime);
    }
    return 0;
}

/**
 * Toma el cerrojo de Redis que impide procesar dos veces la respuesta de un jugador a la misma pregunta (de cualquier
 * worker). Si Redis falla deja pasar (modo degradado) y lo registra.
 * @param {Object} input
 * @param {string} input.roomId - ID de sesión
 * @param {Object} input.game - Partida (para la época de la pregunta)
 * @param {string} input.nickname - Apodo: no cambia al salir y volver a entrar
 * @param {number} input.questionIndex - Pregunta
 * @param {number} [input.questionTimeLimit] - Sin uso: la caducidad es fija (LOCK_SECONDS)
 * @returns {Promise<{acquired: boolean, lockKey: string, questionEpoch: number, ttlSeconds: number, degraded:
 *   boolean}>}
 */
async function tryAcquireAnswerLock({ roomId, game, nickname, questionIndex }) {
    const questionEpoch = resolveQuestionEpoch(game);
    const lockKey = buildAnswerLockKey({ roomId, nickname, questionIndex, questionEpoch });
    const ttlSeconds = LOCK_SECONDS;

    try {
        const redis = await getRedisClient();
        const result = await redis.set(lockKey, String(Date.now()), { NX: true, EX: ttlSeconds });
        const acquired = result === 'OK';

        await recordAnswerLockMetric({
            roomId,
            acquired,
            degraded: false,
            redisClient: redis
        });

        return {
            acquired,
            lockKey,
            questionEpoch,
            ttlSeconds,
            degraded: false
        };
    } catch (error) {
        logger.warn('Submit-answer distributed lock unavailable, falling back to local checks', {
            roomId,
            nickname,
            questionIndex,
            error: error.message
        });

        await recordAnswerLockMetric({
            roomId,
            acquired: true,
            degraded: true
        });

        return {
            acquired: true,
            lockKey,
            questionEpoch,
            ttlSeconds,
            degraded: true
        };
    }
}

module.exports = {
    tryAcquireAnswerLock
};
