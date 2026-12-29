// Textos del diálogo «Importar juego» (.xirogame): cada error del servidor como «dónde: qué»,
// p. ej. «Elemento 12 · Diapositiva libre · imagen 3: la imagen o el audio no es válido».
// Las posiciones vienen desde 1 (como en el editor). Códigos: docs/CUSTOM_GAME_PACKAGE.md.

const XIROGAME_ERRORS_SHOWN = 50;
const _XG_KEY = 'admin.custom.package.';

const _XIROGAME_SLIDE_LABELS = {
    canvas: 'Diapositiva libre',
    howto: 'Instrucciones',
    video: 'Vídeo',
    text: 'Texto',
    image: 'Imagen',
    'text-image': 'Texto e imagen',
    comment: 'Actividad libre',
    info: 'Información'
};

// Campo del sitio con recurso → [clave, texto de reserva]
const _XIROGAME_FIELD_LABELS = {
    image_url: ['where.cover', 'portada'],
    url_recurso: ['where.main_media', 'imagen o audio principal'],
    question_image_url: ['where.question_image', 'imagen del enunciado'],
    option_image_url: ['where.picture', 'imagen'],
    slide_image: ['where.picture', 'imagen'],
    background: ['where.background', 'fondo']
};

const _XIROGAME_ERROR_TEXTS = {
    not_a_game_package: 'El archivo no es un juego de XiRo!',
    too_new: 'El archivo es de una versión más reciente de XiRo!',
    bad_envelope: 'El archivo está incompleto o mal formado',
    bad_game: 'Un ajuste del juego no es válido',
    bad_question: 'La pregunta no es válida',
    bad_slide: 'La diapositiva no es válida',
    unknown_item: 'Tipo de elemento desconocido',
    missing_question: 'Apunta a una pregunta que no está en el archivo ({index})',
    bad_media_entry: 'El recurso está dañado o es de un tipo no admitido',
    missing_media: 'Falta el recurso {key} en el archivo',
    external_media: 'La imagen o el audio no va dentro del archivo',
    media_unsupported: 'La imagen o el audio no es válido',
    media_too_large: 'El recurso pasa de {maxMb} MB',
    media_not_allowed_here: 'Ese tipo de recurso no se admite aquí',
    media_unsafe_svg: 'El SVG lleva contenido no permitido',
    decision_tree_needs_v2: 'El archivo trae caminos pero no es del formato 2'
};

const _xgT = (key, params, fallback) => _t(_XG_KEY + key, params, fallback);

/** Partes de la ubicación, de lo general a lo concreto. */
function _xirogameWhereParts(where) {
    const w = where || {};
    const parts = [];
    if (w.section === 'game') parts.push(_xgT('where.game', null, 'Ajustes del juego'));
    if (w.media) parts.push(_xgT('where.media', { key: w.media }, 'Recurso {key}'));
    if (w.item) parts.push(_xgT('where.item', { n: w.item }, 'Elemento {n}'));
    if (Object.hasOwn(_XIROGAME_SLIDE_LABELS, w.slide_type || '')) {
        parts.push(_xgT(`slide.${w.slide_type}`, null, _XIROGAME_SLIDE_LABELS[w.slide_type]));
    }
    if (w.bank_question) {
        const label = _xgT('where.question', { n: w.bank_question }, 'Pregunta {n}');
        parts.push(w.question ? `${label} «${w.question}»` : label);
        const typeName = typeof importQuestionTypeName === 'function' ? importQuestionTypeName(w.question_type) : null;
        if (typeName) parts.push(typeName);
    }
    if (w.option) parts.push(_xgT('where.option', { n: w.option }, 'opción {n}'));
    if (w.element) {
        parts.push(
            w.field === 'src'
                ? _xgT('where.image', { n: w.element }, 'imagen {n}')
                : _xgT('where.object', { n: w.element }, 'objeto {n}')
        );
    } else if (Object.hasOwn(_XIROGAME_FIELD_LABELS, w.field || '')) {
        const [key, fallback] = _XIROGAME_FIELD_LABELS[w.field];
        parts.push(_xgT(key, null, fallback));
    }
    return parts;
}

/** Qué pasa: el texto del código y, si el servidor lo da, su detalle (los de Joi). */
function _xirogameErrorMessage(error) {
    const params = error.params || {};
    if (!Object.hasOwn(_XIROGAME_ERROR_TEXTS, error.code || '')) return params.message || error.code || '';
    const text = _xgT(`error.${error.code}`, params, _XIROGAME_ERROR_TEXTS[error.code]);
    return params.message ? `${text}: ${params.message}` : text;
}

/**
 * Error del mapa de caminos (formato 2): el mismo texto que da el mapa del editor, con el paso nombrado
 * por su elemento del archivo («Elemento 3») o, si no lo tiene, por su clave.
 */
function _xirogameTreeLine(error) {
    const where = error.where || {};
    const step = where.item ? _xgT('where.item', { n: where.item }, 'Elemento {n}') : where.node || '';
    const params = { ...(error.params || {}), step, option: where.option };
    const fallback = _xgT('error.bad_decision_tree', null, '«{step}»: el mapa de caminos no es válido');
    return _t(`admin.decisions.error.${params.reason}`, params, fallback.replace('{step}', step));
}

/**
 * Fallo de Joi con sus datos (validation/error-facts.js): explicado en el idioma del panel
 * (import-error-text.js), con el campo si el sitio no lo nombra ya. null si no trae datos.
 */
function _xirogameFactsMessage(error) {
    const params = error.params || {};
    if (!params.type || typeof importErrorParts !== 'function') return null;
    const { field, text } = importErrorParts(params);
    const where = error.where || {};
    const siteNamesField = Boolean(where.element) || Object.hasOwn(_XIROGAME_FIELD_LABELS, where.field || '');
    return { field: siteNamesField ? null : field, text };
}

/**
 * @param {{code: string, params?: Object, where?: Object}} error - Error de GAME_PACKAGE_REJECTED
 * @returns {string} «dónde: qué» en texto plano (quien lo pinta lo escapa)
 */
function xirogameErrorLine(error) {
    if (error && error.code === 'bad_decision_tree') return _xirogameTreeLine(error);
    const parts = _xirogameWhereParts(error && error.where);
    const facts = _xirogameFactsMessage(error || {});
    if (facts?.field) parts.push(facts.field);
    const message = facts ? facts.text : _xirogameErrorMessage(error || {});
    return parts.length > 0 ? `${parts.join(' · ')}: ${message}` : message;
}

/**
 * @param {Array<Object>} errors - Errores recibidos (como mucho 200)
 * @param {number} total - Errores que encontró el servidor
 * @returns {{lines: string[], more: number}} Las 50 primeras líneas y cuántos quedan sin enseñar
 */
function xirogameErrorList(errors, total) {
    const list = Array.isArray(errors) ? errors : [];
    const shown = list.slice(0, XIROGAME_ERRORS_SHOWN);
    return { lines: shown.map(xirogameErrorLine), more: Math.max(0, (Number(total) || list.length) - shown.length) };
}

/**
 * @param {Array<Object>} errors - Errores recibidos
 * @param {number} total - Errores que encontró el servidor
 * @returns {string} Una línea por error recibido y, si no llegaron todos, cuántos faltan
 */
function xirogameErrorsCopyText(errors, total) {
    const list = Array.isArray(errors) ? errors : [];
    const lines = list.map(xirogameErrorLine);
    const missing = (Number(total) || list.length) - list.length;
    if (missing > 0) lines.push(_xgT('more', { n: missing }, 'y {n} más'));
    return lines.join('\n');
}

/**
 * Texto de un fallo que no es la lista de errores (tamaño, formato, versión, servidor).
 * @param {number} status - Estado HTTP
 * @param {Object} body - Respuesta JSON del servidor
 * @returns {string}
 */
function xirogameFailureText(status, body) {
    const code = body && body.code;
    if (status === 413 || code === 'GAME_PACKAGE_TOO_LARGE') {
        return _xgT('error_too_large', null, 'El archivo pasa de 100 MB');
    }
    if (code === 'GAME_PACKAGE_INVALID' || code === 'GAME_PACKAGE_NO_FILE') {
        return _xgT('error_invalid', null, 'El archivo no es un juego de XiRo! o está dañado');
    }
    if (code === 'GAME_PACKAGE_TOO_NEW') {
        return _xgT(
            'error_too_new',
            null,
            'El archivo se creó con una versión más reciente de XiRo!: actualiza esta instalación para importarlo'
        );
    }
    return (body && body.error) || _xgT('error_generic', null, 'No se ha podido importar el juego');
}
