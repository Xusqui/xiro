/**
 * @fileoverview Sirve, en las URL de siempre (/images/logo.svg y /images/minilogo.svg), el
 * dibujo de la edición elegida en Configuración → Interfaz. assetVersioning.js usa
 * editionFileFor() para que el ?v= sea el del dibujo que se entrega. Ver docs/LOGO_EDITIONS.md.
 */
const path = require('path');
const uiSettings = require('../config/ui-settings');
const invalidationBus = require('../services/cache-invalidation-bus');
const logoEditions = require('../public/js/core/logo-editions.js');

const IMAGES_DIR = path.join(__dirname, '..', 'public', 'images');
const EDITIONS_DIR = path.join(IMAGES_DIR, 'logo-editions');
const LOGO_FILES = new Set(['logo.svg', 'minilogo.svg']);
// Con la carpeta de una edición, su dibujo aunque no sea la elegida: la vista previa del panel
const LOGO_PATH_REGEX = /^\/images\/(?:logo-editions\/([a-z0-9-]+)\/)?((?:mini)?logo\.svg)$/;
// El ajuste vive en un fichero: se relee como mucho una vez por segundo, igual que las versiones de los módulos.
// Al guardarlo se olvida al momento en todos los workers; el plazo queda por si Redis no responde.
const EDITION_TTL_MS = 1000;
const ONE_YEAR_IMMUTABLE = 'public, max-age=31536000, immutable';

let savedEdition = null; // { id, at }

function currentEdition() {
    if (!savedEdition || Date.now() - savedEdition.at >= EDITION_TTL_MS) {
        savedEdition = { id: logoEditions.normalize(uiSettings.get('logoEdition')), at: Date.now() };
    }
    return savedEdition.id;
}

/** Olvida la edición leída: en este worker con invalidateLocal(), en todos con invalidate(). */
const logoEditionCache = {
    invalidate() {
        this.invalidateLocal();
        invalidationBus.broadcast('logoEdition', 'invalidate');
    },
    invalidateLocal() {
        savedEdition = null;
    }
};

invalidationBus.registerCache('logoEdition', logoEditionCache, ['invalidate']);

/**
 * @param {string} absPath - Ruta absoluta de un fichero de public/
 * @returns {string} La del dibujo de la edición elegida si es uno de los logos; si no, la misma
 */
function editionFileFor(absPath) {
    const fileName = path.basename(absPath);
    const isLogo = path.dirname(absPath) === IMAGES_DIR && LOGO_FILES.has(fileName);
    return isLogo ? drawingPath(fileName, currentEdition()) : absPath;
}

function drawingPath(fileName, editionId) {
    return path.join(EDITIONS_DIR, editionId, fileName);
}

/**
 * Un año de caché solo si el ?v= pedido es el del dibujo que se entrega: así una URL antigua
 * nunca se queda guardada con otra edición.
 * @param {(assetPath: string) => (string|null)} versionOf - Hash actual de un asset
 * @returns {import('express').RequestHandler}
 */
function createLogoEditionMiddleware(versionOf) {
    return function logoEditionMiddleware(req, res, next) {
        const match = ['GET', 'HEAD'].includes(req.method) && LOGO_PATH_REGEX.exec(req.path);
        if (!match) return next();
        const [, previewEdition, fileName] = match;
        if (previewEdition && !logoEditions.isKnown(previewEdition)) return next();
        const isCurrentVersion = !previewEdition && Boolean(req.query.v) && req.query.v === versionOf(req.path);
        res.setHeader('Cache-Control', isCurrentVersion ? ONE_YEAR_IMMUTABLE : 'no-cache');
        return res.sendFile(drawingPath(fileName, previewEdition || currentEdition()), { cacheControl: false }, error => {
            if (error && !res.headersSent) next(error);
        });
    };
}

module.exports = { currentEdition, editionFileFor, createLogoEditionMiddleware, logoEditionCache };
