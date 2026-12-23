/**
 * @fileoverview Tipo y extensión de los ficheros subidos a /uploads. Salen de los bytes, nunca del nombre ni del
 * MIME que declara el cliente: un .js o un .html guardado ahí se ejecutaría en el origen de XiRo, con la sesión de
 * quien lo abriera, porque la CSP admite los scripts del propio servidor.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const logger = require('../config/logger');
const { detectImageType } = require('../services/slide-package/image-type');
const { detectAudioType } = require('../services/audio-type');

const EXTENSION_BY_TYPE = Object.freeze({
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'image/svg+xml': '.svg',
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/wav': '.wav',
    'audio/ogg': '.ogg',
    'audio/webm': '.webm'
});
const RASTER_IMAGE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const MEDIA_TYPES = Object.freeze([
    ...RASTER_IMAGE_TYPES,
    'image/svg+xml',
    'audio/mpeg',
    'audio/wav',
    'audio/ogg',
    'audio/webm'
]);
const INVALID_TYPE_BODY = Object.freeze({
    error: 'El contenido del archivo no es de un tipo admitido aquí',
    code: 'UPLOAD_TYPE_INVALID'
});
// La etiqueta <svg se busca en los primeros 4096 caracteres: 16 KB los cubren aunque ocupen 4 bytes cada uno
const HEAD_BYTES = 16 * 1024;
const SVG_DOCTYPE_RE = /<!DOCTYPE\s+svg[^>[]*(?:\[[^\]]*\]\s*)?>/i;

/**
 * Extensión con la que se guarda un tipo declarado, mientras no se miran los bytes.
 * @param {string} mimetype - Tipo que declara el cliente
 * @returns {string} Extensión con punto, o '' si el tipo no se admite
 */
function uploadExtensionFor(mimetype) {
    return Object.hasOwn(EXTENSION_BY_TYPE, mimetype) ? EXTENSION_BY_TYPE[mimetype] : '';
}

/**
 * Tipo real por los bytes, o null. Admite SVG con DOCTYPE (Illustrator lo escribe), que la importación de
 * diapositivas rechaza: aquí basta con la CSP de sandbox con la que se sirven (uploadsSvgPolicy.js).
 */
function detectUploadType(head) {
    const knownType = detectImageType(head) || detectAudioType(head);
    if (knownType) return knownType;
    return detectImageType(Buffer.from(head.toString('utf8').replace(SVG_DOCTYPE_RE, '')));
}

async function readHead(filePath) {
    const handle = await fs.promises.open(filePath, 'r');
    try {
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);
        return buffer.subarray(0, bytesRead);
    } finally {
        await handle.close();
    }
}

/**
 * Primer nombre libre de una carpeta: el pedido o, si ya existe, con un número detrás.
 * @param {string} directory - Carpeta
 * @param {string} baseName - Nombre sin extensión
 * @param {string} extension - Extensión con punto
 * @returns {string} Nombre de fichero
 */
function availableFilename(directory, baseName, extension) {
    let filename = `${baseName}${extension}`;
    for (let copyNumber = 1; fs.existsSync(path.join(directory, filename)); copyNumber++) {
        filename = `${baseName}-${copyNumber}${extension}`;
    }
    return filename;
}

/** Deja en req.file el tipo real y, si la extensión no le corresponde, renombra el fichero. */
async function applyRealType(file, realType) {
    const extension = EXTENSION_BY_TYPE[realType];
    file.mimetype = realType;
    if (path.extname(file.filename) === extension) return;

    const directory = path.dirname(file.path);
    const filename = availableFilename(directory, path.parse(file.filename).name, extension);
    const renamedPath = path.join(directory, filename);
    await fs.promises.rename(file.path, renamedPath);
    file.filename = filename;
    file.path = renamedPath;
}

async function discardFile(filePath) {
    try {
        await fs.promises.unlink(filePath);
    } catch (error) {
        logger.error('No se pudo borrar una subida rechazada', { error: error.message });
    }
}

/**
 * Middleware para después de multer (en disco): borra y rechaza con 400 lo que por sus bytes no
 * sea de un tipo admitido. Sin fichero no hace nada: ya responde la ruta.
 * @param {readonly string[]} allowedTypes - Tipos MIME admitidos (MEDIA_TYPES o RASTER_IMAGE_TYPES)
 * @param {Object} [rejectionBody] - Cuerpo de la respuesta 400, si la ruta usa otra forma
 * @returns {import('express').RequestHandler} Un fallo del disco llega a next(error)
 */
function verifyUploadedFileType(allowedTypes, rejectionBody = INVALID_TYPE_BODY) {
    return async (req, res, next) => {
        if (!req.file) return next();
        try {
            const head = await readHead(req.file.path);
            const realType = detectUploadType(head);
            if (allowedTypes.includes(realType)) {
                await applyRealType(req.file, realType);
                return next();
            }
        } catch (error) {
            await discardFile(req.file.path);
            return next(error);
        }
        await discardFile(req.file.path);
        return res.status(400).json(rejectionBody);
    };
}

module.exports = {
    verifyUploadedFileType,
    uploadExtensionFor,
    availableFilename,
    MEDIA_TYPES,
    RASTER_IMAGE_TYPES
};
