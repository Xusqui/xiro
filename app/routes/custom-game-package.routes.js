/**
 * @fileoverview Exportar e importar un juego personalizado completo como .xirogame
 * (services/game-package/*.service.js). Formato: docs/CUSTOM_GAME_PACKAGE.md. Un juego con contraseña
 * de lanzamiento sin liberar se exporta cifrado con ella (POST con la contraseña) y al importarlo hay
 * que darla; la copia queda con la misma contraseña y fecha.
 */
'use strict';

const express = require('express');
const multer = require('multer');
const { authenticateAdmin } = require('../middlewares/auth');
const { schemas, validateBody, validateParams } = require('../validation');
const { packageExportPasswordSchema } = require('../validation/launch-protection');
const { exportGamePackage } = require('../services/game-package/export.service');
const { importGamePackage } = require('../services/game-package/import.service');
const launchProtectionService = require('../services/db/launch-protection.service');
const { encryptPackage, decryptPackage, isEncryptedPackage } = require('../services/launch-protection/package-cipher');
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

/** Archivo subido: si viene cifrado (contraseña de lanzamiento), lo abre con la contraseña del formulario. */
async function openUploadedPackage(buffer, password) {
    let parsed;
    try {
        parsed = JSON.parse(buffer.toString('utf8'));
    } catch (_err) {
        // No es JSON: lo rechaza importGamePackage con su propio código
        return { buffer, launchProtection: null };
    }
    if (!isEncryptedPackage(parsed)) return { buffer, launchProtection: null };
    if (typeof password !== 'string' || password === '') {
        const err = new Error('Este archivo tiene contraseña: hace falta para importarlo');
        err.status = 422;
        err.code = 'GAME_PACKAGE_PASSWORD_REQUIRED';
        throw err;
    }
    const { payloadText, releasedAt } = await decryptPackage(parsed, { kind: 'custom_game', password });
    return { buffer: Buffer.from(payloadText, 'utf8'), launchProtection: { password, releasedAt } };
}

/**
 * POST /api/custom-games/import (multipart: «file» y, si el archivo está cifrado, «password»)
 * Crea el juego (y su banco si tiene preguntas) a nombre de quien importa. Todo o nada.
 * 201 con { gameId, gameName, pin, bankId, bankName, bankPin, items, questions }.
 * Errores: 400 GAME_PACKAGE_NO_FILE, GAME_PACKAGE_INVALID o ENCRYPTED_PACKAGE_INVALID, 403
 * PACKAGE_PASSWORD_INVALID, 413 GAME_PACKAGE_TOO_LARGE, 422 GAME_PACKAGE_PASSWORD_REQUIRED,
 * GAME_PACKAGE_TOO_NEW o GAME_PACKAGE_REJECTED (params.errors con su ubicación, params.total).
 */
router.post('/api/custom-games/import', authenticateAdmin, receivePackage, async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No se ha recibido ningún archivo', code: 'GAME_PACKAGE_NO_FILE' });
        }
        const owner = { role: req.user?.role, userId: req.user?.userId };
        const opened = await openUploadedPackage(req.file.buffer, req.body?.password);
        const options = opened.launchProtection ? { owner, launchProtection: opened.launchProtection } : { owner };
        return res.status(201).json(await importGamePackage(opened.buffer, options));
    } catch (err) {
        return handleRouteError(err, res);
    }
});

function sendPackage(res, { fileName, body, warnings }) {
    res.set({
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
        'X-Xiro-Export-Warnings': String(warnings.length)
    });
    res.send(body);
}

function exportActorUserId(req) {
    return req.user?.role === 'editor' ? req.user?.userId : null;
}

/**
 * GET /api/custom-games/:id/export
 * Descarga el juego como adjunto. Un editor solo exporta sus juegos; el admin, todos.
 * Cabecera X-Xiro-Export-Warnings: número de recursos que no se pudieron incluir (detalle en el
 * campo `warnings` del archivo).
 * Errores: 400 id no válido, 403 OWNER_FORBIDDEN, 404 GAME_NOT_FOUND, 409 GAME_PACKAGE_PASSWORD_REQUIRED
 * (contraseña de lanzamiento sin liberar: usar el POST), 413 GAME_PACKAGE_TOO_LARGE.
 */
router.get('/api/custom-games/:id/export', authenticateAdmin, validateParams(schemas.dbIdParams), async (req, res) => {
    try {
        const gameId = Number(req.params.id);
        if (await launchProtectionService.isResourceLaunchProtected('custom_game', gameId)) {
            return res.status(409).json({
                error: 'Este juego tiene contraseña de lanzamiento: hace falta para exportarlo',
                code: 'GAME_PACKAGE_PASSWORD_REQUIRED'
            });
        }
        return sendPackage(res, await exportGamePackage(gameId, { actorUserId: exportActorUserId(req) }));
    } catch (err) {
        return handleRouteError(err, res);
    }
});

/**
 * POST /api/custom-games/:id/export { password }
 * Como el GET; si el juego tiene contraseña de lanzamiento sin liberar, el archivo sale cifrado con
 * ella. Errores: los del GET y 403 LAUNCH_PASSWORD_INVALID.
 */
router.post(
    '/api/custom-games/:id/export',
    authenticateAdmin,
    validateParams(schemas.dbIdParams),
    validateBody(packageExportPasswordSchema),
    async (req, res) => {
        try {
            const gameId = Number(req.params.id);
            const password = req.body.password || '';
            const isProtected = await launchProtectionService.isResourceLaunchProtected('custom_game', gameId);
            if (isProtected && !(await launchProtectionService.verifyLaunchPassword('custom_game', gameId, password))) {
                return res.status(403).json({ error: 'Contraseña incorrecta', code: 'LAUNCH_PASSWORD_INVALID' });
            }
            const exported = await exportGamePackage(gameId, { actorUserId: exportActorUserId(req) });
            if (!isProtected) return sendPackage(res, exported);
            const status = await launchProtectionService.getLaunchProtectionStatus('custom_game', gameId);
            const envelope = await encryptPackage({
                kind: 'custom_game',
                payloadText: exported.body,
                password,
                releasedAt: status.releasedAt
            });
            return sendPackage(res, { ...exported, body: JSON.stringify(envelope, null, 2) });
        } catch (err) {
            return handleRouteError(err, res);
        }
    }
);

module.exports = router;
