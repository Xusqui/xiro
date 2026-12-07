/**
 * @fileoverview Archivos exportados de recursos con contraseña de lanzamiento (JSON de banco y
 * .xirogame): sobre cifrado con AES-256-GCM y clave scrypt de la contraseña. El tipo de recurso va
 * autenticado (un banco no se abre como juego). Dentro van el archivo original y la fecha de
 * liberación, para que la copia importada quede con la misma protección.
 * @module services/launch-protection/package-cipher
 */

'use strict';

const crypto = require('crypto');
const { promisify } = require('util');

const scryptAsync = promisify(crypto.scrypt);

const ENCRYPTED_PACKAGE_FORMAT = 'xiro-encrypted';
const ENCRYPTED_PACKAGE_VERSION = 1;
const CIPHER_ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function packageError(code, status, message) {
    const err = new Error(message);
    err.code = code;
    err.status = status;
    return err;
}

function invalidEnvelope() {
    return packageError('ENCRYPTED_PACKAGE_INVALID', 400, 'El archivo cifrado no es válido');
}

function deriveKey(password, salt) {
    return scryptAsync(String(password), salt, KEY_LENGTH);
}

/** Datos autenticados: formato, versión y tipo de recurso. */
function additionalData(kind) {
    return Buffer.from(`${ENCRYPTED_PACKAGE_FORMAT}:${ENCRYPTED_PACKAGE_VERSION}:${kind}`, 'utf8');
}

/**
 * ¿Es un sobre cifrado de XiRo? Solo mira el formato; decryptPackage valida el resto.
 * @param {*} value - JSON leído del archivo
 * @returns {boolean}
 */
function isEncryptedPackage(value) {
    return Boolean(value) && typeof value === 'object' && value.format === ENCRYPTED_PACKAGE_FORMAT;
}

/**
 * Cifra un archivo exportado con la contraseña de lanzamiento.
 * @param {Object} params
 * @param {'bank'|'custom_game'} params.kind - Tipo de recurso
 * @param {string} params.payloadText - Archivo original (JSON en texto)
 * @param {string} params.password - Contraseña de lanzamiento ya comprobada
 * @param {string|Date|null} [params.releasedAt] - Fecha de liberación
 * @returns {Promise<Object>} Sobre { format, version, kind, kdf, salt, iv, tag, data } (base64)
 */
async function encryptPackage({ kind, payloadText, password, releasedAt }) {
    const salt = crypto.randomBytes(SALT_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);
    const key = await deriveKey(password, salt);
    const cipher = crypto.createCipheriv(CIPHER_ALGORITHM, key, iv);
    cipher.setAAD(additionalData(kind));
    const content = JSON.stringify({
        payload: payloadText,
        releasedAt: releasedAt ? new Date(releasedAt).toISOString() : null
    });
    const data = Buffer.concat([cipher.update(content, 'utf8'), cipher.final()]);
    return {
        format: ENCRYPTED_PACKAGE_FORMAT,
        version: ENCRYPTED_PACKAGE_VERSION,
        kind,
        kdf: 'scrypt',
        salt: salt.toString('base64'),
        iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        data: data.toString('base64')
    };
}

function decodeField(value, expectedLength) {
    if (typeof value !== 'string') throw invalidEnvelope();
    const buffer = Buffer.from(value, 'base64');
    if (expectedLength && buffer.length !== expectedLength) throw invalidEnvelope();
    return buffer;
}

/** Comprueba el sobre (formato, versión y tipo) y decodifica sus partes. */
function readEnvelope(envelope, kind) {
    if (!isEncryptedPackage(envelope) || envelope.version !== ENCRYPTED_PACKAGE_VERSION || envelope.kind !== kind) {
        throw invalidEnvelope();
    }
    return {
        salt: decodeField(envelope.salt, SALT_LENGTH),
        iv: decodeField(envelope.iv, IV_LENGTH),
        tag: decodeField(envelope.tag, TAG_LENGTH),
        data: decodeField(envelope.data, 0)
    };
}

/**
 * Abre un sobre cifrado con la contraseña.
 * @param {Object} envelope - Sobre leído del archivo
 * @param {{kind: 'bank'|'custom_game', password: string}} options
 * @returns {Promise<{payloadText: string, releasedAt: string|null}>}
 * @throws {Error} ENCRYPTED_PACKAGE_INVALID (400) si el sobre no vale o es de otro tipo;
 *   PACKAGE_PASSWORD_INVALID (403) si la contraseña no es la buena o el archivo está dañado
 */
async function decryptPackage(envelope, { kind, password }) {
    const parts = readEnvelope(envelope, kind);
    const key = await deriveKey(password, parts.salt);
    const decipher = crypto.createDecipheriv(CIPHER_ALGORITHM, key, parts.iv);
    decipher.setAAD(additionalData(kind));
    decipher.setAuthTag(parts.tag);
    let content;
    try {
        content = Buffer.concat([decipher.update(parts.data), decipher.final()]).toString('utf8');
    } catch (_err) {
        // GCM no distingue una contraseña equivocada de un archivo manipulado
        throw packageError('PACKAGE_PASSWORD_INVALID', 403, 'Contraseña incorrecta o archivo dañado');
    }
    const opened = JSON.parse(content);
    return { payloadText: opened.payload, releasedAt: opened.releasedAt || null };
}

module.exports = { encryptPackage, decryptPackage, isEncryptedPackage };
