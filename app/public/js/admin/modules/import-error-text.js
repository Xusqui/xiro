// Texto de un fallo de validación de una importación (banco JSON, .xirogame) en el idioma del
// panel, a partir de los datos que da el servidor (validation/error-facts.js): tipo de error de
// Joi, campo, valor recibido y límites. P. ej. «la palabra «ELECTROCARDIOGRAMA» tiene 18 letras.
// Debe tener entre 7 y 10 letras.». Si no conoce el tipo, usa el mensaje del servidor.

// Límites del anagrama en validation/questions.js (correctWord); el test de bank-import-errors los vigila
const WORD_SCRAMBLE_LENGTH = { min: 7, max: 10 };
const IMPORT_EXCERPT_CHARS = 40;
const _IMPORT_KEY = 'admin.import.';

// Campo → texto de reserva de su nombre (clave admin.import.field.<campo>)
const _IMPORT_FIELD_NAMES = {
    name: 'Nombre',
    pin: 'PIN',
    language: 'Idioma',
    image_url: 'Portada',
    questions: 'Preguntas',
    questionText: 'Enunciado',
    type: 'Tipo de pregunta',
    tipo_contenido: 'Tipo de recurso',
    url_recurso: 'Imagen o audio principal',
    question_image_url: 'Imagen del enunciado',
    time_limit: 'Tiempo (segundos)',
    correctWord: 'Palabra a adivinar',
    correctAnswer: 'Respuesta correcta',
    maxPoints: 'Puntos máximos',
    toleranceMode: 'Modo de tolerancia',
    toleranceValue: 'Tolerancia',
    toleranceCap: 'Límite de tolerancia',
    maxWords: 'Palabras por jugador',
    hint: 'Pista',
    justification: 'Justificación',
    mc_points_per_correct: 'Puntos por acierto',
    mc_penalty_per_incorrect: 'Penalización por fallo',
    mc_perfect_bonus: 'Bonus por respuesta perfecta',
    options: 'Opciones',
    optionText: 'Texto de la opción',
    isCorrect: 'Correcta',
    match_value: 'Pareja',
    option_image_url: 'Imagen de la opción',
    order_index: 'Posición',
    orderIndex: 'Posición',
    hotspotTolerance: 'Tolerancia del área',
    imageCredit: 'Crédito de la imagen',
    triangleTolerance: 'Tolerancia del triángulo'
};

// Tipo de error (con '_' en vez de '.') → texto de reserva (clave admin.import.err.<tipo>)
const _IMPORT_ERROR_TEXTS = {
    any_required: 'falta este dato',
    any_only: '«{value}» no es un valor admitido. Admitidos: {valids}',
    any_invalid: '«{value}» no está permitido',
    string_base: 'debe ser un texto',
    string_empty: 'está vacío',
    string_min: '«{excerpt}» tiene {length} caracteres y el mínimo es {limit}',
    string_max: '«{excerpt}» tiene {length} caracteres y el máximo es {limit}',
    string_pattern_base: '«{excerpt}» lleva caracteres no permitidos',
    string_uri: '«{excerpt}» no es una dirección válida',
    alternatives_match: '«{excerpt}» no es una dirección válida',
    alternatives_types: 'no tiene un formato válido',
    number_base: '«{value}» no es un número',
    number_integer: '{value} no es un número entero',
    number_min: 'vale {value} y el mínimo es {limit}',
    number_max: 'vale {value} y el máximo es {limit}',
    number_positive: 'vale {value} y debe ser mayor que 0',
    boolean_base: '«{value}» debe ser true o false',
    array_base: 'debe ser una lista',
    array_min: 'hay {count} y hacen falta al menos {limit}',
    array_max: 'hay {count} y el máximo es {limit}',
    array_unique: '«{value}» está repetido: es igual que el número {dupePos}',
    object_base: 'debe ser un objeto con sus campos',
    wordSearch_letters: '«{value}» solo puede llevar letras (sin espacios, números ni símbolos)',
    wordSearch_length: '«{value}» tiene {length} letras y cada palabra debe tener entre {min} y {max}',
    hotspot_image_required: 'necesita una imagen principal (tipo_contenido «imagen» y url_recurso)',
    hotspot_missing: 'falta marcar el área correcta sobre la imagen (hotspotArea)',
    hotspot_too_few_points: 'el área correcta necesita al menos {min} vértices',
    hotspot_too_many_points: 'el área correcta no puede tener más de {max} vértices',
    hotspot_bad_point: 'hay un vértice del área fuera de la imagen (x e y van de 0 a 1)',
    hotspot_bad_aspect: 'falta la proporción de la imagen del área',
    triangle_missing: 'falta la receta del triángulo (triangleRecipe)',
    triangle_bad_label: 'hay una etiqueta de ingrediente vacía o de más de 30 caracteres',
    triangle_duplicate_label: 'hay dos ingredientes con la misma etiqueta',
    triangle_bad_parts: 'los tres porcentajes deben ser números enteros que sumen 100',
    triangle_bad_source: 'la fuente del triángulo pasa de 200 caracteres',
    fillBlanks_mismatch: 'los huecos de la frase no coinciden con las palabras',
    scramble_length: 'la palabra «{value}» tiene {length} letras. Debe tener entre {min} y {max} letras.'
};

// Códigos de «Completa la frase» que ya explica el editor (fillblanks-editor.js, en 10 idiomas)
const _FILL_BLANKS_CODES = [
    'word_chars',
    'word_short',
    'word_long',
    'no_blanks',
    'too_many_blanks',
    'unbalanced',
    'marker_literal'
];

const _importT = (key, params, fallback) => _t(_IMPORT_KEY + key, params, fallback);

/** Texto acortado para citarlo dentro de una frase. */
function importExcerpt(text, max = IMPORT_EXCERPT_CHARS) {
    const flat = String(text ?? '')
        .replace(/\s+/g, ' ')
        .trim();
    return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

/** Nombre del tipo de pregunta en el idioma del panel (el id tal cual si no tiene traducción). */
function importQuestionTypeName(type) {
    if (typeof type !== 'string' || !/^[a-z_]{1,40}$/.test(type)) return null;
    return _t(`admin.q.type_${type}_short`, null, type);
}

/** Nombre del campo, o el campo tal cual entre comillas si no lo conoce. */
function importFieldName(field) {
    if (!field) return null;
    if (!Object.hasOwn(_IMPORT_FIELD_NAMES, field)) return `«${field}»`;
    return _importT(`field.${field}`, null, _IMPORT_FIELD_NAMES[field]);
}

function _importParams(facts) {
    const value = facts.value ?? '—';
    return {
        value,
        excerpt: importExcerpt(value),
        length: facts.length ?? '—',
        count: facts.count ?? 0,
        limit: facts.limit ?? '—',
        min: facts.min ?? '—',
        max: facts.max ?? '—',
        dupePos: Number.isInteger(facts.dupePos) ? facts.dupePos + 1 : '—',
        valids: Array.isArray(facts.valids) ? facts.valids.join(', ') : ''
    };
}

/** Texto propio del anagrama: las dos cotas a la vez, sin nombre de campo. */
function _scrambleLengthText(facts) {
    const params = { ..._importParams(facts), ...WORD_SCRAMBLE_LENGTH };
    return _importT('err.scramble_length', params, _IMPORT_ERROR_TEXTS.scramble_length);
}

function _fillBlanksText(facts, code) {
    if (_FILL_BLANKS_CODES.includes(code) && typeof fillBlanksErrorText === 'function') {
        return fillBlanksErrorText({ code, word: String(facts.value ?? '') });
    }
    return null;
}

/**
 * @param {{ type?: string, field?: string, message?: string, value?: *, length?: number, count?: number,
 *   limit?: number, min?: number, max?: number, dupePos?: number, valids?: Array }} facts - Datos del fallo
 * @returns {{ field: string|null, text: string }} Nombre del campo (null si el texto ya lo dice) y qué pasa
 */
function importErrorParts(facts) {
    const type = String(facts?.type || '');
    const isScrambleLength = facts.field === 'correctWord' && (type === 'string.min' || type === 'string.max');
    if (isScrambleLength) return { field: null, text: _scrambleLengthText(facts) };
    // Las reglas de la pregunta entera (ruta ['questions', n]) no son de un campo
    const isQuestionRule = /^(hotspot|triangle|fillBlanks)\./.test(type) && facts.field !== 'optionText';
    const field = isQuestionRule ? null : importFieldName(facts.field);
    const fillBlanks = type.startsWith('fillBlanks.') ? _fillBlanksText(facts, type.slice('fillBlanks.'.length)) : null;
    if (fillBlanks) return { field, text: fillBlanks };
    const code = type.replace(/\./g, '_');
    if (!Object.hasOwn(_IMPORT_ERROR_TEXTS, code)) {
        return { field, text: facts.message || _importT('err.unknown', null, 'no es válido') };
    }
    return { field, text: _importT(`err.${code}`, _importParams(facts), _IMPORT_ERROR_TEXTS[code]) };
}
