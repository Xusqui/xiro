/**
 * @fileoverview Cableado del reportero de rendimiento del móvil (core/client-health-reporter.js)
 * con el socket, el estado y el reloj del servidor del jugador. Ver docs/DEVICE_LOGS.md.
 */

import { socket } from './player-socket-config.js?v=20260922172926';
import { getHaRespondido, getPendingAnswer, getSendingAnswer } from './player-state.js?v=20260922172926';
import { createHealthStats } from '../core/client-health-stats.js?v=20261201120000';
import { createHealthReporter } from '../core/client-health-reporter.js?v=20261201120000';

let reporter = null;

/**
 * Empieza a medir. Llamar una sola vez, con el reloj del temporizador (no se crea otro:
 * cada reloj hace sus propias idas y vueltas de 'clock-sync').
 * @param {{now: function(): number, isSynced: function(): boolean}} clock
 */
export function registerPlayerHealth(clock) {
    if (reporter || typeof socket.onAny !== 'function') return;
    reporter = createHealthReporter({
        socket,
        stats: createHealthStats(),
        perfNow: () => performance.now(),
        serverNow: () => clock.now(),
        isClockSynced: () => clock.isSynced(),
        isAnswered: getHaRespondido,
        isAnswerPending: () => Boolean(getPendingAnswer() || getSendingAnswer()),
        setTimer: (fn, ms) => setInterval(fn, ms),
        requestFrame: fn => requestAnimationFrame(fn),
        doc: document,
        LongTaskObserver: typeof PerformanceObserver === 'function' ? PerformanceObserver : undefined
    });
}

/**
 * Tiempo desde que se envió una respuesta hasta que el servidor la confirmó.
 * @param {number} ms
 */
export function noteAnswerAck(ms) {
    if (reporter) reporter.noteAnswerAck(ms);
}
