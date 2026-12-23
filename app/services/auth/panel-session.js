/**
 * @fileoverview Sesión del panel (JWT), común a HTTP y a los sockets. El token lleva una huella del hash de la
 * contraseña: al cambiarla o restablecerla, todos los tokens anteriores dejan de valer sin guardar sesiones en la
 * base de datos.
 */

'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../../config/constants');
const logger = require('../../config/logger');
const adminUserService = require('../db/admin-user.service');

function shouldEnforceDbSessionValidation() {
    const explicit = String(process.env.AUTH_STRICT_DB_REVALIDATION || '')
        .trim()
        .toLowerCase();
    if (explicit === 'true') return true;
    if (explicit === 'false') return false;

    return process.env.NODE_ENV !== 'test';
}

function sessionError(message, code, status = 401) {
    return Object.assign(new Error(message), { status, code });
}

/**
 * Huella del hash de la contraseña. Es un HMAC porque el token lo puede leer el navegador: sin la clave del servidor
 * no sirve para probar contraseñas.
 * @param {string} passwordHash - Hash guardado en admin_users
 * @returns {string} HMAC-SHA256 en base64url
 * @throws {TypeError} Si no se pasa el hash
 */
function buildPasswordFingerprint(passwordHash) {
    return crypto.createHmac('sha256', JWT_SECRET).update(passwordHash).digest('base64url');
}

function hasCurrentPassword(session, user) {
    const received = Buffer.from(String(session.passwordFingerprint || ''));
    const current = Buffer.from(buildPasswordFingerprint(user.password_hash));
    return received.length === current.length && crypto.timingSafeEqual(received, current);
}

/**
 * Firma el JWT de sesión del panel.
 * @param {{id: number, username: string, role: string, password_hash: string}} user - Usuario
 * @returns {string} Token
 * @throws {TypeError} Si el usuario no trae password_hash
 */
function buildPanelToken(user) {
    return jwt.sign(
        {
            userId: user.id,
            username: user.username,
            role: user.role,
            passwordFingerprint: buildPasswordFingerprint(user.password_hash),
            timestamp: Date.now()
        },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
    );
}

function verifyPanelToken(token) {
    try {
        return jwt.verify(token, JWT_SECRET);
    } catch (jwtError) {
        throw jwtError.name === 'TokenExpiredError'
            ? sessionError('Tu sesión ha expirado. Por favor, inicia sesión nuevamente.', 'TOKEN_EXPIRED')
            : sessionError('Token de autenticación inválido', 'TOKEN_INVALID');
    }
}

async function findActiveUser(userId) {
    try {
        return await adminUserService.getActiveUserById(userId);
    } catch (dbError) {
        logger.error('No se pudo comprobar la sesión del panel', { userId, error: dbError.message });
        throw sessionError('No se pudo validar la sesión en este momento', 'AUTH_BACKEND_UNAVAILABLE', 503);
    }
}

/**
 * Usuario de un token del panel, comprobado contra la base de datos: cuenta activa, rol actual y misma contraseña.
 * @param {string} token - JWT de sesión
 * @returns {Promise<{userId: number, username: string, role: string}>} Datos del token con usuario y rol actuales
 * @throws {Error} Con status y code: 401 (TOKEN_INVALID, TOKEN_EXPIRED, USER_INACTIVE_OR_NOT_FOUND, SESSION_REVOKED)
 * o 503 (AUTH_BACKEND_UNAVAILABLE)
 */
async function authenticatePanelToken(token) {
    const { passwordFingerprint, ...session } = verifyPanelToken(token);
    if (!shouldEnforceDbSessionValidation()) return session;

    const userId = Number(session.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
        throw sessionError('Token de autenticación inválido', 'TOKEN_INVALID');
    }

    const user = await findActiveUser(userId);
    const revokedMessage = 'Tu sesión ya no es válida. Por favor, inicia sesión nuevamente.';
    if (!user) throw sessionError(revokedMessage, 'USER_INACTIVE_OR_NOT_FOUND');
    if (!hasCurrentPassword({ passwordFingerprint }, user)) throw sessionError(revokedMessage, 'SESSION_REVOKED');

    return { ...session, userId: user.id, username: user.username, role: user.role };
}

module.exports = { buildPasswordFingerprint, buildPanelToken, authenticatePanelToken };
