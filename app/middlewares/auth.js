/**
 * @fileoverview Middlewares de autenticación y autorización JWT
 */

const { authenticatePanelToken } = require('../services/auth/panel-session');

/**
 * Extrae el JWT del encabezado de la cookie (sin cookie-parser).
 * @param {string} cookieHeader - Valor del header Cookie
 * @returns {string|null}
 */
function parseCookieToken(cookieHeader) {
    const match = (cookieHeader || '').match(/(?:^|;\s*)adminToken=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Middleware de autenticación JWT para rutas admin.
 * Acepta el token desde la cookie HttpOnly (prioridad) o el header Authorization.
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 * @param {Function} next - Next middleware
 */
async function authenticateAdmin(req, res, next) {
    const cookieToken = parseCookieToken(req.headers.cookie);
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    const token = cookieToken || bearerToken;

    if (!token) {
        const err = new Error('Token de autenticación requerido');
        err.status = 401;
        err.code = 'NO_TOKEN';
        return next(err);
    }

    try {
        req.user = await authenticatePanelToken(token);
    } catch (sessionError) {
        return next(sessionError);
    }
    return next();
}

/**
 * Middleware de autorización por rol (solo admin)
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 * @param {Function} next - Next middleware
 */
function authorizeAdmin(req, res, next) {
    if (req.user.role !== 'admin') {
        const err = new Error('No tienes permisos para realizar esta acción');
        err.status = 403;
        err.code = 'FORBIDDEN';
        return next(err);
    }
    next();
}

module.exports = {
    authenticateAdmin,
    authorizeAdmin
};
