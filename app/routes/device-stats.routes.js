/**
 * @fileoverview Informe por tipo de dispositivo para el panel de salud (tarjeta
 * «Dispositivos»). Solo administradores. Datos agregados y anónimos: ver
 * docs/DEVICE_LOGS.md. Montado desde index.js.
 *
 * Se lee bajo demanda (el panel no lo pide en su refresco periódico), así que
 * no carga Redis durante las partidas.
 */

const express = require('express');
const Joi = require('joi');
const { authenticateAdmin, authorizeAdmin } = require('../middlewares/auth');
const { validateQuery } = require('../validation/middleware');
const { getDeviceStats, PERIODS } = require('../infrastructure/observability/device-stats');
const { buildDeviceReport } = require('../infrastructure/observability/device-report');
const logger = require('../config/logger');

const router = express.Router();

const deviceStatsQuery = Joi.object({
    period: Joi.string().valid(...PERIODS).default('24h')
});

/**
 * GET /api/health/devices?period=24h|7d|30d
 * @returns {200} { success, period, totals, devices[] } (ver buildDeviceReport)
 * @returns {400} periodo inválido · {401|403} sin sesión de administrador
 * @returns {503} { code: 'DEVICE_STATS_UNAVAILABLE' } si no se puede leer Redis
 */
router.get(
    '/api/health/devices',
    authenticateAdmin,
    authorizeAdmin,
    validateQuery(deviceStatsQuery),
    async (req, res) => {
        const { period } = req.query;
        try {
            const report = buildDeviceReport(await getDeviceStats().read(period));
            res.json({ success: true, period, ...report });
        } catch (error) {
            logger.error('Device stats report failed', { error: error.message, period });
            res.status(503).json({
                success: false,
                code: 'DEVICE_STATS_UNAVAILABLE',
                error: 'No se pudieron leer las estadísticas de dispositivos'
            });
        }
    }
);

module.exports = router;
