/**
 * @fileoverview Esquema y validación para preguntas «El Triángulo»: la IA escribe el enunciado y la
 * receta (public/js/core/triangle-recipe.js); tolerancia y puntos son los de por defecto.
 */

'use strict';

const Triangle = require('../../public/js/core/triangle-recipe');

/**
 * Indica si la pregunta de triángulo de la IA es válida.
 * @param {Object} q - Pregunta devuelta por la IA
 * @returns {boolean}
 */
function validate(q) {
    if (typeof q.question_text !== 'string' || !q.question_text.trim()) return false;
    return Triangle.recipeError(q.triangle_recipe) === null;
}

/**
 * Convierte una pregunta de triángulo de la IA al formato de subida de bancos.
 * Las opciones que la IA invente se descartan: el tipo no tiene.
 * @param {Object} q - Pregunta devuelta por la IA
 * @returns {Object} Pregunta normalizada
 */
function normalize(q) {
    return {
        questionText: q.question_text,
        type: 'triangle',
        tipo_contenido: 'texto',
        url_recurso: null,
        time_limit: q.time_limit || 30,
        triangleRecipe: Triangle.normalizeRecipe(q.triangle_recipe),
        triangleTolerance: Triangle.LIMITS.DEFAULT_TOLERANCE,
        maxPoints: Triangle.LIMITS.DEFAULT_MAX_POINTS,
        options: []
    };
}

module.exports = { validate, normalize };
