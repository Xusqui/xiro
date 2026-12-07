/**
 * @fileoverview Puntuación de «El Triángulo», como la numérica: si el reparto se desvía de la
 * receta 3 puntos o menos se gana el máximo más el bonus; si no, los puntos bajan en línea recta
 * con la desviación y son 0 a la tolerancia de la pregunta. Sin bonus de velocidad.
 * Reglas de la receta: public/js/core/triangle-recipe.js.
 * @module domain/services/TriangleAnswerService
 */

'use strict';

const Triangle = require('../../public/js/core/triangle-recipe');

const STRATEGY = 'triangle';

function noPoints(details, playerAnswer = null) {
    return { isCorrect: false, pointsEarned: 0, timeBonus: 0, playerAnswer, isSurvey: false, details };
}

/**
 * Puntúa el reparto de un jugador.
 * @param {Object} input
 * @param {Object} input.question - Pregunta con triangle_recipe, max_points y triangle_tolerance
 * @param {*} input.playerAnswer - Tres enteros que suman 100, en el orden de la receta
 * @returns {{isCorrect: boolean, pointsEarned: number, timeBonus: number, playerAnswer: number[]|null,
 *   isSurvey: boolean, details: Object}} isCorrect = clavada. Una receta no válida da 0 puntos y
 *   details.error = 'invalid_recipe'.
 */
function processTriangleAnswer({ question, playerAnswer }) {
    const recipe = question ? Triangle.parseRecipe(question.triangle_recipe) : null;
    if (!recipe) return noPoints({ strategy: STRATEGY, error: 'invalid_recipe' });
    const mix = Triangle.normalizeMix(playerAnswer);
    if (!mix) return noPoints({ strategy: STRATEGY, exact: false, deviation: null, mix: null });
    const deviation = Triangle.deviation(mix, recipe.parts);
    const exact = deviation <= Triangle.LIMITS.EXACT_DEVIATION;
    const maxPoints = Number(question.max_points ?? Triangle.LIMITS.DEFAULT_MAX_POINTS);
    let pointsEarned;
    if (exact) {
        pointsEarned = Math.round(maxPoints + Triangle.LIMITS.EXACT_BONUS);
    } else {
        const tolerance = Triangle.normalizeTolerance(question.triangle_tolerance);
        if (deviation >= tolerance) {
            pointsEarned = 0;
        } else {
            pointsEarned = Math.round(maxPoints * (1 - deviation / tolerance));
        }
    }
    return {
        isCorrect: exact,
        pointsEarned,
        timeBonus: 0,
        playerAnswer: mix,
        isSurvey: false,
        details: { strategy: STRATEGY, exact, deviation, mix }
    };
}

module.exports = { processTriangleAnswer };
