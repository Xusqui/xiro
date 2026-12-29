// «Importar preguntas» (banco JSON): cada problema del archivo en una línea precisa, en el idioma
// del panel y sin repetir: qué pregunta (número, tipo y enunciado), qué opción y campo, qué valor
// trae y qué se esperaba. Cubre el JSON roto, el archivo sin forma de banco, los fallos de
// validación del servidor (fields de validateBody) y los recursos media: que no se pudieron subir.
// Textos de cada fallo: import-error-text.js.

const _BANK_IMPORT_KEY = 'admin.import.';
const _WORD_OPTION_TYPES = ['word_search', 'fill_blanks'];
const _PIN_OWNERS = {
    bank: 'un banco de preguntas',
    game: 'un juego',
    custom_game: 'un juego personalizado',
    quiz: 'un quiz'
};

const _bankT = (key, params, fallback) => _t(_BANK_IMPORT_KEY + key, params, fallback);
const _isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** «Pregunta 3 (Anagrama) «¿Enunciado…?»»; sin tipo si el tipo es justo lo que falla. */
function _questionPlace(index, question, hideType) {
    const typeName = hideType ? null : importQuestionTypeName(question?.type);
    const text = importExcerpt(question?.questionText);
    let place = _bankT('where.question', { n: index + 1 }, 'Pregunta {n}');
    if (typeName) place += ` (${typeName})`;
    if (text) place += ` «${text}»`;
    return place;
}

/** «opción 3», o «palabra 3» en la sopa de letras y en «Completa la frase». */
function _optionPlace(path, question) {
    if (path[2] !== 'options' || !Number.isInteger(path[3])) return null;
    const n = path[3] + 1;
    return _WORD_OPTION_TYPES.includes(question?.type)
        ? _bankT('where.word', { n }, 'palabra {n}')
        : _bankT('where.option', { n }, 'opción {n}');
}

function _fieldLine(fieldFacts, questions, typeErrors) {
    const path = Array.isArray(fieldFacts.path) ? fieldFacts.path : [];
    const index = path[0] === 'questions' && Number.isInteger(path[1]) ? path[1] : null;
    const parts = importErrorParts(fieldFacts);
    const places = [];
    if (index === null) places.push(_bankT('where.bank', null, 'Banco'));
    else
        places.push(
            _questionPlace(index, questions[index], typeErrors.has(index)),
            _optionPlace(path, questions[index])
        );
    // Con la ruta ['questions', n] el fallo es de la pregunta entera: no hay campo que nombrar
    if (parts.field && !(index !== null && path.length === 2)) places.push(parts.field);
    return `${places.filter(Boolean).join(' · ')}: ${parts.text}`;
}

function _pinDuplicateLine(params) {
    const owner = Object.hasOwn(_PIN_OWNERS, params?.conflictType || '')
        ? _bankT(`pin_owner.${params.conflictType}`, null, _PIN_OWNERS[params.conflictType])
        : _bankT('pin_owner.other', null, 'otro elemento');
    return _bankT('pin_duplicate', { pin: params?.pin ?? '', owner }, 'El PIN «{pin}» ya lo usa {owner}: elige otro');
}

/**
 * @param {{ fields?: Array<Object>, code?: string, params?: Object, message?: string, error?: string }} body
 *   Respuesta de error de /api/banks/save-all
 * @param {{ questions?: Array<Object> }} bank - Banco enviado (las posiciones de fields apuntan a él)
 * @returns {string[]} Una línea por problema, sin repetir (texto plano: quien la pinta la escapa)
 */
function bankImportErrorLines(body, bank) {
    const questions = Array.isArray(bank?.questions) ? bank.questions : [];
    if (body?.code === 'PIN_DUPLICATE') return [_pinDuplicateLine(body.params)];
    const fields = Array.isArray(body?.fields) ? body.fields.filter(_isPlainObject) : [];
    if (fields.length === 0) {
        return [body?.message || body?.error || _bankT('error_unknown', null, 'Error desconocido')];
    }
    const typeErrors = new Set(
        fields.filter(f => f.path?.[0] === 'questions' && f.path[2] === 'type').map(f => f.path[1])
    );
    return [...new Set(fields.map(f => _fieldLine(f, questions, typeErrors)))];
}

/** Problemas de las preguntas de una lista no vacía: cada una que no es un objeto. */
function _questionShapeProblems(questions) {
    const problems = [];
    questions.forEach((question, i) => {
        if (_isPlainObject(question)) return;
        problems.push(
            _bankT(
                'file_bad_question',
                { n: i + 1 },
                'La pregunta {n} no es un objeto con sus campos (questionText, type, options…)'
            )
        );
    });
    return problems;
}

/** El archivo es otra cosa (lista, juego, diapositiva): un único aviso, o null. */
function _notABankProblem(parsed) {
    if (Array.isArray(parsed)) {
        return _bankT(
            'file_is_list',
            null,
            'El archivo es una lista: un banco es un objeto con «name», «language» y «questions» (la lista de preguntas)'
        );
    }
    if (!_isPlainObject(parsed)) {
        return _bankT(
            'file_not_bank',
            null,
            'El archivo no es un banco de preguntas: debe ser un objeto con «name» y «questions»'
        );
    }
    if (parsed.format === 'xiro-game') {
        return _bankT(
            'file_is_game',
            null,
            'Es un juego completo (.xirogame): impórtalo en Juegos personalizados con «Importar juego»'
        );
    }
    if (parsed.format === 'xiro-slide') {
        return _bankT(
            'file_is_slide',
            null,
            'Es una diapositiva (.xiroslide): impórtala desde el editor de diapositivas libres'
        );
    }
    return null;
}

/**
 * Problemas de forma de un archivo ya leído como JSON, antes de enviarlo.
 * @param {*} parsed - Contenido del archivo
 * @returns {string[]} Vacío si tiene forma de banco
 */
function bankFileProblems(parsed) {
    const notABank = _notABankProblem(parsed);
    if (notABank) return [notABank];
    const problems = [];
    if (typeof parsed.name !== 'string' || parsed.name.trim() === '') {
        problems.push(_bankT('file_no_name', null, 'Falta el nombre del banco («name»)'));
    }
    if (!Array.isArray(parsed.questions)) {
        problems.push(_bankT('file_no_questions', null, 'Falta la lista «questions» con las preguntas'));
    } else if (parsed.questions.length === 0) {
        problems.push(
            _bankT(
                'file_empty_questions',
                null,
                'La lista «questions» está vacía: el banco necesita al menos una pregunta'
            )
        );
    } else {
        problems.push(..._questionShapeProblems(parsed.questions));
    }
    return problems;
}

/** Línea y columna (desde 1) del fallo, sacadas del mensaje del navegador. */
function _jsonErrorWhere(message, source) {
    const lineColumn = /line (\d+) column (\d+)/i.exec(message);
    if (lineColumn) return { line: Number(lineColumn[1]), column: Number(lineColumn[2]) };
    const position = /position (\d+)/i.exec(message);
    if (!position) return null;
    const before = source.slice(0, Number(position[1])).split('\n');
    return { line: before.length, column: before[before.length - 1].length + 1 };
}

/**
 * @param {Error} error - Error de JSON.parse
 * @param {string} text - Contenido del archivo
 * @returns {string} Dónde está el fallo (línea, columna y texto cercano) y el detalle del navegador
 */
function jsonSyntaxErrorText(error, text) {
    const source = String(text ?? '');
    if (source.trim() === '') return _bankT('json_empty', null, 'El archivo está vacío');
    const detail = String(error?.message || '');
    const where = _jsonErrorWhere(detail, source);
    if (!where) return _bankT('json_invalid', { detail }, 'El archivo no es un JSON válido ({detail})');
    const lineText = source.split('\n')[where.line - 1] || '';
    const near = lineText.slice(Math.max(0, where.column - 21), where.column + 19).trim();
    return _bankT(
        'json_invalid_at',
        { ...where, near, detail },
        'El archivo no es un JSON válido: hay un error en la línea {line}, columna {column}, cerca de «{near}» ({detail})'
    );
}

/** Dónde se usa un recurso: «portada», «pregunta 2», «preguntas 2, 5». */
function _mediaPlaces(bank, ref) {
    const places = bank.image_url === ref ? [_bankT('where.cover', null, 'portada')] : [];
    const needle = JSON.stringify(ref);
    const numbers = (Array.isArray(bank.questions) ? bank.questions : [])
        .map((question, i) => (JSON.stringify(question ?? null).includes(needle) ? i + 1 : null))
        .filter(Boolean);
    if (numbers.length === 1) places.push(_bankT('where.question_lower', { n: numbers[0] }, 'pregunta {n}'));
    if (numbers.length > 1)
        places.push(_bankT('where.questions_lower', { list: numbers.join(', ') }, 'preguntas {list}'));
    return places.join(', ');
}

/**
 * @param {Object} bank - Banco del archivo, con su tabla media y las referencias media:<clave>
 * @param {string[]} failedKeys - Claves que no se pudieron subir (restoreBankMedia)
 * @returns {string} Aviso y una línea por recurso: dónde se usa y por qué falló
 */
function bankMediaFailedText(bank, failedKeys) {
    const table = _isPlainObject(bank?.media) ? bank.media : {};
    const lines = failedKeys.map(key => {
        const ref = `media:${key}`;
        const places = _mediaPlaces(bank || {}, ref);
        const reason = Object.hasOwn(table, key)
            ? _bankT('media_rejected', null, 'el servidor no lo ha aceptado (tipo o tamaño no admitido)')
            : _bankT('media_missing', null, 'no está en la tabla «media» del archivo');
        return places ? `${ref} (${places}): ${reason}` : `${ref}: ${reason}`;
    });
    const summary = _t(
        'admin.tools.upload_media_failed',
        { n: failedKeys.length },
        'No se han podido subir {n} imagen(es) o audio(s) del archivo: esas preguntas se han guardado sin ellos.'
    );
    return [summary, ...lines].join('\n');
}
