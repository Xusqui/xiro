/**
 * @fileoverview Quita el hash de la contraseña de lanzamiento de las filas de bancos, mezclas, juegos
 * personalizados y Trivial antes de que salgan de los servicios (los listados usan SELECT * o
 * tabla.*). Queda launch_password_set (si hay contraseña) y launch_released_at.
 * @module services/db/launch-protection-fields
 */

'use strict';

/**
 * Copia de la fila sin launch_password_hash y con launch_password_set. Las filas sin esa columna
 * (consultas con columnas elegidas) y los valores vacíos se devuelven tal cual.
 * @param {Object|null|undefined} row - Fila de la BD
 * @returns {Object|null|undefined}
 */
function hideLaunchPasswordHash(row) {
    if (!row || typeof row !== 'object' || !Object.hasOwn(row, 'launch_password_hash')) return row;
    const { launch_password_hash: passwordHash, ...rest } = row;
    return { ...rest, launch_password_set: Boolean(passwordHash) };
}

/**
 * hideLaunchPasswordHash para cada fila de una lista.
 * @param {Array<Object>} rows - Filas de la BD
 * @returns {Array<Object>}
 */
function hideLaunchPasswordHashInRows(rows) {
    return Array.isArray(rows) ? rows.map(hideLaunchPasswordHash) : rows;
}

module.exports = { hideLaunchPasswordHash, hideLaunchPasswordHashInRows };
