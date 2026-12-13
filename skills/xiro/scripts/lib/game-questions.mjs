/**
 * Preguntas de un juego: se escriben como las de un banco (references/banco.md), pero con sus imágenes
 * y audios como archivos, y se pasan al formato de `bank.questions` de un .xirogame (questionSchema de XiRo).
 */

import { validateQuestionWithFiles } from './bank.mjs';
import { SpecError, isObj, clean, unknownKeys } from './spec-values.mjs';

// Campos de una pregunta del spec. El selftest falla si XiRo añade uno que aquí falte
export const QUESTION_KEYS = [
    'question_text', 'type', 'tipo_contenido', 'url_recurso', 'question_image_url', 'time_limit', 'options', 'hint', 'justification', 'image_credit',
    'correctAnswer', 'maxPoints', 'max_points', 'toleranceMode', 'toleranceValue', 'toleranceCap', 'correctWord', 'max_words',
    'mc_points_per_correct', 'mc_penalty_per_incorrect', 'mc_perfect_bonus', 'hotspot_area', 'hotspot_tolerance', 'triangle_recipe', 'triangle_tolerance'
];
const OPTION_KEYS = ['option_text', 'is_correct', 'justification', 'order_index', 'match_value', 'option_image_url'];

// Campos que en el paquete se llaman de otra forma que en el JSON de bancos
export const PACKAGE_KEY_BY_FIELD = {
    question_text: 'questionText', image_credit: 'imageCredit', max_points: 'maxPoints', max_words: 'maxWords',
    hotspot_area: 'hotspotArea', hotspot_tolerance: 'hotspotTolerance', triangle_recipe: 'triangleRecipe', triangle_tolerance: 'triangleTolerance',
    option_text: 'optionText', is_correct: 'isCorrect'
};

const isSet = value => value !== null && value !== undefined && value !== '';

/** Copia con las claves del paquete y sin los campos vacíos. */
function renamed(fields) {
    return Object.fromEntries(
        Object.entries(fields)
            .filter(([, value]) => isSet(value))
            .map(([key, value]) => [PACKAGE_KEY_BY_FIELD[key] || key, value])
    );
}

/** Vértice [x, y] en las unidades de la imagen → { x, y } entre 0 y 1. */
function unitPoint(point, index, frame, where) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
        throw new SpecError(`${where}: el vértice ${index + 1} debe ser [x, y] en píxeles de la imagen`);
    }
    const x = (point[0] - frame.x) / frame.w;
    const y = (point[1] - frame.y) / frame.h;
    if (x < 0 || x > 1 || y < 0 || y > 1) {
        throw new SpecError(`${where}: el vértice ${index + 1} (${point.join(', ')}) cae fuera de la imagen, que mide ${frame.w}×${frame.h}`);
    }
    return { x, y };
}

function hotspotArea(area, frame, where) {
    if (!isObj(area) || !Array.isArray(area.points)) throw new SpecError(`${where}: debe ser { "points": [[x, y], …] }, en píxeles de la imagen`);
    unknownKeys(clean(area), ['points'], where);
    return { points: area.points.map((point, i) => unitPoint(point, i, frame, where)), aspect: frame.aspect };
}

async function optionFrom(option, index, media, where) {
    const label = `${where} · opción ${index + 1}`;
    const input = clean(option);
    unknownKeys(input, OPTION_KEYS, label);
    const image = isSet(input.option_image_url) ? await media.image(input.option_image_url, `${label} · option_image_url`) : null;
    return { ...renamed({ ...input, option_image_url: image && image.ref }), isCorrect: input.is_correct === true };
}

/**
 * @param {Object} raw - Pregunta del spec
 * @param {import('./game-media.mjs').GameMedia} media
 * @param {string} where - «Elemento 3», para los mensajes
 * @returns {Promise<{question: Object, area: Object|null}>} area: imagen y polígono de «Toca la imagen», para la vista previa
 */
export async function questionFrom(raw, media, where) {
    if (!isObj(raw)) throw new SpecError(`${where}: "question" debe ser un objeto`);
    const input = clean(raw);
    unknownKeys(input, QUESTION_KEYS, where);
    const errors = validateQuestionWithFiles(input, where);
    if (errors.length) throw new SpecError(errors.join('\n'));
    const { options, ...fields } = input;
    const main = isSet(input.url_recurso) ? await media.resource(input.url_recurso, `${where} · url_recurso`) : null;
    const extra = isSet(input.question_image_url) ? await media.image(input.question_image_url, `${where} · question_image_url`) : null;
    if (input.type === 'hotspot' && main.kind !== 'imagen') throw new SpecError(`${where} · url_recurso: «Toca la imagen» necesita una imagen, no un audio`);
    const area = input.type === 'hotspot' ? hotspotArea(input.hotspot_area, main.frame, `${where} · hotspot_area`) : null;
    const question = renamed({
        ...fields,
        tipo_contenido: main ? main.kind : 'texto',
        url_recurso: main && main.ref,
        question_image_url: extra && extra.ref,
        hotspot_area: area
    });
    if (Array.isArray(options)) question.options = await Promise.all(options.map((option, i) => optionFrom(option, i, media, where)));
    return { question, area: area && { ...area, mime: main.mime, buffer: main.buffer } };
}
