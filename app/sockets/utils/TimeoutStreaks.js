const logger = require('../../config/logger');
const StreakTrackingService = require('../../domain/services/StreakTrackingService');
const { getRedisClient } = require('../../config/redis');
const { RedisSyncBus } = require('../sync/RedisSyncBus');
const { SCORING, STREAK_TTL_SECONDS } = require('../../config/game-constants');

async function loadAnsweredSet(roomId, game) {
    // En Trivial las respuestas se registran por ronda (streakScoring/TrivialAnswerGuard);
    // la clave sin época estaría vacía y se reiniciaría la racha de todos los jugadores.
    // TrivialMoveHandler borra la de la ronda anterior, así que aquí no se borra.
    if (game?.isTrivial && game.trivialQuestionEpoch !== undefined) {
        try {
            const redis = await getRedisClient();
            return new Set(await redis.sMembers(`game:answered:${roomId}:${game.trivialQuestionEpoch}`));
        } catch (err) {
            logger.warn('TimerManager: no se pudo leer answeredCurrent de Redis, usando Set local', {
                error: err.message
            });
            return game.answeredCurrent || new Set();
        }
    }

    try {
        const redis = await getRedisClient();
        const members = await redis.sMembers(`game:answered:${roomId}`);
        await redis.del(`game:answered:${roomId}`);
        return new Set(members);
    } catch (err) {
        logger.warn('TimerManager: no se pudo leer answeredCurrent de Redis, usando Set local', { error: err.message });
        return game.answeredCurrent || new Set();
    }
}

function buildLostStreakInfo(game, previous) {
    return {
        current: 0,
        previous,
        threshold: game.streak_threshold ?? SCORING.STREAK.DEFAULT_THRESHOLD,
        isInStreak: false,
        justLost: false,
        justEntered: false,
        isInDoubleStreak: false,
        justEnteredDoubleStreak: false
    };
}

async function persistStreakReset(roomId, game, nonAnswering, previousStreaks) {
    try {
        const redis = await getRedisClient();
        const streakKey = game.isTrivial ? `trivial:streaks:${roomId}` : `game:streaks:${roomId}`;
        const streakInfoKey = game.isTrivial ? `trivial:streakinfos:${roomId}` : `game:streakinfos:${roomId}`;

        for (const nickname of nonAnswering) {
            await redis.hSet(streakKey, nickname, '0');
            await redis.hSet(
                streakInfoKey,
                nickname,
                JSON.stringify(buildLostStreakInfo(game, previousStreaks[nickname]))
            );
        }
        await Promise.all([
            redis.expire(streakKey, STREAK_TTL_SECONDS),
            redis.expire(streakInfoKey, STREAK_TTL_SECONDS)
        ]);
    } catch (err) {
        logger.warn('TimerManager: no se pudo persistir streak reset en Redis', { error: err.message });
    }
}

async function resetNonAnsweringStreaks(roomId, game, nonAnswering) {
    if (nonAnswering.length === 0) {
        return;
    }

    logger.debug('Streak reset por tiempo agotado', { roomId, nonAnswering });

    // Se guarda antes de reiniciar: después todas valen 0.
    const previousStreaks = Object.fromEntries(
        nonAnswering.map(nickname => [nickname, game.playerStreaks?.[nickname] || 0])
    );

    for (const nickname of nonAnswering) {
        StreakTrackingService.processPlayerStreak({ game, nickname, isCorrect: false, isTracked: true });
    }

    try {
        await RedisSyncBus.getInstance().publishStreakReset(roomId, nonAnswering);
    } catch (err) {
        logger.warn('TimerManager: no se pudo publicar streak-reset-sync', { error: err.message });
    }

    await persistStreakReset(roomId, game, nonAnswering, previousStreaks);
}

/**
 * Tras revelar una pregunta, quien no respondió pierde la racha (como si hubiera
 * fallado). Lo usan el tiempo agotado y la revelación manual del presentador.
 * Llamar solo si la revelación se ha hecho ahora: lee y borra el conjunto de
 * respuestas de la pregunta, así que una segunda llamada vería a todos sin responder.
 */
async function resetStreaksOfNonAnswering(roomId, game) {
    // Leer desde Redis para tener visibilidad cross-worker (las respuestas se procesan en cualquier worker)
    const allPlayers = (game.players || []).filter(p => p !== 'HOST');
    const answeredSet = await loadAnsweredSet(roomId, game);
    const nonAnswering = allPlayers.filter(p => !answeredSet.has(p));

    await resetNonAnsweringStreaks(roomId, game, nonAnswering);

    // Limpiar el set de respuestas en memoria local
    game.answeredCurrent = new Set();
}


module.exports = { resetStreaksOfNonAnswering };
