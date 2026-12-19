const logger = require('../../config/logger');
const { getRedisClient } = require('../../config/redis');
const { RedisSyncBus } = require('../sync/RedisSyncBus');

/**
 * Restaura las rachas de un jugador desde Redis en el objeto game en memoria.
 * Esto asegura que el servidor tenga la racha actualizada para aplicar bonus
 * y mostrar el badge en el presentador.
 * También sincroniza con otros workers vía Redis pub/sub.
 * @param {Object} game - Objeto del juego en memoria
 * @param {string} nickname - Nickname del jugador
 * @param {string} roomId - Room ID del juego
 */
async function restorePlayerStreaksFromRedis(game, nickname, roomId) {
    if (!game) return;

    try {
        const redis = await getRedisClient();
        const streakKey = game.isTrivial ? `trivial:streaks:${roomId}` : `game:streaks:${roomId}`;
        const streakInfoKey = game.isTrivial ? `trivial:streakinfos:${roomId}` : `game:streakinfos:${roomId}`;

        // Cargar streak numérica
        const streakValue = await redis.hGet(streakKey, nickname);
        if (streakValue !== null) {
            const streak = Number(streakValue);
            if (!game.playerStreaks) game.playerStreaks = {};
            game.playerStreaks[nickname] = streak;
            logger.debug('[RECONNECT] Restored player streak from Redis', {
                roomId,
                nickname,
                streak
            });

            // Cargar streakInfo completa
            const streakInfoStr = await redis.hGet(streakInfoKey, nickname);
            let streakInfo = null;
            if (streakInfoStr) {
                streakInfo = JSON.parse(streakInfoStr);
                if (!game.playerStreakInfos) game.playerStreakInfos = {};
                game.playerStreakInfos[nickname] = streakInfo;
                logger.debug('[RECONNECT] Restored player streakInfo from Redis', {
                    roomId,
                    nickname,
                    streakInfo
                });
            }

            // Sincronizar con otros workers vía Redis pub/sub
            try {
                const syncBus = RedisSyncBus.getInstance();
                await syncBus.publishStreakRestored(roomId, nickname, streak, streakInfo);
            } catch (syncErr) {
                logger.warn('[RECONNECT] Failed to publish streak restored sync', {
                    roomId,
                    nickname,
                    error: syncErr.message
                });
            }
        }
    } catch (err) {
        logger.warn('[RECONNECT] Failed to restore player streaks from Redis', {
            roomId,
            nickname,
            error: err.message
        });
    }
}

// Primero desde memoria, luego desde Redis como fallback
async function loadPlayerStreakInfo(game, player, roomId) {
    const inMemory = game.playerStreakInfos?.[player.nickname];
    if (inMemory) return inMemory;

    try {
        const redis = await getRedisClient();
        const streakInfoKey = game.isTrivial ? `trivial:streakinfos:${roomId}` : `game:streakinfos:${roomId}`;
        const streakInfoStr = await redis.hGet(streakInfoKey, player.nickname);
        if (!streakInfoStr) return undefined;

        const streakInfo = JSON.parse(streakInfoStr);
        logger.debug('[RECONNECT] Streak info loaded from Redis', {
            roomId,
            nickname: player.nickname,
            streakInfo
        });
        return streakInfo;
    } catch (err) {
        logger.warn('[RECONNECT] Failed to load streak info from Redis', {
            roomId,
            nickname: player.nickname,
            error: err.message
        });
        return undefined;
    }
}

module.exports = { restorePlayerStreaksFromRedis, loadPlayerStreakInfo };
