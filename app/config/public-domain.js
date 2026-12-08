/**
 * @fileoverview Dirección pública de XiRo! a partir de una sola variable, XIRO_DOMAIN.
 * Evita escribir el mismo dominio en SERVER_HOST, CORS_ORIGIN y ALLOWED_ORIGINS
 * (si no coinciden, el navegador bloquea las peticiones por CORS).
 */
'use strict';

// host[:puerto], sin esquema ni ruta: letras, dígitos, puntos y guiones
const HOST_PATTERN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/;

/**
 * Normaliza el dominio tal como lo escribe una persona (con o sin https://, barra final, mayúsculas).
 * @param {string|undefined} written - Valor de XIRO_DOMAIN
 * @returns {string|null} host[:puerto] en minúsculas, o null si no es válido
 */
function normalizeDomain(written) {
    const host = String(written || '')
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/+$/, '');
    return HOST_PATTERN.test(host) ? host : null;
}

/**
 * Variables de dirección pública que faltan y se pueden deducir de XIRO_DOMAIN.
 * Las ya escritas (no vacías) se respetan siempre.
 * @param {Object<string, string|undefined>} env - Variables de entorno
 * @returns {Object<string, string>} Solo las variables que hay que rellenar
 */
function deriveOriginDefaults(env) {
    const host = normalizeDomain(env.XIRO_DOMAIN);
    if (!host) return {};

    const origin = `https://${host}`;
    const candidates = { SERVER_HOST: host, CORS_ORIGIN: origin, ALLOWED_ORIGINS: origin };
    const missing = {};
    for (const [name, value] of Object.entries(candidates)) {
        if (!env[name]) missing[name] = value;
    }
    return missing;
}

module.exports = { deriveOriginDefaults };
