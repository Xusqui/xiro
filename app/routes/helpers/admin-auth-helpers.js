/**
 * @fileoverview Utilidades compartidas por las rutas de autenticación y cuenta del panel de administración:
 * token de sesión, opciones de la cookie de sesión y URL pública para los enlaces de email.
 */

const { SERVER_HOST } = require('../../config/constants');
const logger = require('../../config/logger');
const { buildPanelToken } = require('../../services/auth/panel-session');

/**
 * Opciones estándar para la cookie de sesión admin (HttpOnly, Secure en prod).
 */
function buildCookieOptions() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 12 * 60 * 60 * 1000 // 12 h
    };
}

/**
 * Abre la sesión del panel: firma el token y lo deja en la cookie.
 * @param {import("express").Response} res - Respuesta
 * @param {{id: number, username: string, role: string, password_hash: string}} user - Usuario
 * @returns {string} Token, para los clientes que lo mandan en la cabecera Authorization o por socket
 */
function openPanelSession(res, user) {
    const token = buildPanelToken(user);
    res.cookie('adminToken', token, buildCookieOptions());
    return token;
}

/**
 * URL pública base para los enlaces de los correos: primer valor de PUBLIC_BASE_URL o SERVER_HOST. Si no es válida lo
 * registra y usa https://xiro.pro.
 * @returns {string} Origen
 */
function resolvePublicBaseUrl() {
    // Si llega una lista separada por comas (estilo CORS_ORIGIN), usar la primera
    const rawBaseUrl = String(process.env.PUBLIC_BASE_URL || SERVER_HOST || '')
        .split(',')[0]
        .trim();
    const fallbackBaseUrl = 'https://xiro.pro';
    const withProtocol = /^https?:\/\//i.test(rawBaseUrl) ? rawBaseUrl : `https://${rawBaseUrl || 'xiro.pro'}`;

    try {
        const parsedUrl = new URL(withProtocol);
        if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
            throw new Error('Invalid protocol');
        }
        return parsedUrl.origin;
    } catch (_error) {
        logger.warn('Invalid PUBLIC_BASE_URL/SERVER_HOST configuration. Using fallback URL.', {
            fallbackBaseUrl
        });
        return fallbackBaseUrl;
    }
}

/**
 * Responde un error de las rutas del panel con la forma común { success: false, error, code }.
 * @param {import("express").Response} res - Respuesta
 * @param {number} status - Código HTTP
 * @param {string} error - Mensaje
 * @param {string} code - Código de error
 * @returns {import("express").Response}
 */
function sendFailure(res, status, error, code) {
    return res.status(status).json({ success: false, error, code });
}

module.exports = { openPanelSession, buildCookieOptions, resolvePublicBaseUrl, sendFailure };
