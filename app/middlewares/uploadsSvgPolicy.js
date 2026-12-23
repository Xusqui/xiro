/**
 * @fileoverview Cómo se sirve /uploads/. Solo salen ficheros multimedia: un .js o un .html se ejecutaría en el
 * origen de XiRo. Los SVG (subidos o importados en diapositivas libres) llevan además una CSP
 * de sandbox: aunque alguien abra el fichero directamente, no ejecuta scripts ni carga nada externo.
 * Como <img> o fondo CSS no cambia nada (ahí el navegador ya no ejecuta scripts del SVG).
 * Sustituye la CSP general de Helmet solo para esas respuestas.
 */
'use strict';

const path = require('path');

const SVG_CSP = 'default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; sandbox';
const UPLOADS_PREFIX = '/uploads/';
// Sin extensión se sirve como octet-stream, que con nosniff no se ejecuta: hay imágenes antiguas así
const SERVED_EXTENSIONS = new Set([
    '',
    '.jpg', '.jpeg', '.jpe', '.jfif', '.png', '.gif', '.webp', '.svg', '.avif', '.bmp', '.ico',
    '.mp3', '.wav', '.ogg', '.oga', '.webm', '.m4a', '.aac', '.opus', '.flac',
    '.mp4', '.m4v', '.mov', '.ogv'
]);

/**
 * Ruta como la resuelve express.static: decodificada (%2e, %67, %2F...) y sin barras repetidas; null si no se puede
 * decodificar.
 */
function resolvedPath(rawPath) {
    try {
        return path.posix.normalize(decodeURIComponent(rawPath));
    } catch (_err) {
        return null;
    }
}

/** Extensión en minúsculas del fichero de /uploads/ que se pide, o null si la ruta es de otro sitio. */
function uploadExtension(req) {
    const requestedPath = resolvedPath(req.path || '');
    if (!requestedPath || !requestedPath.toLowerCase().startsWith(UPLOADS_PREFIX)) return null;
    return path.posix.extname(requestedPath).toLowerCase();
}

/**
 * Responde 404 a lo que no sea multimedia en /uploads/. Va delante de cualquier middleware que sirva ficheros.
 * @param {import("express").Request} req - Petición
 * @param {import("express").Response} res - Respuesta
 * @param {import("express").NextFunction} next - Siguiente middleware
 * @returns {void}
 */
function uploadsExtensionGuard(req, res, next) {
    const extension = uploadExtension(req);
    if (extension !== null && !SERVED_EXTENSIONS.has(extension)) {
        res.status(404).end();
        return;
    }
    next();
}

/**
 * Añade a los SVG subidos una CSP restrictiva, para que no ejecuten scripts al abrirlos directamente.
 * @param {import("express").Request} req - Petición
 * @param {import("express").Response} res - Respuesta
 * @param {import("express").NextFunction} next - Siguiente middleware
 * @returns {void}
 */
function uploadsSvgPolicy(req, res, next) {
    if (uploadExtension(req) === '.svg') res.setHeader('Content-Security-Policy', SVG_CSP);
    next();
}

module.exports = { uploadsExtensionGuard, uploadsSvgPolicy, SVG_CSP };
