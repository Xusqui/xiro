/**
 * @fileoverview Guarda en memoria los .js y .css versionados ya comprimidos. Cada móvil que
 * entra sin caché pide unos 150 ficheros: sin esto, el servidor los reescribe y comprime de
 * nuevo para cada jugador, justo cuando entra toda la clase a la vez.
 *
 * Va delante de compression(), así que lo que captura ya está comprimido. La copia Brotli se
 * rehace después con la calidad máxima, demasiado lenta para hacerla durante la petición.
 */

const zlib = require('zlib');
const { promisify } = require('util');
const logger = require('../config/logger');
const { createByteBoundStore } = require('./compressedAssetStore');

const brotliCompress = promisify(zlib.brotliCompress);
const brotliDecompress = promisify(zlib.brotliDecompress);

const DEFAULT_MAX_BYTES = 24 * 1024 * 1024;
const VERSIONED_ASSET_REGEX = /\.(js|css)$|^\/js\/i18n\/bundles\/.+\.json$/;
const STORED_HEADERS = ['content-type', 'cache-control', 'content-encoding', 'etag'];
const MAX_QUALITY = { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: zlib.constants.BROTLI_MAX_QUALITY } };

/** Clave por codificación, ruta y versión; null si la petición no es de un fichero versionado. */
function assetKey(req) {
    const encoding = req.acceptsEncodings('br', 'gzip');
    const isVersionedAsset = req.method === 'GET' && VERSIONED_ASSET_REGEX.test(req.path) && Boolean(req.query.v);
    return encoding && isVersionedAsset ? `${encoding}:${req.path}?v=${req.query.v}` : null;
}

function sendStored(req, res, entry) {
    Object.entries(entry.headers).forEach(([name, value]) => res.setHeader(name, value));
    res.vary('Accept-Encoding');
    if (req.fresh) return res.status(304).end();
    res.setHeader('Content-Length', entry.body.length);
    return res.end(entry.body);
}

/** Copia lo que se envía al cliente y lo entrega al terminar bien la respuesta. */
function captureBody(res, onFinished) {
    const chunks = [];
    const keep = chunk => {
        if (chunk && typeof chunk !== 'function') chunks.push(Buffer.from(chunk));
    };
    ['write', 'end'].forEach(method => {
        const original = res[method];
        res[method] = function (chunk, ...rest) {
            keep(chunk);
            return original.call(this, chunk, ...rest);
        };
    });
    res.on('finish', () => onFinished(Buffer.concat(chunks)));
}

function isStorable(res) {
    return (
        res.statusCode === 200 &&
        res.locals.isCurrentAssetVersion === true &&
        Boolean(res.getHeader('content-encoding'))
    );
}

function headersToStore(res) {
    return Object.fromEntries(
        STORED_HEADERS.map(name => [name, res.getHeader(name)]).filter(([, value]) => value !== undefined)
    );
}

/**
 * @param {Object} [options]
 * @param {number} [options.maxBytes] - Memoria máxima por worker
 * @returns {{middleware: import("express").RequestHandler, whenIdle: () => Promise<void>}}
 */
function createCompressedAssetCache({ maxBytes = DEFAULT_MAX_BYTES } = {}) {
    const store = createByteBoundStore(maxBytes);
    let pendingWork = Promise.resolve();

    async function replaceWithSmallest(key, entry) {
        try {
            const body = await brotliCompress(await brotliDecompress(entry.body), MAX_QUALITY);
            if (body.length < entry.body.length) store.set(key, { ...entry, body });
        } catch (error) {
            logger.warn('No se pudo recomprimir un fichero estático; se sirve la copia normal', {
                key,
                error: error.message
            });
        }
    }

    function remember(key, res, body) {
        if (!isStorable(res)) return;
        const entry = { headers: headersToStore(res), body };
        store.set(key, entry);
        // De uno en uno: la calidad máxima no debe quitar CPU a las partidas en curso
        if (entry.headers['content-encoding'] === 'br') {
            pendingWork = pendingWork.then(() => replaceWithSmallest(key, entry));
        }
    }

    function middleware(req, res, next) {
        const key = assetKey(req);
        if (!key) return next();
        const entry = store.get(key);
        if (entry) return sendStored(req, res, entry);
        captureBody(res, body => remember(key, res, body));
        return next();
    }

    return { middleware, whenIdle: () => pendingWork };
}

module.exports = { createCompressedAssetCache };
