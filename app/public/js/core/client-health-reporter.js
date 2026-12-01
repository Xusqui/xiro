/**
 * @fileoverview Mide el rendimiento del móvil durante la partida y lo envía al servidor
 * ('client-health') para la tarjeta «Dispositivos» del panel de salud (docs/DEVICE_LOGS.md).
 *
 * Regla principal: no estorbar a la partida. Todo es escuchar y sumar en memoria; nada
 * corre de forma continua (ni bucles de requestAnimationFrame). El informe sale cada 30 s
 * solo en momentos tranquilos: nunca con una pregunta abierta sin responder ni mientras
 * se envía una respuesta. Su propia confirmación sirve para medir la ida y vuelta.
 * Sin imports a propósito (se prueba en un vm); el cableado está en player/player-health.js.
 */

const REPORT_INTERVAL_MS = 30000;
const REPORT_ACK_TIMEOUT_MS = 5000;
// Una llegada fuera de este margen es un reloj mal sincronizado, no una medida
const MAX_DELIVERY_MS = 60000;
const CLOSE_EVENTS = ['blocked-answer', 'reveal-answer', 'question-review', 'game-ended'];

/**
 * @param {Object} deps
 * @param {Object} deps.socket Socket.IO del jugador (onAny, timeout().emit, connected)
 * @param {Object} deps.stats Acumulador de createHealthStats()
 * @param {function(): number} deps.perfNow Reloj monótono local (performance.now)
 * @param {function(): number} deps.serverNow Hora del servidor estimada (server-clock)
 * @param {function(): boolean} deps.isClockSynced
 * @param {function(): boolean} deps.isAnswered La pregunta actual ya está respondida
 * @param {function(): boolean} deps.isAnswerPending Hay una respuesta enviándose
 * @param {function(Function, number): *} deps.setTimer setInterval
 * @param {function(Function): *} deps.requestFrame requestAnimationFrame
 * @param {Object} deps.doc document (visibilitychange)
 * @param {Function} [deps.LongTaskObserver] PerformanceObserver, si existe
 * @returns {{noteAnswerAck: function(number): void}}
 */
export function createHealthReporter(deps) {
    const { socket, stats, perfNow } = deps;
    let questionOpen = false;
    let hiddenAt = null;

    function onQuestion(payload) {
        const receivedAt = perfNow();
        questionOpen = !(payload && payload.review);
        const sentAt = payload && payload.sentAt;
        if (typeof sentAt === 'number' && deps.isClockSynced()) {
            const delivery = deps.serverNow() - sentAt;
            if (delivery >= 0 && delivery <= MAX_DELIVERY_MS) stats.recordLatency('delivery', delivery);
        }
        // onAny corre antes que los listeners que pintan: el siguiente fotograma ya trae la pregunta
        deps.requestFrame(() => stats.recordLatency('render', perfNow() - receivedAt));
    }

    function onAnyEvent(event, payload) {
        if (event === 'new-question') onQuestion(payload);
        else if (CLOSE_EVENTS.includes(event)) questionOpen = false;
    }

    function onVisibilityChange() {
        if (deps.doc.visibilityState === 'hidden') {
            hiddenAt = perfNow();
        } else if (hiddenAt !== null) {
            stats.recordHidden(perfNow() - hiddenAt);
            hiddenAt = null;
        }
    }

    function isQuietMoment() {
        if (deps.isAnswerPending()) return false;
        return !questionOpen || deps.isAnswered();
    }

    function sendReport() {
        if (!socket.connected || !isQuietMoment()) return;
        const sentAt = perfNow();
        socket.timeout(REPORT_ACK_TIMEOUT_MS).emit('client-health', stats.snapshot(), err => {
            if (!err) stats.recordLatency('rtt', perfNow() - sentAt);
        });
    }

    function observeLongTasks() {
        if (typeof deps.LongTaskObserver !== 'function') return;
        try {
            const observer = new deps.LongTaskObserver(list => {
                list.getEntries().forEach(entry => stats.recordLongTask(entry.duration));
            });
            observer.observe({ type: 'longtask' });
        } catch (error) {
            // Safari y Firefox no tienen 'longtask': se mide todo lo demás
            if (typeof console !== 'undefined') console.info('Long tasks not measurable here', error.message);
        }
    }

    socket.onAny(onAnyEvent);
    deps.doc.addEventListener('visibilitychange', onVisibilityChange);
    observeLongTasks();
    deps.setTimer(sendReport, REPORT_INTERVAL_MS);

    return { noteAnswerAck: ms => stats.recordLatency('ack', ms) };
}
