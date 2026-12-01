/**
 * @fileoverview Formatos de Winston que protegen la privacidad de los jugadores.
 *
 * Los apodos no hacen falta para diagnosticar: para seguir a un dispositivo está
 * la etiqueta diaria `tag` (ver infrastructure/observability/device-tag.js). Se
 * quitan en el logger, no en cada llamada, para que ningún log nuevo los cuele.
 * Los apodos dentro del texto del mensaje no se pueden filtrar aquí: no se
 * interpolan en mensajes. Ver docs/DEVICE_LOGS.md.
 *
 * Rendimiento: cada línea de log pasa por aquí, también en el camino de las
 * respuestas. Por eso no se usa `delete` (pasa el objeto a modo diccionario y
 * encarece formatearlo después): el campo se deja a undefined, que JSON omite.
 * Y solo se copia lo que cambia.
 */

// nickname, nicknames, playerNick, actorNick, expectedNickname…
const NICKNAME_KEY = /nick/i;
const MAX_DEPTH = 10;

function isPlainObject(value) {
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function arrayWithoutNicknames(list, depth) {
    let copy = null;
    for (let i = 0; i < list.length; i++) {
        const cleaned = withoutNicknames(list[i], depth + 1);
        if (cleaned !== list[i] && !copy) copy = list.slice(0, i);
        if (copy) copy.push(cleaned);
    }
    return copy || list;
}

function objectWithoutNicknames(source, depth) {
    let copy = null;
    for (const key in source) {
        const dropped = NICKNAME_KEY.test(key);
        const cleaned = dropped ? undefined : withoutNicknames(source[key], depth + 1);
        if (!copy && (dropped || cleaned !== source[key])) copy = { ...source };
        if (copy) {
            if (dropped) copy[key] = undefined;
            else copy[key] = cleaned;
        }
    }
    return copy || source;
}

/**
 * Sin claves de apodo. Copia solo lo que cambia: sin apodos devuelve el mismo
 * objeto. Solo recorre objetos simples y arrays: errores, fechas y demás
 * instancias se dejan tal cual.
 * @param {*} value
 * @param {number} depth
 * @returns {*}
 */
function withoutNicknames(value, depth = 0) {
    if (depth > MAX_DEPTH || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return arrayWithoutNicknames(value, depth);
    return isPlainObject(value) ? objectWithoutNicknames(value, depth) : value;
}

/**
 * Transformación de Winston: vacía las claves de apodo de la metadata, a
 * cualquier profundidad. Se usa como `winston.format(stripNicknameFields)`.
 * @param {Object} info Entrada de log (se modifica en sitio, como pide Winston)
 * @returns {Object}
 */
function stripNicknameFields(info) {
    for (const key in info) {
        const value = info[key];
        if (value === undefined) continue;
        if (NICKNAME_KEY.test(key)) info[key] = undefined;
        else if (value !== null && typeof value === 'object') info[key] = withoutNicknames(value);
    }
    return info;
}

module.exports = { stripNicknameFields };
