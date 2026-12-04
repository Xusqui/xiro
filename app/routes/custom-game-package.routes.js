/**
 * @fileoverview Exportar un juego personalizado completo como .xirogame
 * (services/game-package/export.service.js). Formato: docs/CUSTOM_GAME_PACKAGE.md.
 */
'use strict';

const express = require('express');
const multer = require('multer');
const { authenticateAdmin } = require('../middlewares/auth');
const { schemas, validateParams } = require('../validation');
const { exportGamePackage } = require('../services/game-package/export.service');
const { importGamePackage } = require('../services/game-package/import.service');
const { MAX_PACKAGE_BYTES } = require('../public/js/core/game-package');
const { handleRouteError } = require('./helpers/RouteErrorHandler');

const router = express.Router();
const MAX_PACKAGE_MB = MAX_PACKAGE_BYTES / 1024 / 1024;

// En memoria: el archivo se valida entero antes de escribir nada (todo o nada)
const uploadPackage = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PACKAGE_BYTES, files: 1 }
});

/** Recibe el archivo y traduce los errores de multer a códigos estables. */
function receivePackage(req, res, next) {
    uploadPackage.single('file')(req, res, err => {
        if (!err) return next();
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
                error: `El archivo pasa de ${MAX_PACKAGE_MB} MB`,
                code: 'GAME_PACKAGE_TOO_LARGE',
                params: { mb: MAX_PACKAGE_MB }
            });
        }
        return res.status(400).json({ error: 'No se pudo leer el archivo', code: 'GAME_PACKAGE_INVALID' });
    });
}

/**
 * POST /api/custom-games/import (multipart, campo «file»)
 * Crea el juego (y su banco si tiene preguntas) a nombre de quien importa. Todo o nada.
 * 201 con { gameId, gameName, pin, bankId, bankName, bankPin, items, questions }.
 * Errores: 400 GAME_PACKAGE_NO_FILE o GAME_PACKAGE_INVALID, 413 GAME_PACKAGE_TOO_LARGE,
 * 422 GAME_PACKAGE_TOO_NEW o GAME_PACKAGE_REJECTED (params.errors con su ubicación, params.total).
 */
router.post('/api/custom-games/import', authenticateAdmin, receivePackage, async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No se ha recibido ningún archivo', code: 'GAME_PACKAGE_NO_FILE' });
        }
        const owner = { role: req.user?.role, userId: req.user?.userId };
        res.status(201).json(await importGamePackage(req.file.buffer, { owner }));
    } catch (err) {
        handleRouteError(err, res);
    }
});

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
