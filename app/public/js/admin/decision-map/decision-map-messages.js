/**
 * @fileoverview Textos del editor de caminos: título y tipo de cada elemento del juego y el aviso de
 * cada código de validateDecisionTree (core/decision-tree.js). Claves admin.decisions.*; el texto en
 * castellano es la reserva.
 */

const ERROR_FALLBACKS = {
    bad_tree: 'El mapa está dañado: desactiva y vuelve a activar el juego con decisiones',
    too_many_nodes: 'Demasiados pasos (máximo {max})',
    bad_node_key: 'Hay un paso con una clave no válida',
    bad_node: '«{step}»: el paso está dañado',
    missing_start: 'Falta el paso de inicio',
    node_without_item: 'Un paso del mapa ya no está en el juego',
    item_without_node: '«{step}» no está en el mapa',
    type_not_allowed: '«{step}»: este tipo no se admite en juegos con decisiones',
    options_changed: '«{step}»: la encuesta cambió en el banco; revisa sus opciones',
    option_without_text: '«{step}»: la opción {option} no tiene texto',
    missing_destination: '«{step}»: la opción {option} no tiene destino',
    missing_next: '«{step}»: falta el paso siguiente',
    unknown_destination: '«{step}»: la opción {option} lleva a un paso que ya no existe',
    unknown_next: '«{step}»: el paso siguiente ya no existe',
    cycle: '«{step}»: forma un bucle',
    unreachable: '«{step}»: no se llega desde el inicio'
};
// Sin número de opción, estos avisos hablan del destino único
const SINGLE_NEXT_CODES = { missing_destination: 'missing_next', unknown_destination: 'unknown_next' };

const TYPE_LABELS = {
    survey: ['type_survey', 'Encuesta'],
    survey_multiple: ['type_survey_multiple', 'Múltiple'],
    word_cloud: ['type_word_cloud', 'Nube'],
    howto: ['type_howto', 'Instrucciones'],
    video: ['type_video', 'Vídeo'],
    comment: ['type_comment', 'Actividad']
};

const text = (key, fallback, vars) => _t(`admin.decisions.${key}`, vars || null, fallback);

/**
 * @param {{code: string, params: Object, where: {node?: string, option?: number}}} error
 * @param {(nodeKey: string) => string} titleOf - Título del elemento de cada paso
 * @returns {string}
 */
export function errorText(error, titleOf) {
    const node = error.where?.node || error.params?.node || '';
    const isSingleNext = error.where?.option === undefined && Object.hasOwn(SINGLE_NEXT_CODES, error.code);
    const code = isSingleNext ? SINGLE_NEXT_CODES[error.code] : error.code;
    const vars = { ...error.params, step: node ? titleOf(node) : '', option: error.where?.option ?? '' };
    return _t(`admin.decisions.error.${code}`, vars, ERROR_FALLBACKS[code] ?? code);
}

const singleLine = value => String(value || '').replace(/\s+/g, ' ').trim();

/**
 * Título de una diapositiva libre sacado de su lienzo, porque estas no guardan slide_title: el texto
 * visible con rol de título o, si no hay, el de letra más grande (a igualdad, el primero).
 * @param {{elements?: Array<Object>}|null|undefined} canvas - slide_canvas del elemento
 * @returns {string} '' si el lienzo no tiene ningún texto visible
 */
function canvasTextTitle(canvas) {
    const texts = (canvas?.elements || []).filter(el => el?.type === 'text' && !el.hidden && singleLine(el.props?.text));
    const titled = texts.find(el => el.role === 'title');
    const biggest = texts.reduce((best, el) => (!best || (el.props.size || 0) > (best.props.size || 0) ? el : best), null);
    const chosen = titled || biggest;
    return chosen ? singleLine(chosen.props.text) : '';
}

/** Título que el editor muestra de un elemento del juego. */
export function itemTitle(item) {
    if (!item) return '?';
    const own = (item.slide_type === 'question' ? item.question_text : item.slide_title) || '';
    if (own.trim()) return own.trim();
    const canvasTitle = canvasTextTitle(item.slide_canvas);
    if (canvasTitle) return canvasTitle;
    if (item.slide_type === 'howto') return text('type_howto', 'Instrucciones');
    if (item.slide_type === 'video') return text('type_video', 'Vídeo');
    return text('untitled', 'Diapositiva sin título');
}

/** Etiqueta corta del tipo (chip de la parada y del panel). */
export function typeLabel(item) {
    if (!item) return '';
    const type = item.slide_type === 'question' ? item.question_type : item.slide_type;
    if (Object.hasOwn(TYPE_LABELS, type)) return text(...TYPE_LABELS[type]);
    return item.slide_type === 'question' ? text('type_question', 'Pregunta') : text('type_slide', 'Diapositiva');
}
