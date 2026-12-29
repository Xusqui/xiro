/**
 * @fileoverview Datos de un fallo de Joi que el panel necesita para explicarlo en su idioma y con
 * precisión: tipo de error, campo, límites, posiciones y el valor recibido (acortado). El mensaje
 * en español de Joi viaja aparte como texto de reserva.
 */
'use strict';

const VALUE_MAX_CHARS = 200;
const VALID_VALUES_SHOWN = 20;
// Claves numéricas del contexto de Joi (o de las reglas propias) que el panel sabe explicar
const NUMERIC_CONTEXT_KEYS = ['limit', 'min', 'max', 'pos', 'dupePos', 'count'];

/** Valor corto y serializable: texto acortado, número o booleano; de una opción, su texto. */
function shortValue(value) {
    if (typeof value === 'string') return value.slice(0, VALUE_MAX_CHARS);
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (value && typeof value === 'object' && typeof value.optionText === 'string') return shortValue(value.optionText);
    return undefined;
}

/** Último tramo con nombre de la ruta (en ['questions', 3, 'options', 1], 'options'). */
function fieldOf(path) {
    for (let i = path.length - 1; i >= 0; i -= 1) {
        if (typeof path[i] === 'string') return path[i];
    }
    return undefined;
}

/**
 * @param {{ type: string, path: Array<string|number>, context?: Object }} detail - Un error de Joi
 * @returns {{ type: string, field?: string, value?: string|number|boolean, length?: number,
 *   count?: number, limit?: number, min?: number, max?: number, pos?: number, dupePos?: number,
 *   valids?: Array<string|number|boolean> }}
 */
function joiErrorFacts(detail) {
    const context = detail.context || {};
    const facts = { type: detail.type };
    const field = fieldOf(detail.path || []);
    if (field !== undefined) facts.field = field;
    NUMERIC_CONTEXT_KEYS.forEach(key => {
        if (Number.isFinite(context[key])) facts[key] = context[key];
    });
    const value = shortValue(context.value);
    if (value !== undefined) facts.value = value;
    if (typeof context.value === 'string') facts.length = [...context.value].length;
    if (Array.isArray(context.value)) facts.count = context.value.length;
    if (Array.isArray(context.valids)) {
        facts.valids = context.valids
            .slice(0, VALID_VALUES_SHOWN)
            .map(shortValue)
            .filter(v => v !== undefined);
    }
    return facts;
}

module.exports = { joiErrorFacts };
