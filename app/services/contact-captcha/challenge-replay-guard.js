/**
 * @fileoverview Cada desafío resuelto vale para un solo envío.
 *
 * Sin esto, un bot con una persona resolviendo un único desafío podría reenviar el mismo
 * token cientos de veces durante su vida útil desde muchas IP. La marca vive en Redis
 * (compartido por todos los workers) lo mismo que el token.
 */

'use strict';

const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');

const USED_CHALLENGE_KEY_PREFIX = 'contact:captcha:used:';

/**
 * Marca el desafío como gastado.
 * @param {string} challengeId - Identificador aleatorio del desafío (hex)
 * @param {number} lifetimeSeconds - Cuánto guardar la marca: la vida útil del token
 * @returns {Promise<boolean>} true si es su primer uso. Si Redis falla deja pasar (y lo
 *   registra): el límite de envíos por IP sigue protegiendo y el formulario no se cae entero.
 */
async function claimChallengeOnce(challengeId, lifetimeSeconds) {
    try {
        const redisClient = await getRedisClient();
        const result = await redisClient.set(`${USED_CHALLENGE_KEY_PREFIX}${challengeId}`, '1', {
            NX: true,
            EX: lifetimeSeconds
        });
        return result === 'OK';
    } catch (error) {
        logger.warn('Contacto: no se pudo marcar el desafío como usado; se acepta sin marca', {
            error: error.message
        });
        return true;
    }
}

module.exports = { claimChallengeOnce };
