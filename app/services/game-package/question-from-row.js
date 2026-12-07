/**
 * @fileoverview Fila de BD de una pregunta (columnas de `questions` y sus opciones en JSON) →
 * pregunta en el formato de los bancos (questionSchema), la que viaja en un .xirogame. Es la
 * conversión inversa de lo que guarda services/db/bank.service.js. Omite los campos vacíos.
 * @module services/game-package/question-from-row
 */
'use strict';

const FB = require('../../public/js/core/fill-blanks-text');

// Tipos que no guardan opciones propias (fill_blanks las deriva de los corchetes del enunciado)
const NO_OPTION_TYPES = ['fill_blanks', 'hotspot', 'word_cloud', 'numeric_approximation', 'word_scramble', 'triangle'];

const isSet = value => value !== null && value !== undefined && value !== '';
// pg devuelve NUMERIC como texto
const num = value => (isSet(value) ? Number(value) : undefined);

/** Copia sin las claves vacías (null, undefined o ''); false y 0 se conservan. */
function compact(object) {
    return Object.fromEntries(Object.entries(object).filter(([, value]) => isSet(value)));
}

function optionFromRow(option) {
    return compact({
        optionText: option.option_text,
        isCorrect: option.is_correct === true,
        justification: option.justification,
        order_index: option.order_index,
        match_value: option.match_value,
        option_image_url: option.option_image_url
    });
}

/** Área y receta son JSONB; una fila antigua o un driver distinto pueden traerlas como texto. */
function parseJsonColumn(value) {
    if (typeof value !== 'string') return value;
    try {
        return JSON.parse(value);
    } catch (_err) {
        // Un valor ilegible viaja como falta: el validador lo señala con la ubicación de la pregunta
        return null;
    }
}

function typeFields(row, type) {
    switch (type) {
        case 'numeric_approximation':
            return {
                correctAnswer: num(row.correct_answer),
                maxPoints: num(row.max_points),
                toleranceMode: row.tolerance_mode,
                toleranceValue: num(row.tolerance_value),
                toleranceCap: num(row.tolerance_cap)
            };
        case 'multiple_choice':
            return {
                mc_points_per_correct: num(row.mc_points_per_correct),
                mc_penalty_per_incorrect: num(row.mc_penalty_per_incorrect),
                mc_perfect_bonus: num(row.mc_perfect_bonus)
            };
        case 'word_scramble':
            return { correctWord: row.correct_word };
        case 'hotspot':
            return { hotspotArea: parseJsonColumn(row.hotspot_area), hotspotTolerance: num(row.hotspot_tolerance) };
        case 'triangle':
            return {
                triangleRecipe: parseJsonColumn(row.triangle_recipe),
                triangleTolerance: num(row.triangle_tolerance),
                maxPoints: num(row.max_points)
            };
        case 'word_cloud':
            return { maxWords: num(row.max_words) };
        default:
            return {};
    }
}

/** Completa la frase vuelve con las palabras entre corchetes, como la escribe el editor. */
function questionText(row, type) {
    if (type !== 'fill_blanks') return row.question_text;
    return FB.toEditorText(row.question_text, FB.wordsFromOptions(row.options));
}

/**
 * @param {Object} row - Columnas de la pregunta (question_text, question_type…, options)
 * @returns {Object} Pregunta en el formato de los bancos
 */
function questionFromRow(row) {
    const type = row.question_type || 'quiz';
    const question = compact({
        questionText: questionText(row, type),
        type,
        tipo_contenido: row.tipo_contenido || 'texto',
        url_recurso: row.url_recurso,
        question_image_url: row.question_image_url,
        time_limit: num(row.time_limit),
        hint: row.hint_text,
        imageCredit: row.image_credit,
        ...typeFields(row, type)
    });
    if (type === 'fill_blanks') question.options = [];
    else if (!NO_OPTION_TYPES.includes(type)) question.options = (row.options || []).map(optionFromRow);
    return question;
}

module.exports = { questionFromRow };
