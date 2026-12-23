/**
 * @fileoverview Rutas de ajustes de interfaz de usuario
 * GET  /api/ui-settings          → devuelve ajustes (público, lectura en index.html)
 * POST /api/admin/ui-settings    → actualiza un ajuste (solo admin)
 */

'use strict';

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authenticateAdmin, authorizeAdmin } = require('../middlewares/auth');
const { verifyUploadedFileType, uploadExtensionFor, availableFilename } = require('../middlewares/uploadedFileType');
const { logoEditionCache } = require('../middlewares/logoEdition');
const uiSettings = require('../config/ui-settings');
const runtimeConfig = require('../config/runtime-config');
const logger = require('../config/logger');
const logoEditions = require('../public/js/core/logo-editions.js');

const router = express.Router();

// Multer aislado, exclusivo de esta ruta: no reutiliza config/multer.js para no tocar
// la subida de multimedia general (preguntas, portadas, etc.).
const PERSONALIZATIONS_DIR = path.join(__dirname, '../public/images/personalizations');
if (!fs.existsSync(PERSONALIZATIONS_DIR)) {
    fs.mkdirSync(PERSONALIZATIONS_DIR, { recursive: true });
}
const MAX_PERSONALIZATION_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const PERSONALIZATION_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
const PERSONALIZATION_TYPE_ERROR = 'Solo se permiten imágenes JPG, PNG, WebP o SVG';

const personalizationStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, PERSONALIZATIONS_DIR),
    filename: (req, file, cb) => {
        const baseName =
            path
                .parse(file.originalname)
                .name.replace(/[^a-zA-Z0-9_-]/g, '_')
                .slice(0, 60) || 'logo';
        // La extensión sale del tipo, nunca del nombre; verifyUploadedFileType la corrige después según los bytes
        cb(null, availableFilename(PERSONALIZATIONS_DIR, baseName, uploadExtensionFor(file.mimetype)));
    }
});

const uploadPersonalizationImage = multer({
    storage: personalizationStorage,
    fileFilter: (req, file, cb) => {
        if (PERSONALIZATION_IMAGE_TYPES.includes(file.mimetype)) return cb(null, true);
        const err = new Error(PERSONALIZATION_TYPE_ERROR);
        err.code = 'PERSONALIZATION_INVALID_TYPE';
        cb(err, false);
    },
    limits: { fileSize: MAX_PERSONALIZATION_IMAGE_BYTES }
});

// Al abrir una página la piden varios scripts casi a la vez: el navegador reutiliza la primera
// respuesta. El panel del admin la pide con no-store para ver siempre lo último guardado.
const UI_SETTINGS_CACHE_CONTROL = 'private, max-age=10';

/** Público — index.html lo consume para aplicar visibilidad */
router.get('/api/ui-settings', (req, res) => {
    const settings = uiSettings.getAll();
    // Tiempo por defecto de las preguntas nuevas en el editor de bancos (Config → Partidas)
    settings.questionTimeLimit = runtimeConfig.get('QUESTION_TIME_LIMIT');
    // Animación de fondo que toca ver, o null (logo-edition-animation.js)
    settings.logoAnimation =
        settings.logoAnimationEnabled === false ? null : logoEditions.animationOf(settings.logoEdition);
    res.setHeader('Cache-Control', UI_SETTINGS_CACHE_CONTROL);
    res.json(settings);
});

/** Admin — lista las imágenes disponibles para personalizar el frontend */
router.get('/api/admin/ui-settings/personalization-images', authenticateAdmin, authorizeAdmin, (req, res) => {
    const images = uiSettings.listPersonalizationImages().map(filename => ({
        filename,
        url: `/images/personalizations/${filename}`
    }));
    res.json({ success: true, images });
});

/** Admin — sube una nueva imagen de personalización */
router.post(
    '/api/admin/ui-settings/personalization-images',
    authenticateAdmin,
    authorizeAdmin,
    (req, res, next) => {
        uploadPersonalizationImage.single('file')(req, res, err => {
            if (err) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    return res.status(400).json({
                        success: false,
                        error: `La imagen no puede superar ${MAX_PERSONALIZATION_IMAGE_BYTES / 1024 / 1024} MB`,
                        code: 'PERSONALIZATION_IMAGE_TOO_LARGE'
                    });
                }
                if (err.code === 'PERSONALIZATION_INVALID_TYPE') {
                    return res.status(400).json({ success: false, error: err.message, code: err.code });
                }
                // Cualquier otro fallo (p.ej. permisos de disco) no se expone tal cual al
                // cliente: puede filtrar rutas absolutas del servidor.
                logger.error('Error subiendo imagen de personalización', { message: err.message, code: err.code });
                return res.status(500).json({
                    success: false,
                    error: 'Error al guardar la imagen en el servidor',
                    code: 'PERSONALIZATION_IMAGE_SAVE_FAILED'
                });
            }
            next();
        });
    },
    verifyUploadedFileType(PERSONALIZATION_IMAGE_TYPES, {
        success: false,
        error: PERSONALIZATION_TYPE_ERROR,
        code: 'PERSONALIZATION_INVALID_TYPE'
    }),
    (req, res) => {
        if (!req.file) {
            return res
                .status(400)
                .json({ success: false, error: 'No se proporcionó ningún archivo', code: 'NO_FILE_PROVIDED' });
        }
        logger.info('Imagen de personalización subida', { filename: req.file.filename });
        res.status(201).json({
            success: true,
            filename: req.file.filename,
            url: `/images/personalizations/${req.file.filename}`
        });
    }
);

/** Admin — elimina una imagen de personalización */
router.delete(
    '/api/admin/ui-settings/personalization-images/:filename',
    authenticateAdmin,
    authorizeAdmin,
    (req, res) => {
        try {
            uiSettings.deletePersonalizationImage(req.params.filename);
            logger.info('Imagen de personalización eliminada', { filename: req.params.filename });
            res.json({ success: true });
        } catch (err) {
            res.status(400).json({ success: false, error: err.message });
        }
    }
);

/**
 * Responde 500 cuando no se pudo escribir el fichero de ajustes.
 * El mensaje del error de disco lleva rutas absolutas del servidor: se registra, no se expone.
 * @param {import('express').Response} res
 * @param {string} key - Ajuste que se intentaba guardar
 * @param {Error & {code?: string}} err - Error de fs
 * @returns {import('express').Response}
 */
function respondSaveFailed(res, key, err) {
    logger.error('Error guardando ajustes de UI', { key, message: err.message, code: err.code });
    return res.status(500).json({
        success: false,
        error: 'Error al guardar los ajustes en el servidor',
        code: 'UI_SETTINGS_SAVE_FAILED'
    });
}

// Las claves de ajuste son nombres cortos fijos; un tope evita eco de cadenas enormes en errores y logs.
const UI_SETTING_KEY_MAX_LENGTH = 64;

/** Admin — actualiza un ajuste de UI */
router.post('/api/admin/ui-settings', authenticateAdmin, authorizeAdmin, (req, res) => {
    const { key, value } = req.body || {};
    if (typeof key !== 'string' || !key) {
        return res
            .status(400)
            .json({ success: false, error: 'Se requiere { key, value }', code: 'UI_SETTING_KEY_VALUE_REQUIRED' });
    }
    if (key.length > UI_SETTING_KEY_MAX_LENGTH) {
        return res.status(400).json({
            success: false,
            error: `La clave no puede superar ${UI_SETTING_KEY_MAX_LENGTH} caracteres`,
            code: 'UI_SETTING_KEY_TOO_LONG'
        });
    }
    try {
        uiSettings.set(key, value);
    } catch (err) {
        // set() solo lanza errores de validación propios, seguros de mostrar al admin
        return res.status(400).json({ success: false, error: err.message });
    }
    try {
        uiSettings.persistAll();
    } catch (err) {
        return respondSaveFailed(res, key, err);
    }
    if (key === 'logoEdition') logoEditionCache.invalidate();
    logger.info('UI setting updated', { key, value });
    res.json({ success: true });
});

module.exports = router;
