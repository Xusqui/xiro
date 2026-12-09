/**
 * @fileoverview Sella el desafío antibot en un token cifrado (AES-256-GCM).
 *
 * El token viaja al cliente y vuelve con el formulario; va cifrado y autenticado para que
 * la respuesta no se pueda leer ni el token falsificar, sin guardar estado por desafío.
 */

'use strict';

const crypto = require('crypto');

const CIPHER_ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const MAX_TOKEN_LENGTH = 512;

function deriveKey(secret) {
    return crypto.createHash('sha256').update(`contact-captcha:${secret}`).digest();
}

function hasChallengeShape(candidate) {
    return (
        candidate !== null &&
        typeof candidate === 'object' &&
        Number.isInteger(candidate.issuedAt) &&
        Number.isInteger(candidate.answerDegrees) &&
        typeof candidate.challengeId === 'string' &&
        /^[0-9a-f]{16,64}$/.test(candidate.challengeId)
    );
}

/**
 * Cifra un desafío.
 * @param {{issuedAt: number, answerDegrees: number, challengeId: string}} challenge
 * @param {string} secret - Secreto del servidor, común a todos los workers
 * @returns {string} Token base64url
 */
function sealChallenge(challenge, secret) {
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv(CIPHER_ALGORITHM, deriveKey(secret), iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(challenge), 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

/**
 * Descifra y valida un token.
 * @param {*} token - Token recibido del cliente
 * @param {string} secret - Secreto del servidor
 * @returns {{issuedAt: number, answerDegrees: number, challengeId: string}|null} null si el token
 *   no es válido. Un token roto o falsificado es entrada esperada de un bot, no un fallo: no se registra.
 */
function openChallenge(token, secret) {
    if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH) return null;
    const tokenBytes = Buffer.from(token, 'base64url');
    if (tokenBytes.length <= IV_BYTES + AUTH_TAG_BYTES) return null;
    try {
        const decipher = crypto.createDecipheriv(CIPHER_ALGORITHM, deriveKey(secret), tokenBytes.subarray(0, IV_BYTES));
        decipher.setAuthTag(tokenBytes.subarray(IV_BYTES, IV_BYTES + AUTH_TAG_BYTES));
        const encrypted = tokenBytes.subarray(IV_BYTES + AUTH_TAG_BYTES);
        const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]);
        const challenge = JSON.parse(plain.toString('utf8'));
        return hasChallengeShape(challenge) ? challenge : null;
    } catch {
        return null;
    }
}

module.exports = { sealChallenge, openChallenge };
