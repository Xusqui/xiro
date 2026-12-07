/**
 * @fileoverview Contraseña de lanzamiento en BD: guardar, cambiar, quitar y comprobar el hash
 * (launch_password_hash) y la fecha de liberación (launch_released_at) de bancos, mezclas, juegos
 * personalizados y Trivial. Nunca devuelve el hash. Los permisos (dueño o admin) los comprueba la ruta.
 * @module services/db/launch-protection.service
 */

'use strict';

const { pool } = require('../../config/database');
const { hashPassword, verifyPassword } = require('../auth/password-hasher');
const { isLaunchProtected } = require('../../domain/services/LaunchProtectionPolicy');

// SQL literal por tipo: sin interpolar nombres de tabla (guardia de inyección SQL)
const LAUNCH_PROTECTION_SQL = Object.freeze({
    bank: Object.freeze({
        select: 'SELECT launch_password_hash, launch_released_at FROM question_banks WHERE id = $1',
        update:
            'UPDATE question_banks SET launch_password_hash = $2, launch_released_at = $3 WHERE id = $1 ' +
            'RETURNING launch_password_hash, launch_released_at'
    }),
    game: Object.freeze({
        select: 'SELECT launch_password_hash, launch_released_at FROM games WHERE id = $1',
        update:
            'UPDATE games SET launch_password_hash = $2, launch_released_at = $3 WHERE id = $1 ' +
            'RETURNING launch_password_hash, launch_released_at'
    }),
    custom_game: Object.freeze({
        select: 'SELECT launch_password_hash, launch_released_at FROM custom_games WHERE id = $1',
        update:
            'UPDATE custom_games SET launch_password_hash = $2, launch_released_at = $3 WHERE id = $1 ' +
            'RETURNING launch_password_hash, launch_released_at'
    }),
    trivial: Object.freeze({
        select: 'SELECT launch_password_hash, launch_released_at FROM trivial_games WHERE id = $1',
        update:
            'UPDATE trivial_games SET launch_password_hash = $2, launch_released_at = $3 WHERE id = $1 ' +
            'RETURNING launch_password_hash, launch_released_at'
    })
});

function buildError(message, status, code) {
    const err = new Error(message);
    err.status = status;
    err.code = code;
    return err;
}

function resolveSql(resourceType) {
    if (!Object.hasOwn(LAUNCH_PROTECTION_SQL, resourceType)) {
        throw buildError(`Tipo de recurso no soportado: ${resourceType}`, 500, 'UNSUPPORTED_RESOURCE_TYPE');
    }
    return LAUNCH_PROTECTION_SQL[resourceType];
}

function toIsoOrNull(value) {
    return value ? new Date(value).toISOString() : null;
}

function toStatus(row) {
    return { isPasswordSet: Boolean(row.launch_password_hash), releasedAt: toIsoOrNull(row.launch_released_at) };
}

async function readRecord(resourceType, resourceId, queryable) {
    const sql = resolveSql(resourceType);
    const result = await queryable.query(sql.select, [resourceId]);
    return result.rows[0] || null;
}

/**
 * Calcula el hash y la fecha que quedarán guardados tras aplicar los cambios.
 * @throws {Error} code 'LAUNCH_RELEASE_WITHOUT_PASSWORD' (400) si queda fecha sin contraseña
 */
async function resolveNextRecord(current, changes) {
    if (changes.removePassword) return { hash: null, releasedAt: null };
    const hash = changes.password ? await hashPassword(changes.password) : current.launch_password_hash;
    const releasedAt = Object.hasOwn(changes, 'releasedAt') ? changes.releasedAt : current.launch_released_at;
    if (releasedAt && !hash) {
        throw buildError('La fecha de liberación necesita una contraseña', 400, 'LAUNCH_RELEASE_WITHOUT_PASSWORD');
    }
    return { hash: hash || null, releasedAt: releasedAt || null };
}

/**
 * Estado de la protección de un recurso, sin el hash.
 * @param {'bank'|'game'|'custom_game'|'trivial'} resourceType - Tipo de recurso
 * @param {number} resourceId - ID del recurso
 * @param {Object} [queryable=pool] - Pool o cliente de una transacción en curso
 * @returns {Promise<{isPasswordSet: boolean, releasedAt: string|null}|null>} null si no existe
 * @throws {Error} code 'UNSUPPORTED_RESOURCE_TYPE' (500) si el tipo no está en la lista
 */
async function getLaunchProtectionStatus(resourceType, resourceId, queryable = pool) {
    const row = await readRecord(resourceType, resourceId, queryable);
    return row ? toStatus(row) : null;
}

/**
 * Pone, cambia o quita la contraseña y la fecha de liberación. Sin `releasedAt` en los cambios
 * se conserva la fecha guardada; con `releasedAt: null` se quita.
 * @param {'bank'|'game'|'custom_game'|'trivial'} resourceType - Tipo de recurso
 * @param {number} resourceId - ID del recurso
 * @param {{password?: string, releasedAt?: Date|null, removePassword?: boolean}} changes - Ya validados
 * @param {Object} [queryable=pool] - Pool o cliente de una transacción en curso
 * @returns {Promise<{isPasswordSet: boolean, releasedAt: string|null}>} Estado nuevo
 * @throws {Error} code 'NOT_FOUND' (404), 'LAUNCH_RELEASE_WITHOUT_PASSWORD' (400) o 'UNSUPPORTED_RESOURCE_TYPE' (500)
 */
async function setLaunchProtection(resourceType, resourceId, changes, queryable = pool) {
    const sql = resolveSql(resourceType);
    const current = await readRecord(resourceType, resourceId, queryable);
    if (!current) throw buildError('No encontrado', 404, 'NOT_FOUND');
    const next = await resolveNextRecord(current, changes);
    const result = await queryable.query(sql.update, [resourceId, next.hash, next.releasedAt]);
    return toStatus(result.rows[0]);
}

/**
 * ¿Hay que pedir la contraseña para lanzar el recurso ahora? Un recurso que no existe no se protege.
 * @param {'bank'|'game'|'custom_game'|'trivial'} resourceType - Tipo de recurso
 * @param {number} resourceId - ID del recurso
 * @param {Date} [now] - Hora de referencia
 * @param {Object} [queryable=pool] - Pool o cliente de una transacción en curso
 * @returns {Promise<boolean>}
 */
async function isResourceLaunchProtected(resourceType, resourceId, now = new Date(), queryable = pool) {
    const row = await readRecord(resourceType, resourceId, queryable);
    if (!row) return false;
    return isLaunchProtected({ passwordHash: row.launch_password_hash, releasedAt: row.launch_released_at, now });
}

/**
 * Comprueba la contraseña de lanzamiento en tiempo constante. Sin contraseña guardada, false.
 * @param {'bank'|'game'|'custom_game'|'trivial'} resourceType - Tipo de recurso
 * @param {number} resourceId - ID del recurso
 * @param {string} password - Contraseña escrita
 * @param {Object} [queryable=pool] - Pool o cliente de una transacción en curso
 * @returns {Promise<boolean>}
 */
async function verifyLaunchPassword(resourceType, resourceId, password, queryable = pool) {
    const row = await readRecord(resourceType, resourceId, queryable);
    if (!row || !row.launch_password_hash) return false;
    return verifyPassword(password, row.launch_password_hash);
}

/**
 * Pone contraseña y fecha de una vez, sin leer lo guardado: recursos recién creados al importar un
 * archivo cifrado (dentro de su transacción).
 * @param {'bank'|'game'|'custom_game'|'trivial'} resourceType - Tipo de recurso
 * @param {number} resourceId - ID del recurso
 * @param {{password: string, releasedAt?: Date|string|null}} protection - Contraseña y fecha del archivo
 * @param {Object} [queryable=pool] - Pool o cliente de una transacción en curso
 * @returns {Promise<{isPasswordSet: boolean, releasedAt: string|null}>}
 * @throws {Error} code 'NOT_FOUND' (404) o 'UNSUPPORTED_RESOURCE_TYPE' (500)
 */
async function applyLaunchProtection(resourceType, resourceId, { password, releasedAt }, queryable = pool) {
    const sql = resolveSql(resourceType);
    const hash = await hashPassword(password);
    const result = await queryable.query(sql.update, [resourceId, hash, releasedAt || null]);
    if (!result.rows[0]) throw buildError('No encontrado', 404, 'NOT_FOUND');
    return toStatus(result.rows[0]);
}

module.exports = {
    getLaunchProtectionStatus,
    setLaunchProtection,
    isResourceLaunchProtected,
    verifyLaunchPassword,
    applyLaunchProtection
};
