/**
 * @fileoverview Contraseña de lanzamiento: cuándo un banco, mezcla, juego personalizado o Trivial
 * pide contraseña al lanzarlo. Con hash guardado protege hasta su fecha de liberación; sin fecha,
 * siempre. Una fecha ilegible cuenta como «sin liberar» para no abrir nada por error.
 * Regla pura: sin I/O.
 */

'use strict';

/**
 * Convierte la fecha de liberación en milisegundos.
 * @param {Date|string|null|undefined} releasedAt - Fecha guardada
 * @returns {number|null} null si no hay fecha; NaN si es ilegible
 */
function toReleaseTime(releasedAt) {
    if (releasedAt === null || releasedAt === undefined) return null;
    return new Date(releasedAt).getTime();
}

/**
 * ¿Hay que pedir la contraseña para lanzar el recurso?
 * @param {Object} params
 * @param {string|null|undefined} params.passwordHash - Hash guardado (vacío = sin contraseña)
 * @param {Date|string|null|undefined} params.releasedAt - Fecha a partir de la cual deja de pedirse
 * @param {Date} [params.now] - Hora de referencia (por defecto, ahora)
 * @returns {boolean}
 */
function isLaunchProtected({ passwordHash, releasedAt, now = new Date() }) {
    if (!passwordHash) return false;
    const releaseTime = toReleaseTime(releasedAt);
    if (releaseTime === null || Number.isNaN(releaseTime)) return true;
    return now.getTime() < releaseTime;
}

module.exports = { isLaunchProtected };
