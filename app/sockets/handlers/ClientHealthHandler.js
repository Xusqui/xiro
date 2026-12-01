/**
 * @fileoverview Socket 'client-health': informe de rendimiento que manda el móvil cada 30 s en
 * momentos tranquilos (public/js/core/client-health-reporter.js). Se suma por tipo de
 * dispositivo en device-stats (en memoria; vuelca a Redis aparte). Ver docs/DEVICE_LOGS.md.
 *
 * Se confirma antes de nada: el móvil mide con esa confirmación la ida y vuelta, que debe
 * reflejar la red y no lo que tarde el servidor en validar.
 */

const Joi = require('joi');
const { getDeviceStats } = require('../../infrastructure/observability/device-stats');
const logger = require('../../config/logger');

// Un informe cada 30 s; se aceptan hasta uno cada 20 s por si el temporizador se adelanta.
const MIN_REPORT_GAP_MS = 20000;
const BUCKET_COUNT = 6;
const LATENCY_METRICS = ['rtt', 'ack', 'delivery', 'render'];
const TOTALS = { longTasks: 'longtask', hidden: 'hidden' };

const buckets = Joi.array().items(Joi.number().integer().min(0).max(10000)).length(BUCKET_COUNT);
const totals = Joi.object({
    count: Joi.number().integer().min(0).max(100000).required(),
    ms: Joi.number()
        .integer()
        .min(0)
        .max(24 * 3600 * 1000)
        .required()
});
const reportSchema = Joi.object({
    v: Joi.number().valid(1).required(),
    ...Object.fromEntries(LATENCY_METRICS.map(metric => [metric, buckets])),
    longTasks: totals,
    hidden: totals
}).required();

/** Pares [contador, cantidad] de un informe ya validado. Los tramos a 0 no se cuentan. */
function counterIncrements(report) {
    const increments = [['health_reports', 1]];
    for (const metric of LATENCY_METRICS) {
        (report[metric] || []).forEach((count, index) => {
            if (count > 0) increments.push([`${metric}_${index}`, count]);
        });
    }
    for (const [field, prefix] of Object.entries(TOTALS)) {
        if (!report[field]) continue;
        increments.push([`${prefix}_count`, report[field].count], [`${prefix}_ms`, report[field].ms]);
    }
    return increments.filter(([, amount]) => amount > 0);
}

/**
 * Registra 'client-health' en un socket.
 * @param {import('socket.io').Socket} socket
 * @param {{stats?: {record: Function}, now?: function(): number}} [deps]
 */
function registerClientHealthEvents(socket, { stats = getDeviceStats(), now = Date.now } = {}) {
    let lastAcceptedAt = -Infinity;
    socket.on('client-health', (report, ack) => {
        if (typeof ack === 'function') ack();
        const dev = socket.data && socket.data.deviceLabel;
        if (!dev || now() - lastAcceptedAt < MIN_REPORT_GAP_MS) return;
        const { error, value } = reportSchema.validate(report, { convert: false });
        if (error) {
            logger.debug('client-health report rejected', { reason: error.message });
            return;
        }
        lastAcceptedAt = now();
        for (const [counter, amount] of counterIncrements(value)) stats.record(dev, counter, amount);
    });
}

module.exports = { registerClientHealthEvents };
