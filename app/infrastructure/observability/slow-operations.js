/**
 * @fileoverview Avisos en el log de peticiones HTTP y consultas SQL lentas. La línea lleva el traceId
 * de la petición (lo añade el logger), así se ve qué consulta frenó qué página.
 * Nunca se escriben URLs reales ni valores de los parámetros: solo el patrón de ruta y el SQL con $1, $2…
 * @module infrastructure/observability/slow-operations
 */

const logger = require('../../config/logger');

/** A partir de medio segundo la espera se nota. */
const SLOW_OPERATION_MS = 500;
const MAX_LOGGED_SQL_LENGTH = 300;

/**
 * Empieza a medir una petición. La función devuelta se llama al terminar la respuesta.
 * @returns {(request: {method: string, route: string, statusCode: number}) => void}
 */
function startRequestWatch() {
    const startedAt = performance.now();
    return request => {
        const durationMs = Math.round(performance.now() - startedAt);
        if (durationMs >= SLOW_OPERATION_MS) logger.warn('Petición lenta', { ...request, durationMs });
    };
}

/**
 * Ejecuta una consulta y avisa si tarda, acabe bien o mal.
 * @param {string} sql - Texto de la consulta, sin valores
 * @param {() => Promise<T>} runQuery
 * @returns {Promise<T>} Lo que devuelva la consulta; su error se propaga
 * @template T
 */
async function watchQuery(sql, runQuery) {
    const startedAt = performance.now();
    try {
        return await runQuery();
    } finally {
        const durationMs = Math.round(performance.now() - startedAt);
        if (durationMs >= SLOW_OPERATION_MS) {
            const sqlInOneLine = sql.replace(/\s+/g, ' ').trim().slice(0, MAX_LOGGED_SQL_LENGTH);
            logger.warn('Consulta lenta', { sql: sqlInOneLine, durationMs });
        }
    }
}

module.exports = { startRequestWatch, watchQuery };
