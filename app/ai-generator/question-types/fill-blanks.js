/**
 * @fileoverview Esquema y validación para preguntas tipo fill_blanks («Completa la frase»).
 * La IA devuelve la frase con las palabras a adivinar entre corchetes (el mismo
 * formato que el JSON de bancos); aquí se valida con las reglas del núcleo
 * (1-3 huecos, 4-14 letras, solo letras) y sale igual, con corchetes.
 * Los marcadores {{n}} son internos de la base de datos: los pone fillBlanksQuestionRule
 * al guardar el banco. Si salieran de aquí, cada pantalla que enseña lo generado tendría
 * que deshacerlos, y la que se olvidara mostraría «{{1}}» en vez de la palabra.
 */

const FB = require('../../public/js/core/fill-blanks-text.js');

const MARKER = /\{\{\d+\}\}/g;

/** Frase válida y con algo de contexto además de los huecos */
function validate(q) {
    if (!q || typeof q.question_text !== 'string') return false;
    const parsed = FB.parseEditorText(q.question_text);
    if (parsed.errors.length > 0) return false;
    return parsed.text.replace(MARKER, '').trim().length > 0;
}

/**
 * Convierte una pregunta de completar la frase de la IA al formato de subida de bancos:
 * la frase con sus corchetes y sin opciones.
 * @param {Object} q - Pregunta devuelta por la IA
 * @returns {Object} Pregunta normalizada
 */
function normalize(q) {
    return {
        questionText: q.question_text.replace(/\s+/g, ' ').trim(),
        type: 'fill_blanks',
        tipo_contenido: 'texto',
        url_recurso: null,
        time_limit: q.time_limit || 45,
        options: []
    };
}

module.exports = { validate, normalize };
