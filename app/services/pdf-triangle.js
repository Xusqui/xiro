/**
 * @fileoverview Páginas PDF de «El Triángulo»: la de la pregunta enseña los tres ingredientes y
 * la de respuesta, la receta con su fuente.
 */

'use strict';

const Triangle = require('../public/js/core/triangle-recipe');

const CARD_STYLE = 'background: white; border-radius: 20px; padding: 28px 20px; flex: 1; text-align: center; color: #1e293b; font-size: 28px; font-weight: 800;';

function ingredientCards(recipe, escapeHtml, withParts) {
    const cards = recipe.labels.map((label, i) => {
        const part = withParts ? `<div style="font-size: 56px; font-weight: 900; color: #047857; margin-top: 10px;">${recipe.parts[i]} %</div>` : '';
        return `<div style="${CARD_STYLE}">${escapeHtml(label)}${part}</div>`;
    });
    return `<div style="display: flex; gap: 24px; margin-top: 30px;">${cards.join('')}</div>`;
}

/**
 * @param {Object} question - Pregunta con question_text y triangle_recipe
 * @param {number} index - Número de pregunta (base 1)
 * @param {number} total - Total de preguntas
 * @param {function(string): string} escapeHtml
 * @returns {string} HTML de la página, sin porcentajes
 */
function generateTriangleQuestionHTML(question, index, total, escapeHtml) {
    const recipe = Triangle.parseRecipe(question.triangle_recipe);
    return `
<div class="page" style="background: linear-gradient(135deg, #831843 0%, #be185d 100%);">
    <div style="position: absolute; top: 30px; right: 40px; color: rgba(255,255,255,0.7); font-size: 18px; font-weight: 600;">
        Pregunta ${index} de ${total}
    </div>
    <div style="width: 100%; max-width: 1100px; text-align: center;">
        <div style="background: rgba(255,255,255,0.2); display: inline-block; padding: 10px 24px; border-radius: 12px; color: white; font-size: 20px; font-weight: 700; margin-bottom: 30px;">
            EL TRIÁNGULO &mdash; repartid el 100 entre los tres
        </div>
        <div style="background: rgba(255,255,255,0.95); padding: 40px 45px; border-radius: 24px; color: #1e293b; font-size: ${(question.question_text || '').length > 150 ? '28px' : '34px'}; font-weight: 700; line-height: 1.4;">
            ${escapeHtml(question.question_text || '')}
        </div>
        ${recipe ? ingredientCards(recipe, escapeHtml, false) : ''}
    </div>
</div>
    `.trim();
}

/**
 * @param {Object} question - Pregunta con triangle_recipe
 * @param {function(string): string} escapeHtml
 * @returns {string} HTML de la solución
 */
function generateTriangleSolutionHTML(question, escapeHtml) {
    const recipe = Triangle.parseRecipe(question.triangle_recipe);
    if (!recipe) return '<div style="text-align: center; color: white; font-size: 26px;">Sin receta</div>';
    const source = recipe.source
        ? `<div style="text-align: center; color: rgba(255,255,255,0.85); font-size: 18px; margin-top: 18px;">Fuente: ${escapeHtml(recipe.source)}</div>`
        : '';
    return ingredientCards(recipe, escapeHtml, true) + source;
}

module.exports = { generateTriangleQuestionHTML, generateTriangleSolutionHTML };
