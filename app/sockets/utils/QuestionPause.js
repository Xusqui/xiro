'use strict';

const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');
const { questionSlot } = require('./QuestionSlot');

function pauseKey(room, slot) {
    return `game:pause:${room}:${slot}`;
}

async function readPause(room, game) {
    try {
        const redis = await getRedisClient();
        const value = await redis.get(pauseKey(room, questionSlot(game)));
        return value ? JSON.parse(value) : null;
    } catch (error) {
        logger.warn('Cannot read question pause', { room, error: error.message });
        return null;
    }
}

async function recordPause(room, slot, paused, now) {
    const key = pauseKey(room, slot);
    try {
        const redis = await getRedisClient();
        const previous = JSON.parse((await redis.get(key)) || '{}');
        const duration = Number.isFinite(previous.pausedAt) ? Math.max(0, now - previous.pausedAt) : 0;
        const state = {
            pausedAt: paused ? now : null,
            pausedMs: (previous.pausedMs || 0) + duration
        };
        await redis.set(key, JSON.stringify(state), { EX: 7200 });
    } catch (error) {
        logger.warn('Cannot save question pause', { room, error: error.message });
    }
}
module.exports = { readPause, recordPause };
