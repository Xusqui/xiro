/**
 * @fileoverview Mete en un .xirogame las imágenes y audios de /uploads/ que usa el juego: cada
 * fichero se lee una vez, va a la tabla `media` en base64 y cada sitio que lo usa pasa a
 * «media:<clave>». No descarga nada de otras webs (decisión 16 del plan). Un recurso que no se
 * puede incluir conserva su ruta y se devuelve como aviso con su ubicación.
 * @module services/game-package/package-media
 */
'use strict';

const fs = require('fs');
const path = require('path');
const GP = require('../../public/js/core/game-package');
const { detectImageType } = require('../slide-package/image-type');
const { detectAudioType } = require('../audio-type');
const { uploadDir: DEFAULT_UPLOAD_DIR } = require('../../config/multer');
const logger = require('../../config/logger');

const UPLOADS_PREFIX = '/uploads/';
// Un nombre de fichero simple, sin subcarpetas, consulta ni fragmento
const LOCAL_PATH_RE = /^\/uploads\/([^/?#\\]+)$/;
const MB = 1024 * 1024;

/**
 * @returns {Error} status 413, code GAME_PACKAGE_TOO_LARGE, params.mb con el límite
 */
function packageTooLarge() {
    return Object.assign(new Error('El juego ocupa más de 100 MB con sus imágenes y audios'), {
        status: 413,
        code: 'GAME_PACKAGE_TOO_LARGE',
        params: { mb: GP.MAX_PACKAGE_BYTES / MB }
    });
}

/**
 * Lee un fichero de /uploads/ a partir de su URL relativa.
 * @param {string} url - p. ej. «/uploads/abc.png»
 * @param {Object} [options]
 * @param {string} [options.uploadDir] - Carpeta de /uploads/ (inyectable en tests)
 * @returns {Promise<Buffer|null>} Contenido, o null si la ruta no es de /uploads/ o no existe
 * @throws {Error} Si el fichero existe pero no se puede leer (permisos, E/S)
 */
async function readUploadFile(url, { uploadDir = DEFAULT_UPLOAD_DIR } = {}) {
    const match = LOCAL_PATH_RE.exec(typeof url === 'string' ? url : '');
    if (!match || match[1].startsWith('.')) return null;
    const root = path.resolve(uploadDir);
    const file = path.resolve(root, match[1]);
    if (path.dirname(file) !== root) return null;
    try {
        return await fs.promises.readFile(file);
    } catch (err) {
        if (err.code === 'ENOENT' || err.code === 'EISDIR') return null;
        throw err;
    }
}

/** Entrada de la tabla media, o el código del aviso si el fichero no se puede incluir. */
async function loadEntry(url, readUpload) {
    let buffer;
    try {
        buffer = await readUpload(url);
    } catch (err) {
        logger.warn('No se pudo leer un recurso al exportar un juego', { url, error: err.message });
        return { code: 'media_unreadable' };
    }
    if (!Buffer.isBuffer(buffer)) return { code: 'media_unreadable' };
    const mime = detectImageType(buffer) || detectAudioType(buffer);
    if (!mime) return { code: 'media_unsupported' };
    return { entry: { mime, data: buffer.toString('base64') } };
}

/** Rutas de /uploads/ distintas, en el orden en que aparecen. */
function distinctUploads(pkg) {
    const values = GP.listMediaSites(pkg).map(site => site.value);
    return [...new Set(values.filter(value => value.startsWith(UPLOADS_PREFIX)))];
}

/** Lee los ficheros uno a uno para poder parar en cuanto se pasa del límite. */
async function collectMedia(urls, readUpload, maxBytes) {
    const media = {};
    const keyByUrl = new Map();
    const failures = new Map();
    let total = 0;
    for (const url of urls) {
        const result = await loadEntry(url, readUpload);
        if (result.code) {
            failures.set(url, result.code);
            continue;
        }
        total += result.entry.data.length;
        if (total > maxBytes) throw packageTooLarge();
        const key = `m${keyByUrl.size + 1}`;
        media[key] = result.entry;
        keyByUrl.set(url, key);
    }
    return { media, keyByUrl, failures };
}

/**
 * @param {Object} pkg - Paquete con rutas de /uploads/ (no se modifica)
 * @param {Object} [options]
 * @param {function(string): Promise<Buffer|null>} [options.readUpload] - Lector de /uploads/
 * @param {number} [options.maxBytes] - Límite de la tabla media en base64
 * @returns {Promise<{pkg: Object, warnings: Array<{code: string, value: string, where: Object}>}>}
 * @throws {Error} GAME_PACKAGE_TOO_LARGE (413) si los recursos pasan del límite
 */
async function bundleMedia(pkg, { readUpload = readUploadFile, maxBytes = GP.MAX_PACKAGE_BYTES } = {}) {
    const { media, keyByUrl, failures } = await collectMedia(distinctUploads(pkg), readUpload, maxBytes);
    const warnings = [];
    const mapped = GP.mapMedia(pkg, (value, where) => {
        if (keyByUrl.has(value)) return GP.mediaRef(keyByUrl.get(value));
        warnings.push({ code: failures.get(value) || 'external_media', value, where });
        return value;
    });
    mapped.media = media;
    return { pkg: mapped, warnings };
}

module.exports = { bundleMedia, readUploadFile, packageTooLarge };
