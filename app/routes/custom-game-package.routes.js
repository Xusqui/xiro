/**
 * @fileoverview Exportar un juego personalizado completo como .xirogame
 * (services/game-package/export.service.js). Formato: docs/CUSTOM_GAME_PACKAGE.md.
 */
'use strict';

const express = require('express');
const { authenticateAdmin } = require('../middlewares/auth');
const { schemas, validateParams } = require('../validation');
const { exportGamePackage } = require('../services/game-package/export.service');
const { handleRouteError } = require('./helpers/RouteErrorHandler');

const router = express.Router();

/**
 * GET /api/custom-games/:id/export
 * Descarga el juego como adjunto. Un editor solo exporta sus juegos; el admin, todos.
 * Cabecera X-Xiro-Export-Warnings: número de recursos que no se pudieron incluir (detalle en el
 * campo `warnings` del archivo).
 * Errores: 400 id no válido, 403 OWNER_FORBIDDEN, 404 GAME_NOT_FOUND, 413 GAME_PACKAGE_TOO_LARGE.
 */
router.get('/api/custom-games/:id/export', authenticateAdmin, validateParams(schemas.dbIdParams), async (req, res) => {
    try {
        const actorUserId = req.user?.role === 'editor' ? req.user?.userId : null;
        const { fileName, body, warnings } = await exportGamePackage(Number(req.params.id), { actorUserId });
        res.set({
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
            'X-Xiro-Export-Warnings': String(warnings.length)
        });
        res.send(body);
    } catch (err) {
        handleRouteError(err, res);
    }
});

module.exports = router;
