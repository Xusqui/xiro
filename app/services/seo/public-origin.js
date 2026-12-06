'use strict';

/**
 * @fileoverview Origen público (https://dominio) para las URL absolutas de SEO: canónico, og:url,
 * og:image, sitemap y robots.txt. Usa la «URL pública del servidor» (PUBLIC_BASE_URL, Configuración →
 * Licencia); si está vacía, el dominio desde el que se pide, igual que los enlaces de los correos.
 */

const runtimeConfig = require('../../config/runtime-config');

const FALLBACK_ORIGIN = 'https://xiro.pro';
const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/i;
// Red local: ahí se respeta el protocolo de la petición (HTTP en la LAN debe seguir funcionando)
const LOCAL_HOST_PATTERN = /^(localhost|\d{1,3}(\.\d{1,3}){3}|[a-z0-9.-]+\.local)(:\d+)?$/i;

/**
 * @param {string} value - URL candidata
 * @returns {string|null} Su origen (sin barra final) o null si no es http(s)
 */
function toOrigin(value) {
    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) ? url.origin : null;
    } catch (_error) {
        return null;
    }
}

/**
 * @param {import('express').Request} req - Petición
 * @returns {string} Origen público, p. ej. https://xiro.pro
 */
function resolvePublicOrigin(req) {
    const configured = toOrigin(String(runtimeConfig.get('PUBLIC_BASE_URL') || '').trim());
    if (configured) return configured;
    const host = String(req.get('host') || '');
    if (!HOST_PATTERN.test(host)) return FALLBACK_ORIGIN;
    // Un dominio público va con https aunque el proxy no envíe X-Forwarded-Proto (como los correos)
    const isLocal = LOCAL_HOST_PATTERN.test(host);
    const protocol = req.protocol === 'https' || !isLocal ? 'https' : 'http';
    return `${protocol}://${host.toLowerCase()}`;
}

module.exports = { resolvePublicOrigin };
