/**
 * @fileoverview Velocidad que ven los usuarios. El navegador manda al salir de la página una nota por
 * medida (public/js/core/page-speed.js) y el administrador lee el resumen en «Salud del servidor».
 * Ver docs/PERFORMANCE.md.
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const Joi = require('joi');
const { authenticateAdmin, authorizeAdmin } = require('../middlewares/auth');
const { validateBody, validateQuery } = require('../validation/middleware');
const { parseDeviceProfile } = require('../infrastructure/observability/device-profile');
const { getPageSpeedStats, PAGES, METRICS, RATINGS } = require('../infrastructure/observability/page-speed-stats');
const { buildPageSpeedReport } = require('../infrastructure/observability/page-speed-report');
const { PERIODS } = require('../infrastructure/observability/counter-store');
const logger = require('../config/logger');

const router = express.Router();

const pageSpeedReport = Joi.object({
    v: Joi.number().valid(1).required(),
    page: Joi.string().valid(...PAGES).required(),
    metrics: Joi.object()
        .pattern(Joi.string().valid(...METRICS), Joi.number().valid(...RATINGS))
        .min(1)
        .required()
}).prefs({ stripUnknown: false });
const pageSpeedQuery = Joi.object({
    period: Joi.string().valid(...PERIODS).default('24h')
});

// Alto a propósito: toda una clase o empresa sale a Internet por la misma IP
const pageSpeedLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 1000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many speed reports', code: 'PAGE_SPEED_RATE_LIMITED' }
});

/**
 * POST /api/page-speed (público)
 * Body: { v: 1, page, metrics: { lcp?: 0|1|2, … } }
 * @returns {204} · {400} informe con algo fuera de las listas
 */
router.post('/api/page-speed', pageSpeedLimiter, validateBody(pageSpeedReport), (req, res) => {
    const { page, metrics } = req.body;
    const { deviceClass } = parseDeviceProfile(req.get('user-agent'));
    for (const [metric, rating] of Object.entries(metrics)) {
        getPageSpeedStats().record(`${page}/${deviceClass}`, `${metric}_${rating}`);
    }
    res.status(204).end();
});

/**
 * GET /api/health/page-speed?period=24h|7d|30d
 * @returns {200} { success, period, pages[] } (ver buildPageSpeedReport)
 * @returns {400} periodo inválido · {401|403} sin sesión de administrador
 * @returns {503} { code: 'PAGE_SPEED_UNAVAILABLE' } si no se puede leer Redis
 */
router.get(
    '/api/health/page-speed',
    authenticateAdmin,
    authorizeAdmin,
    validateQuery(pageSpeedQuery),
    async (req, res) => {
        const { period } = req.query;
        try {
            res.json({ success: true, period, pages: buildPageSpeedReport(await getPageSpeedStats().read(period)) });
        } catch (error) {
            logger.error('Page speed report failed', { error: error.message, period });
            res.status(503).json({
                success: false,
                code: 'PAGE_SPEED_UNAVAILABLE',
                error: 'No se pudieron leer las medidas de velocidad'
            });
        }
    }
);

module.exports = router;
