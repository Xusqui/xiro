/**
 * @fileoverview «El Triángulo»: repartos de todos los jugadores para el revelado.
 *
 * Se guardan en Redis con AnswerStatsStore (compartido entre workers) en una clave propia por
 * pregunta (`<índice>:tr`). Cada campo es un reparto y su valor cuántos jugadores lo dieron igual:
 *   "30,50,20" → 2
 * Sin nombres: el presentador y la TV los pintan anónimos.
 */

'use strict';

const answerStatsStore = require('../../services/AnswerStatsStore');
const Triangle = require('../../public/js/core/triangle-recipe');

function statsSlot(questionIndex) {
    return `${questionIndex}:tr`;
}

/**
 * Cuenta el reparto de un jugador.
 * @param {string} sPin - Sala
 * @param {string|number} questionIndex - Índice de la pregunta (QuestionSlot)
 * @param {{mix: ?Array<number>}} details - Detalle de TriangleAnswerService
 * @returns {Promise<void>}
 */
async function recordTriangleMix(sPin, questionIndex, details) {
    const mix = Triangle.normalizeMix(details?.mix);
    if (!mix) return;
    await answerStatsStore.increment(sPin, statsSlot(questionIndex), mix.join(','));
}

function parseMixField(field, value) {
    const mix = Triangle.normalizeMix(field.split(',').map(Number));
    const count = Number(value);
    if (!mix || !Number.isInteger(count) || count < 1) return null;
    return { mix, count };
}

const countOf = (entries) => entries.reduce((sum, entry) => sum + entry.count, 0);

/** Media de la sala, en enteros que suman 100; null si nadie ha respondido. */
function averageMix(entries) {
    if (entries.length === 0) return null;
    return Triangle.fromWeights([0, 1, 2].map((part) => entries.reduce((sum, e) => sum + e.mix[part] * e.count, 0)));
}

/**
 * Datos del revelado: receta, repartos agrupados y media de la sala.
 * @param {string} roomId - Sala
 * @param {string|number} slot - Índice de la pregunta (QuestionSlot)
 * @param {Object} question - Pregunta con triangle_recipe
 * @returns {Promise<{labels: ?string[], parts: ?number[], source: ?string, respondents: number,
 *   exactCount: number, average: ?number[], mixes: Array<{mix: number[], count: number}>}>}
 */
async function buildTriangleReveal(roomId, slot, question) {
    const stats = (await answerStatsStore.getStats(roomId, statsSlot(slot))) || {};
    const mixes = Object.entries(stats)
        .map(([field, value]) => parseMixField(field, value))
        .filter(Boolean);
    const recipe = Triangle.parseRecipe(question.triangle_recipe);
    const isExact = ({ mix }) => recipe && Triangle.deviation(mix, recipe.parts) <= Triangle.LIMITS.EXACT_DEVIATION;
    return {
        labels: recipe?.labels || null,
        parts: recipe?.parts || null,
        source: recipe?.source || null,
        respondents: countOf(mixes),
        exactCount: countOf(mixes.filter(isExact)),
        average: averageMix(mixes),
        mixes
    };
}

module.exports = { recordTriangleMix, buildTriangleReveal };
