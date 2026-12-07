/**
 * @fileoverview Validación de «El Triángulo» (triangle):
 * - triangleFields: claves propias de la pregunta (receta, tolerancia).
 * - triangleQuestionRule: regla de pregunta completa. Exige una receta válida, que deja normalizada.
 * - isValidMixPayload: forma del reparto que manda el móvil.
 * Reglas de la receta: public/js/core/triangle-recipe.js.
 */

'use strict';

const Joi = require('joi');
const Triangle = require('../../public/js/core/triangle-recipe');

const { MIN_TOLERANCE, MAX_TOLERANCE } = Triangle.LIMITS;

const triangleFields = {
    // La forma la comprueba triangleQuestionRule con las reglas compartidas de la receta
    triangleRecipe: Joi.any().optional(),
    triangleTolerance: Joi.number().integer().min(MIN_TOLERANCE).max(MAX_TOLERANCE).allow(null).optional()
};

const ERROR_MESSAGES = {
    missing: 'Falta la receta del triángulo',
    bad_label: 'Hay una etiqueta de ingrediente inválida (máximo 30 caracteres)',
    duplicate_label: 'Hay una etiqueta de ingrediente repetida',
    bad_parts: 'Los porcentajes no suman 100 o no son números enteros',
    bad_source: 'La fuente del triángulo es demasiado larga (máximo 200 caracteres)'
};

/**
 * Regla de pregunta completa para triangle; el resto de tipos pasa sin cambios.
 * @param {Object} value - Pregunta ya validada clave a clave
 * @param {Object} helpers - Helpers de Joi
 * @returns {Object|Joi.ErrorReport} La pregunta con la receta normalizada, o el error `triangle.<código>`
 */
function triangleQuestionRule(value, helpers) {
    if (!value || value.type !== 'triangle') return value;
    const code = Triangle.recipeError(value.triangleRecipe);
    if (code) return helpers.error(`triangle.${code}`);
    return { ...value, triangleRecipe: Triangle.normalizeRecipe(value.triangleRecipe) };
}

const triangleRuleMessages = Object.fromEntries(
    Object.entries(ERROR_MESSAGES).map(([code, message]) => [`triangle.${code}`, message])
);

/**
 * Forma del reparto que envía el jugador: tres enteros entre 0 y 100 que suman 100.
 * @param {*} mix
 * @returns {boolean}
 */
function isValidMixPayload(mix) {
    return Triangle.normalizeMix(mix) !== null;
}

module.exports = { triangleFields, triangleQuestionRule, triangleRuleMessages, isValidMixPayload };
