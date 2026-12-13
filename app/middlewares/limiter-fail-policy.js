/**
 * @fileoverview Qué hacen los límites sensibles si Redis no responde: rechazar (fail-closed) o contar en memoria.
 */

'use strict';

function parseBooleanFlag(value) {
    const explicit = String(value || '')
        .trim()
        .toLowerCase();
    if (explicit === 'true') return true;
    if (explicit === 'false') return false;
    return null;
}

/**
 * Indica si un límite debe rechazar las peticiones cuando Redis no está disponible.
 * @param {string} envVarName - Variable propia del límite; manda sobre SENSITIVE_LIMITERS_FAIL_CLOSED
 * @returns {boolean} Sin ninguna variable definida, true solo en producción
 */
function shouldFailClosedLimiter(envVarName) {
    const explicit = parseBooleanFlag(process.env[envVarName]);
    if (explicit !== null) return explicit;

    const global = parseBooleanFlag(process.env.SENSITIVE_LIMITERS_FAIL_CLOSED);
    if (global !== null) return global;

    return process.env.NODE_ENV === 'production';
}

module.exports = { shouldFailClosedLimiter };
