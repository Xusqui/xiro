/**
 * @fileoverview Filas de pregunta del selector de banco y del buscador del juego personalizado.
 * El «+» abre el menú de posición y nunca se bloquea: una pregunta puede estar varias veces en el
 * juego, y la marca «×N» dice cuántas.
 * @module admin/modules/custom-question-rows
 */

/** Veces que la pregunta está ya en el juego. */
function _customTimesInGame(questionId) {
    return window.XiroCustomInsert.countQuestionInGame(currentCustomGameQuestions, questionId);
}

/** Marca «×N» (nada si la pregunta no está en el juego). */
function _customTimesInGameBadge(times) {
    if (!times) return '';
    const title = _t('admin.custom.times_in_game', null, 'En el juego {n} veces').replace('{n}', String(times));
    return ` <span class="xiro-times-in-game" data-times-in-game="${times}" title="${escapeHtml(title)}">×${times}</span>`;
}

/** Línea de respuesta correcta (o etiqueta de encuesta) bajo el enunciado. */
function _customAnswerLine(q, extraClass) {
    const correctDisplay = formatCorrectAnswerDisplayFrontend(extractCorrectAnswerFrontend(q));
    return `<p class="text-xs text-green-600 ${extraClass}"><i class="fas fa-check-circle mr-1"></i>${surveyAnswerLabel(q.question_type) || escapeHtml(correctDisplay)}</p>`;
}

/** Contenedor de la fila: verde si la pregunta ya está en el juego. */
function _customRowClass(times) {
    return times ? 'border-green-300 bg-green-50' : 'border-slate-200';
}

/**
 * Fila de una pregunta del banco seleccionado.
 * @param {Object} q - Pregunta del banco (API /api/banks/:id)
 * @returns {string} HTML
 */
function customBankQuestionRowHtml(q) {
    const times = _customTimesInGame(q.id);
    return `
                <div class="bg-slate-50 p-4 rounded-xl border-2 ${_customRowClass(times)}">
                    <div class="flex items-start gap-4">
                        <button type="button"
                            data-admin-click="abrirMenuInsercion(this, 'banco', ${Number(q.id)})"
                            class="mt-1 bg-blue-600 hover:bg-blue-700 text-white w-8 h-8 rounded-full flex items-center justify-center transition text-sm flex-shrink-0">
                            <i class="fas fa-plus" aria-hidden="true"></i>
                        </button>
                        <div class="flex-1">
                            <p class="font-medium text-sm text-slate-800">${escapeHtml(displayQuestionTextFrontend(q))}${_customTimesInGameBadge(times)}</p>
                            ${_customAnswerLine(q, 'mt-1')}
                        </div>
                    </div>
                </div>
            `;
}

/**
 * Fila de un resultado del buscador (el clic lo atiende la delegación de buscar-preguntas.js).
 * @param {Object} q - Resultado de /api/questions/search
 * @returns {string} HTML
 */
function customSearchQuestionRowHtml(q) {
    const times = _customTimesInGame(q.id);
    return `
            <div class="bg-slate-50 p-4 rounded-xl border-2 ${_customRowClass(times)}">
                <div class="flex items-start gap-4">
                    <button type="button"
                        data-busqueda-action="add-question"
                        data-question-id="${Number(q.id)}"
                        class="mt-1 flex-shrink-0 bg-blue-600 hover:bg-blue-700 text-white w-8 h-8 rounded-full flex items-center justify-center transition text-sm"
                        title="Añadir al juego">
                        <i class="fas fa-plus" aria-hidden="true"></i>
                    </button>
                    <div class="flex-1 min-w-0">
                        <span class="text-xs font-bold text-plum-700 bg-plum-100 px-2 py-0.5 rounded">${escapeHtml(q.bank_name)}</span>
                        <p class="font-medium text-sm text-slate-800 mt-1">${escapeHtml(displayQuestionTextFrontend(q))}${_customTimesInGameBadge(times)}</p>
                        ${_customAnswerLine(q, 'mt-0.5')}
                    </div>
                </div>
            </div>
        `;
}
