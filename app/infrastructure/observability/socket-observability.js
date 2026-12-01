/**
 * @fileoverview Métricas y traza de los eventos Socket.IO entrantes.
 *
 * Solo se etiqueta con el nombre del evento si el socket tiene un handler para
 * él; cualquier otro nombre cuenta como 'unknown', así un cliente no puede crear
 * series nuevas inventando eventos.
 *
 * Cada evento lleva además el perfil aproximado del dispositivo (`dev`) y su
 * etiqueta diaria (`tag`) para diagnosticar por tipo de dispositivo sin apodos.
 */

const { socketEvents } = require('./metrics-registry');
const { socketTraceMiddleware, runWithSocketContext } = require('./trace-context');
const { parseDeviceProfile, deviceLabel } = require('./device-profile');
const { getDeviceTagger } = require('./device-tag');
const { getDeviceStats } = require('./device-stats');

const RECONNECT_EVENTS = new Set(['reconnect-player', 'reconnect-presenter']);
// Motivos de Socket.IO → contador. Lo no listado cuenta como disconnects_other.
const DISCONNECT_COUNTERS = {
    'ping timeout': 'disconnects_ping',
    // Cierre normal: pestaña cerrada o recargada, móvil bloqueado… (o red perdida sin error)
    'transport close': 'disconnects_closed',
    'transport error': 'disconnects_error',
    'client namespace disconnect': 'disconnects_client'
};

/**
 * Perfil del dispositivo (calculado una vez por socket) y etiqueta del jugador actual.
 * @param {import('socket.io').Socket} socket
 * @param {{tagFor: Function}} tagger
 * @returns {{dev: string, tag?: string}}
 */
function socketLogContext(socket, tagger) {
    const data = socket.data || (socket.data = {});
    if (!data.deviceLabel) {
        data.deviceLabel = deviceLabel(parseDeviceProfile(socket.handshake?.headers?.['user-agent']));
    }
    const tag = tagger.tagFor(data.playerId);
    return tag ? { dev: data.deviceLabel, tag } : { dev: data.deviceLabel };
}

/**
 * Instala el middleware en el socket. Llamar después de registrar los handlers.
 * @param {import('socket.io').Socket} socket
 * Cuenta además conexión, reconexiones y motivo de desconexión por tipo de
 * dispositivo (en memoria; device-stats vuelca a Redis fuera de este camino).
 * @param {{tagger?: {tagFor: Function}, stats?: {record: Function}}} [options]
 */
function observeSocket(socket, { tagger = getDeviceTagger(), stats = getDeviceStats() } = {}) {
    const trace = socketTraceMiddleware(socket, () => socketLogContext(socket, tagger));
    const dev = socketLogContext(socket, tagger).dev;
    stats.record(dev, 'connections');
    socket.on('disconnect', reason => stats.record(dev, DISCONNECT_COUNTERS[reason] || 'disconnects_other'));
    socket.use((packet, next) => {
        const event = Array.isArray(packet) ? packet[0] : undefined;
        const known = typeof event === 'string' && socket.listenerCount(event) > 0;
        socketEvents.inc({ event: known ? event : 'unknown' });
        if (known && RECONNECT_EVENTS.has(event)) stats.record(dev, 'reconnects');
        trace(packet, next);
    });
}

/**
 * Ejecuta fn con el contexto de log del socket, para eventos que no pasan por
 * `socket.use` (connection, disconnect, error).
 * @param {import('socket.io').Socket} socket
 * @param {string} event
 * @param {Function} fn
 * @param {{tagger?: {tagFor: Function}}} [options]
 * @returns {*} Lo que devuelva fn
 */
function runInSocketContext(socket, event, fn, { tagger = getDeviceTagger() } = {}) {
    return runWithSocketContext(event, socketLogContext(socket, tagger), fn);
}

module.exports = { observeSocket, runInSocketContext };
