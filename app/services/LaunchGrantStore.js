/**
 * @fileoverview Permiso de lanzamiento por sesión (`launch-grant:<sessionId>` en Redis). Se guarda al
 * crear la sala de un juego protegido con un token de lanzamiento válido y dura lo mismo que la
 * sesión (6 h, como SessionStore); SessionStore.invalidate lo borra al cerrar la partida. Mientras
 * existe, el presentador recupera esa misma sesión sin volver a escribir la contraseña.
 */

'use strict';

const { getRedisClient } = require('../config/redis');
const logger = require('../config/logger');

const LAUNCH_GRANT_PREFIX = 'launch-grant:';
const LAUNCH_GRANT_TTL_SECONDS = 6 * 60 * 60;

/**
 * Clave de Redis del permiso de una sesión.
 * @param {string} sessionId - ID de sesión (PIN-XXXX)
 * @returns {string}
 */
function launchGrantKey(sessionId) {
    return `${LAUNCH_GRANT_PREFIX}${sessionId}`;
}

/**
 * Guarda el permiso de lanzamiento de una sesión.
 * @param {string} sessionId - ID de sesión
 * @returns {Promise<void>}
 * @throws {Error} Si Redis falla
 */
async function grantLaunch(sessionId) {
    const client = await getRedisClient();
    await client.setEx(launchGrantKey(sessionId), LAUNCH_GRANT_TTL_SECONDS, '1');
}

/**
 * ¿La sesión ya tiene permiso de lanzamiento?
 * @param {string} sessionId - ID de sesión
 * @returns {Promise<boolean>}
 * @throws {Error} Si Redis falla: el lanzamiento protegido no se abre por error
 */
async function hasLaunchGrant(sessionId) {
    const client = await getRedisClient();
    return (await client.exists(launchGrantKey(sessionId))) === 1;
}

/**
 * Borra el permiso de lanzamiento de una sesión. Nunca lanza: un fallo se registra.
 * @param {string} sessionId - ID de sesión
 * @returns {Promise<boolean>} true si había permiso y se borró
 */
async function revokeLaunchGrant(sessionId) {
    try {
        const client = await getRedisClient();
        return (await client.del(launchGrantKey(sessionId))) === 1;
    } catch (error) {
        logger.warn('No se pudo borrar el permiso de lanzamiento', { sessionId, error: error.message });
        return false;
    }
}

module.exports = { launchGrantKey, grantLaunch, hasLaunchGrant, revokeLaunchGrant };
