/**
 * @fileoverview Cabecera Cache-Control de cada fichero que sirve express.static.
 */

const ONE_YEAR_IMMUTABLE = 'public, max-age=31536000, immutable';
// Las fuentes no llevan versión en la URL: un mes, y después se usa la copia mientras se comprueba
const ONE_MONTH_THEN_REVALIDATE = 'public, max-age=2592000, stale-while-revalidate=31536000';

// Hash de contenido que pone assetVersioning (las versiones escritas a mano son fechas)
const CONTENT_HASH_REGEX = /^[a-f0-9]{10}$/;
// Nombres que nunca se reescriben: multer pone base-<milisegundos>-<aleatorio> e image-store, el hash
const UNIQUE_UPLOAD_REGEX = /[\\/]uploads[\\/].*-(\d{13}-\d+|[a-f0-9]{32})\.\w+$/;

/**
 * @param {string} filePath - Ruta del fichero servido
 * @param {string} [requestedVersion] - Valor de ?v= en la petición
 * @returns {string|null} Cabecera, o null para dejar la de por defecto
 */
function staticCacheControl(filePath, requestedVersion) {
    if (filePath.endsWith('.html')) return 'no-cache';
    if (/\.(js|css)$/.test(filePath)) return ONE_YEAR_IMMUTABLE;
    if (filePath.endsWith('.svg') && CONTENT_HASH_REGEX.test(requestedVersion || '')) return ONE_YEAR_IMMUTABLE;
    if (filePath.endsWith('.woff2')) return ONE_MONTH_THEN_REVALIDATE;
    return UNIQUE_UPLOAD_REGEX.test(filePath) ? ONE_YEAR_IMMUTABLE : null;
}

module.exports = { staticCacheControl };
