/**
 * @fileoverview Middleware para registrar métricas HTTP
 */

const metrics = require('../state/metrics');
const { httpRequestDuration } = require('../infrastructure/observability/metrics-registry');
const { startRequestWatch } = require('../infrastructure/observability/slow-operations');

/**
 * Etiqueta de ruta con cardinalidad acotada: el patrón Express (`/api/games/:pin`),
 * nunca la URL real. Lo que no pasó por un router es estático o no encontrado.
 * @param {Object} req
 * @param {number} statusCode
 * @returns {string}
 */
function routeLabel(req, statusCode) {
    if (req.route?.path) return `${req.baseUrl || ''}${req.route.path}`;
    return statusCode === 404 ? 'not_found' : 'static';
}

/**
 * Middleware que incrementa el contador de requests, mide su duración y avisa de las lentas.
 * Los estáticos no avisan: lo que tardan depende de la red de quien los descarga.
 */
function metricsMiddleware(req, res, next) {
    metrics.incrementHttpRequest();
    const end = httpRequestDuration.startTimer();
    const warnIfSlow = startRequestWatch();
    res.on('finish', () => {
        const route = routeLabel(req, res.statusCode);
        end({ method: req.method, route, status_code: String(res.statusCode) });
        if (req.route) warnIfSlow({ method: req.method, route, statusCode: res.statusCode });
    });
    next();
}

module.exports = metricsMiddleware;
module.exports.routeLabel = routeLabel;
