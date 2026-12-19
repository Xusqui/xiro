const { validateSocket, schemas } = require('../../validation');
const timerManager = require('../../services/timer.manager');
const logger = require('../../config/logger');
const { loadTimerState, saveTimerState, publishTimerChange } = require('../utils/TimerStateStore');
const { recordPause } = require('../utils/QuestionPause');
const { activeGames } = require('../../state/globalState');
const { questionSlot } = require('../utils/QuestionSlot');

/**
 * Validación común para handlers de timer
 * Consolida código duplicado en pause/resume handlers
 */
function validateTimerRequest(socket, schema, roomIdOrPin) {
    const validation = validateSocket(schema, { roomIdOrPin });
    if (!validation.valid) {
        socket.emit('error', { message: validation.error });
        return null;
    }
    return String(roomIdOrPin);
}

/**
 * Pause Timer Handler
 */
function createPauseTimerHandler(dependencies) {
    const { timerPausedState, clearGameTimer, io } = dependencies;

    return async function handlePauseTimer(socket, roomIdOrPin) {
        logger.info('🔴 Backend: pause-timer handler CALLED', {
            roomIdOrPin,
            roomIdType: typeof roomIdOrPin,
            socketId: socket.id
        });

        const sPin = validateTimerRequest(socket, schemas.pauseTimer, roomIdOrPin);
        if (!sPin) {
            logger.error('🔴 Backend: validateTimerRequest FAILED', { roomIdOrPin });
            return;
        }

        logger.info('🔴 Backend: sPin validated', { sPin });

        const timerState = await loadTimerState(sPin, timerPausedState, 'pause');

        logger.debug('Backend: pause-timer recibido', {
            pin: sPin,
            timerStateExists: !!timerState,
            isPaused: timerState?.isPaused,
            allTimerStates: Array.from(timerPausedState.keys())
        });

        if (!timerState) {
            logger.error('Backend: No existe timerState para', sPin);
            return;
        }

        if (timerState.isPaused) {
            logger.warn('Backend: Timer ya está pausado para', sPin);
            return;
        }

        // Calcular tiempo restante
        const pausedAt = Date.now();
        const elapsed = (pausedAt - timerState.startTime) / 1000;
        timerState.remainingTime = Math.max(0, timerState.remainingTime - elapsed);
        timerState.isPaused = true;

        await recordPause(sPin, timerState.slot ?? questionSlot(activeGames.get(sPin)), true, pausedAt);
        await saveTimerState(sPin, timerState, 'pause');

        // Cancelar timer actual
        clearGameTimer(sPin);

        // Notificar a todos los workers para que cancelen sus timers
        await publishTimerChange(sPin, 'pause');

        logger.debug('Backend: Timer pausado, emitiendo timer-paused', {
            pin: sPin,
            remainingTime: timerState.remainingTime
        });

        // Notificar a todos los clientes (sala base + sala presenter)
        io.to(sPin).emit('timer-paused', { remainingTime: timerState.remainingTime });
        io.to(sPin + ':presenter').emit('timer-paused', {
            remainingTime: timerState.remainingTime,
            serverNow: Date.now()
        });
    };
}

/**
 * Arma el temporizador reanudado. Cancela el anterior: dos reanudaciones seguidas no dejan dos.
 * @param {Object} options
 * @param {string} options.sPin - ID de sesión
 * @param {number} options.remainingTime - Segundos restantes
 * @param {Object} options.io - Socket.IO
 * @param {Map} options.gameTimers - Temporizadores por sala
 * @returns {void}
 */
function armResumeTimer({ sPin, remainingTime, io, gameTimers }) {
    const { revelarResultadosAutomatico } = require('../utils/TimerManager');
    if (gameTimers.has(sPin)) {
        timerManager.clear(gameTimers.get(sPin));
    }
    const game = activeGames.get(sPin);
    const slot = game ? questionSlot(game) : undefined;
    const timerId = timerManager.setTimeout(
        () => revelarResultadosAutomatico(sPin, io, slot),
        remainingTime * 1000,
        'game-countdown',
        sPin
    );
    gameTimers.set(sPin, timerId);
}

/**
 * Resume Timer Handler
 */
function createResumeTimerHandler(dependencies) {
    const { timerPausedState, gameTimers, io } = dependencies;

    return async function handleResumeTimer(socket, roomIdOrPin) {
        const sPin = validateTimerRequest(socket, schemas.resumeTimer, roomIdOrPin);
        if (!sPin) return;

        const timerState = await loadTimerState(sPin, timerPausedState, 'resume');

        logger.debug('Backend: resume-timer recibido', {
            pin: sPin,
            timerStateExists: !!timerState,
            isPaused: timerState?.isPaused
        });

        if (!timerState) {
            logger.error('Backend: No existe timerState para', sPin);
            return;
        }

        if (!timerState.isPaused) {
            logger.warn('Backend: Timer no está pausado para', sPin);
            return;
        }

        timerState.isPaused = false;
        timerState.startTime = Date.now();

        await recordPause(sPin, timerState.slot ?? questionSlot(activeGames.get(sPin)), false, timerState.startTime);
        await saveTimerState(sPin, timerState, 'resume');

        // Reiniciar timer con el tiempo restante
        armResumeTimer({ sPin, remainingTime: timerState.remainingTime, io, gameTimers });

        // Notificar a todos los workers que el timer se reanudó
        await publishTimerChange(sPin, 'resume');

        logger.debug('Backend: Timer reanudado, emitiendo timer-resumed', {
            pin: sPin,
            remainingTime: timerState.remainingTime
        });

        // Notificar a todos los clientes (sala base + sala presenter)
        io.to(sPin).emit('timer-resumed', { remainingTime: timerState.remainingTime });
        io.to(sPin + ':presenter').emit('timer-resumed', {
            remainingTime: timerState.remainingTime,
            serverNow: Date.now()
        });
    };
}


module.exports = { createPauseTimerHandler, createResumeTimerHandler };
