/**
 * @fileoverview Parseo y validación de la respuesta JSON de IA
 * Limpia markdown, parsea JSON y valida estructura mínima por tipo.
 */

const { hasMarkers } = require('../public/js/core/fill-blanks-text.js');

// Tipos en los que se piden candidatas de más (prompt-builder): las inválidas
// se descartan en vez de rechazar el lote entero.
const LENIENT_TYPES = new Set(['word_scramble', 'fill_blanks', 'word_search', 'matching', 'triangle']);

const TYPE_VALIDATORS = {
    quiz: require('./question-types/quiz').validate,
    survey: require('./question-types/survey').validate,
    numeric_approximation: require('./question-types/numeric').validate,
    order: require('./question-types/order').validate,
    word_scramble: require('./question-types/word-scramble').validate,
    multiple_choice: require('./question-types/multiple-choice').validate,
    fill_blanks: require('./question-types/fill-blanks').validate,
    word_search: require('./question-types/word-search').validate,
    matching: require('./question-types/matching').validate,
    survey_multiple: require('./question-types/survey-multiple').validate,
    hotspot: require('./question-types/hotspot').validate,
    word_cloud: require('./question-types/word-cloud').validate,
    triangle: require('./question-types/triangle').validate
};

/**
 * Limpia la respuesta de IA eliminando bloques markdown y texto extra.
 * @param {string} raw
 * @returns {string}
 */
function stripMarkdown(raw) {
    // Eliminar bloques ```json ... ``` o ``` ... ```
    const cleaned = raw.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '');

    // Extraer la estructura JSON que empieza antes (array u objeto). Si se
    // prefiriese siempre el array, una pregunta suelta {question_text, options: [...]}
    // se leería como su array de opciones.
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
    const objectMatch = cleaned.match(/\{[\s\S]*\}/);

    if (arrayMatch && (!objectMatch || arrayMatch.index < objectMatch.index)) return arrayMatch[0];
    if (objectMatch) return objectMatch[0];
    return cleaned.trim();
}

/**
 * Parsea y valida la respuesta de IA para un tipo de pregunta.
 * @param {string} raw - Texto bruto devuelto por IA
 * @param {string} expectedType - Tipo esperado (quiz, survey, etc.)
 * @returns {Array} Array de preguntas parseadas y validadas
 * @throws {Error} Con descripción clara si el JSON es inválido o no coincide
 */
function parseLLMResponse(raw, expectedType) {
    const cleaned = stripMarkdown(raw);

    let parsed;
    try {
        parsed = JSON.parse(cleaned);
    } catch (err) {
        throw new Error(
            `JSON inválido para tipo '${expectedType}': ${err.message}\n` +
                `Fragmento recibido: ${cleaned.slice(0, 200)}`
        );
    }

    // Normalizar: puede venir como objeto con array, o directamente como array
    const items = Array.isArray(parsed) ? parsed : parsed.questions || [parsed];

    if (items.length === 0) {
        throw new Error(`IA devolvió un array vacío para tipo '${expectedType}'`);
    }

    // Reparación automática: En algunos casos, si la IA no marca ningún is_correct,
    // lo forzamos a true para la primera opción para que no se rompa la validación de Xiro.
    if (expectedType === 'quiz' || expectedType === 'multiple_choice') {
        items.forEach(q => {
            if (q.options && Array.isArray(q.options)) {
                const hasCorrect = q.options.some(o => o.is_correct === true);
                if (!hasCorrect && q.options.length > 0) {
                    q.options[0].is_correct = true;
                }
            }
        });
    }

    const validator = TYPE_VALIDATORS[expectedType];
    if (!validator) {
        throw new Error(`Tipo de pregunta desconocido: '${expectedType}'`);
    }

    // {{n}} es el marcador interno de «Completa la frase»: en un enunciado de la IA, del tipo que
    // sea, es un hueco sin su respuesta
    const isUsable = q => validator(q) && !hasMarkers(q.question_text);
    const invalid = items.filter(q => !isUsable(q));
    if (LENIENT_TYPES.has(expectedType) && invalid.length < items.length) {
        return items.filter(isUsable);
    }
    if (invalid.length > 0) {
        throw new Error(
            `${invalid.length} de ${items.length} preguntas de tipo '${expectedType}' ` +
                `no superan la validación de estructura.\n` +
                `Primera inválida: ${JSON.stringify(invalid[0]).slice(0, 300)}`
        );
    }

    return items;
}

// stripMarkdown también lo usan las diapositivas con IA (canvas-slides/generator.js)
module.exports = { parseLLMResponse, stripMarkdown };
