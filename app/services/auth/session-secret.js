/**
 * @fileoverview Comparación del secreto que recibe cada participante al entrar en la sala (`sessionSecret`), con el
 * que demuestra al reconectar que la sesión es suya: el playerId solo no basta.
 */

'use strict';

const crypto = require('crypto');

function normalizeSecret(secret) {
    return Buffer.from(typeof secret === 'string' ? secret.trim() : '');
}

/**
 * Compara en tiempo constante el secreto recibido con el guardado. Si falta cualquiera de los dos no coinciden.
 * @param {*} provided - Secreto que manda el cliente
 * @param {*} expected - Secreto guardado en el servidor
 * @returns {boolean}
 */
function matchesSessionSecret(provided, expected) {
    const providedSecret = normalizeSecret(provided);
    const expectedSecret = normalizeSecret(expected);
    return (
        providedSecret.length > 0 &&
        providedSecret.length === expectedSecret.length &&
        crypto.timingSafeEqual(providedSecret, expectedSecret)
    );
}

module.exports = { matchesSessionSecret };
