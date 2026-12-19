/**
 * @fileoverview Gestión de temporizadores de juego
 * @module sockets/utils/TimerManager
 */

const { activeGames, gameTimers, timerPausedState } = require('../../state/globalState');
const { revealAnswer } = require('./GameEndManager');
const { questionSlot } = require('./QuestionSlot');
const timerManager = require('../../services/timer.manager');
const EventBus = require('../../domain/events/EventBus');
const { TimerStartedEvent } = require('../../domain/events/GameEvents');
const logger = require('../../config/logger');
const { getRedisClient } = require('../../config/redis');
const { resetStreaksOfNonAnswering } = require('./TimeoutStreaks');

/**
 * Limpiar timer de una sala
 */
async function clearTimer(roomId) {
    if (gameTimers.has(roomId)) {
        timerManager.clear(gameTimers.get(roomId));
        gameTimers.delete(roomId);
    }
    // Limpiar estado de pausa en memoria
    timerPausedState.delete(roomId);

    // Limpiar estado de pausa en Redis — awaited con un reintento si falla
    try {
        const redis = await getRedisClient();
        await redis.del(`timer:state:${roomId}`);
    } catch (err) {
        logger.warn('Failed to delete timer state from Redis (1st attempt), retrying', { error: err.message });
        try {
            await new Promise(r => setTimeout(r, 500));
            const redis = await getRedisClient();
            await redis.del(`timer:state:${roomId}`);
        } catch (err2) {
            logger.error('Failed to delete timer state from Redis (2nd attempt)', { error: err2.message, roomId });
        }
    }
}

/**
 * Iniciar temporizador para una pregunta
 */
async function startTimer(roomId, timeLimit, io) {
    logger.info('🟢 startTimer CALLED', {
        roomId,
        timeLimit,
        workerId: process.env.NODE_APP_INSTANCE ?? process.env.INSTANCE_ID ?? String(process.pid)
    });

    await clearTimer(roomId);

    const game = activeGames.get(roomId);

    const timerState = {
        isPaused: false,
        startTime: Date.now(),
        remainingTime: timeLimit
    };

    // Inicializar estado de pausa en memoria local
    timerPausedState.set(roomId, timerState);

    // Guardar también en Redis para compartir entre workers
    // IMPORTANTE: Siempre guardar isPaused: '0' al iniciar un nuevo timer
    try {
        const redis = await getRedisClient();
        await redis.hSet(`timer:state:${roomId}`, {
            slot: String(questionSlot(game)),
            isPaused: '0', // Siempre false al iniciar
            startTime: String(timerState.startTime),
            remainingTime: String(timeLimit)
        });
        logger.debug('Timer state saved to Redis', { roomId, isPaused: false });
    } catch (err) {
        logger.warn('Failed to save timer state to Redis', { error: err.message });
    }

    if (typeof logger.isDebugEnabled !== 'function' || logger.isDebugEnabled()) {
        logger.debug('🟢 timerPausedState SET', {
            roomId,
            stateCount: timerPausedState.size,
            allKeys: Array.from(timerPausedState.keys())
        });
    }

    // Emitir evento de dominio
    EventBus.emit(
        'timer.started',
        new TimerStartedEvent({
            gameId: roomId,
            questionIndex: game?.currentIndex || 0,
            timeLimit
        })
    );

    // La pregunta queda fijada: si otro worker avanza sin cancelar este temporizador, no cierra la nueva
    const slot = game ? questionSlot(game) : undefined;
    const timerId = timerManager.setTimeout(
        () => revelarResultadosAutomatico(roomId, io, slot),
        timeLimit * 1000,
        'game-countdown',
        roomId
    );

    gameTimers.set(roomId, timerId);
}

async function claimRevealLock(roomId) {
    try {
        const redis = await getRedisClient();
        const CLAIM_REVEAL_SCRIPT = `
            local v = redis.call('HGET', KEYS[1], 'isPaused')
            if v == '0' then
                redis.call('HSET', KEYS[1], 'isPaused', '2')
                return 1
            end
            return 0
        `;
        const claimed = await redis.eval(CLAIM_REVEAL_SCRIPT, {
            keys: [`timer:state:${roomId}`],
            arguments: []
        });

        if (claimed !== 1) {
            logger.warn('revelarResultadosAutomatico: Timer pausado o ya reclamado (Lua), abortando reveal', {
                roomId,
                claimResult: claimed
            });
            return false;
        }

        return true;
    } catch (err) {
        const localState = timerPausedState.get(roomId);
        if (localState?.isPaused) {
            logger.warn('revelarResultadosAutomatico: Timer pausado localmente (fallback), abortando reveal', {
                roomId
            });
            return false;
        }
        return true;
    }
}

/**
 * Revela la pregunta al agotarse su tiempo.
 * @param {string} roomId - ID de sesión
 * @param {Object} io - Socket.IO
 * @param {string|number} [slot] - Pregunta para la que se armó el temporizador (ver QuestionSlot)
 * @returns {Promise<void>}
 */
async function revelarResultadosAutomatico(roomId, io, slot) {
    const game = activeGames.get(roomId);
    if (!game) return;

    if (slot !== undefined && String(questionSlot(game)) !== String(slot)) {
        logger.debug('Temporizador de una pregunta ya pasada: se ignora', { roomId, slot });
        return;
    }

    if (!(await claimRevealLock(roomId))) {
        return;
    }

    const revealed = await revealAnswer({ roomId, game, io, timeExpired: true });
    // Solo quien reveló reinicia las rachas: lee y vacía el conjunto de respuestas
    if (!revealed) {
        return;
    }

    await resetStreaksOfNonAnswering(roomId, game);
}

module.exports = {
    startTimer,
    clearTimer,
    revelarResultadosAutomatico,
    resetStreaksOfNonAnswering
};
