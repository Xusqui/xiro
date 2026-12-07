/**
 * @fileoverview ¿Puede el presentador crear o recuperar la sala de un juego con contraseña de
 * lanzamiento? Sin protección (o ya liberado), siempre. Protegido: si la sesión ya tiene permiso
 * (reconexión o recuperación de esa misma partida) o si trae un token de lanzamiento válido para
 * el PIN; en ese caso, quien llama guarda el permiso de la sesión tras crear la sala.
 */

'use strict';

const { LAUNCH_PROTECTED_RESOURCE_TYPES } = require('../../validation/launch-protection');

const LAUNCH_ALLOWED = Object.freeze({ allowed: true, grantSessionId: null });
const LAUNCH_PASSWORD_REQUIRED_ERROR = Object.freeze({
    message: 'Este juego necesita contraseña para lanzarlo',
    reason: 'launch-password-required',
    code: 'LAUNCH_PASSWORD_REQUIRED'
});

/** Dependencias reales; se cargan al usarse para que los tests puedan pasar las suyas. */
function loadDefaultDependencies() {
    const { validatePinForPresenter } = require('../../services/db/pin.service');
    const { isResourceLaunchProtected } = require('../../services/db/launch-protection.service');
    const { hasLaunchGrant } = require('../../services/LaunchGrantStore');
    const { isValidLaunchToken } = require('../../services/auth/launch-token');
    return { validatePinForPresenter, isResourceLaunchProtected, hasLaunchGrant, isValidLaunchToken };
}

async function isProtectedResource(pin, deps) {
    const pinInfo = await deps.validatePinForPresenter(pin);
    if (!pinInfo.valid || !LAUNCH_PROTECTED_RESOURCE_TYPES.includes(pinInfo.type)) return false;
    return deps.isResourceLaunchProtected(pinInfo.type, pinInfo.id);
}

/**
 * Decide si el presentador puede crear o recuperar la sala.
 * @param {Object} request
 * @param {string} request.pin - PIN del juego
 * @param {string} [request.sessionId] - Sesión que se crea o recupera (PIN-XXXX)
 * @param {string} [request.launchToken] - Token de POST /api/launch-unlock
 * @param {Object} [deps] - Dependencias (tests); por defecto, las reales
 * @returns {Promise<{allowed: true, grantSessionId: string|null}|{allowed: false, error: {message: string, reason: string, code: string}}>}
 * @throws {Error} Si falla la BD o Redis (el handler responde error del servidor)
 */
async function authorizePresenterLaunch({ pin, sessionId, launchToken }, deps = loadDefaultDependencies()) {
    const normalizedPin = String(pin).toUpperCase();
    if (!(await isProtectedResource(normalizedPin, deps))) return LAUNCH_ALLOWED;
    if (sessionId && (await deps.hasLaunchGrant(sessionId))) return LAUNCH_ALLOWED;
    if (deps.isValidLaunchToken(launchToken, normalizedPin)) {
        return { allowed: true, grantSessionId: sessionId || null };
    }
    return { allowed: false, error: { ...LAUNCH_PASSWORD_REQUIRED_ERROR } };
}

module.exports = { authorizePresenterLaunch, LAUNCH_PASSWORD_REQUIRED_ERROR };
