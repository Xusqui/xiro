// Editor de preguntas del admin: sección de «El Triángulo» (tres ingredientes que suman 100) y
// su validación. Los campos de ida y vuelta están en triangle-fields.js.

const TRIANGLE_INGREDIENTS = [0, 1, 2];

/** Valores que el editor necesita; los porcentajes nacen vacíos para obligar a escribirlos. */
function applyTriangleDefaults(q) {
    const limits = window.XiroTriangle.LIMITS;
    if (!q.triangleRecipe) q.triangleRecipe = { labels: ['', '', ''], parts: [null, null, null], source: '' };
    if (q.triangleTolerance == null) q.triangleTolerance = limits.DEFAULT_TOLERANCE;
    if (q.maxPoints == null) q.maxPoints = limits.DEFAULT_MAX_POINTS;
}

function _triangleSumText(parts) {
    const sum = parts.reduce((total, part) => total + (part || 0), 0);
    return _t('admin.q.tri_sum', { n: sum }, 'Suma: {n} de 100');
}

// Sin saber nada se puede pulsar el centro: avisa si con eso se ganaría más de la mitad de los puntos
function _isTriangleCenterGenerous(q) {
    const parts = q.triangleRecipe.parts;
    if (!parts.every(part => typeof part === 'number')) return false;
    return window.XiroTriangle.deviation(parts, [33, 33, 34]) < q.triangleTolerance / 2;
}

function _triangleFieldHtml({ id, label, type, value, attrs }) {
    return `
                                <div>
                                    <label class="xq-label" for="${id}">${label}</label>
                                    <input type="${type}" id="${id}" value="${escapeHtml(value ?? '')}" class="xq-field" ${attrs}>
                                </div>`;
}

function _triangleIngredientHtml(q, qIdx, i) {
    const { labels, parts } = q.triangleRecipe;
    const { MAX_LABEL_LENGTH } = window.XiroTriangle.LIMITS;
    const name = _triangleFieldHtml({
        id: `tri-label-${qIdx}-${i}`,
        label: _t('admin.q.tri_label', { n: i + 1 }, 'Ingrediente {n}'),
        type: 'text',
        value: labels[i],
        attrs: `maxlength="${MAX_LABEL_LENGTH}" data-admin-input="setTriangleLabel(${qIdx}, ${i}, this.value)"`
    });
    const part = _triangleFieldHtml({
        id: `tri-part-${qIdx}-${i}`,
        label: _t('admin.q.tri_part', { n: i + 1 }, 'Porcentaje del ingrediente {n}'),
        type: 'number',
        value: parts[i],
        attrs: `min="0" max="100" step="1" data-admin-input="setTrianglePart(${qIdx}, ${i}, this.value)"`
    });
    return `<div class="xq-fields-2">${name}${part}</div>`;
}

function _triangleScoringHtml(q, qIdx) {
    const tolerance = _triangleFieldHtml({
        id: `tri-tolerance-${qIdx}`,
        label: _t('admin.q.tri_tolerance_label', null, 'Sin puntos a partir de (puntos de desviación)'),
        type: 'number',
        value: q.triangleTolerance,
        attrs: `min="1" max="100" step="1" data-admin-input="setTriangleTolerance(${qIdx}, this.value)"`
    });
    const points = _triangleFieldHtml({
        id: `tri-points-${qIdx}`,
        label: _t('admin.q.num_points_label', null, 'Puntos máximos'),
        type: 'number',
        value: q.maxPoints,
        attrs: `min="1" step="1" data-admin-input="preguntasData[${qIdx}].maxPoints = Math.max(1, parseInt(this.value) || 0)"`
    });
    const source = _triangleFieldHtml({
        id: `tri-source-${qIdx}`,
        label: _t('admin.q.tri_source_label', null, 'Fuente del dato (opcional)'),
        type: 'text',
        value: q.triangleRecipe.source,
        attrs: `maxlength="${window.XiroTriangle.LIMITS.MAX_SOURCE_LENGTH}" data-admin-input="setTriangleSource(${qIdx}, this.value)"`
    });
    return `<div class="xq-fields-2">${tolerance}${points}</div>${source}`;
}

/** Sección de la tarjeta de una pregunta «El Triángulo». */
function triangleEditorSectionHtml(q, qIdx) {
    applyTriangleDefaults(q);
    const warning = _t('admin.q.tri_center_warning', null, 'Casi a partes iguales: quien pulse el centro sin saberlo puntuará alto');
    const body = `
                        ${TRIANGLE_INGREDIENTS.map(i => _triangleIngredientHtml(q, qIdx, i)).join('')}
                        <p class="xq-hint" id="tri-sum-${qIdx}" aria-live="polite">${_triangleSumText(q.triangleRecipe.parts)}</p>
                        <p class="xq-hint xq-card__missing" id="tri-warn-${qIdx}" role="status"${_isTriangleCenterGenerous(q) ? '' : ' hidden'}>${warning}</p>
                        ${_triangleScoringHtml(q, qIdx)}`;
    return questionSectionHtml(
        _t('admin.q.tri_section_title', null, 'Receta'),
        _t('admin.q.tri_section_hint', null, 'Tres ingredientes con porcentajes que suman 100.'),
        body
    );
}

// Sin redibujar la tarjeta: el campo que se está escribiendo perdería el foco
function _refreshTriangleNotes(qIdx) {
    const q = preguntasData[qIdx];
    document.getElementById(`tri-sum-${qIdx}`).textContent = _triangleSumText(q.triangleRecipe.parts);
    document.getElementById(`tri-warn-${qIdx}`).hidden = !_isTriangleCenterGenerous(q);
}

function setTriangleLabel(qIdx, i, value) {
    preguntasData[qIdx].triangleRecipe.labels[i] = value;
}

function setTrianglePart(qIdx, i, rawValue) {
    preguntasData[qIdx].triangleRecipe.parts[i] = rawValue === '' ? null : Number(rawValue);
    _refreshTriangleNotes(qIdx);
}

function setTriangleTolerance(qIdx, rawValue) {
    preguntasData[qIdx].triangleTolerance = window.XiroTriangle.normalizeTolerance(rawValue);
    _refreshTriangleNotes(qIdx);
}

function setTriangleSource(qIdx, value) {
    preguntasData[qIdx].triangleRecipe.source = value;
}

function _triangleLabelProblem(labels, qIdx) {
    const names = labels.map(label => String(label || '').trim().toLowerCase());
    const empty = names.indexOf('');
    if (empty >= 0) return { fieldId: `tri-label-${qIdx}-${empty}`, key: 'admin.q.err_tri_label', fallback: 'Falta el nombre de un ingrediente' };
    const repeated = names.findIndex((name, i) => names.indexOf(name) !== i);
    if (repeated < 0) return null;
    return { fieldId: `tri-label-${qIdx}-${repeated}`, key: 'admin.q.err_tri_duplicate', fallback: 'Hay dos ingredientes con el mismo nombre' };
}

function _trianglePartsProblem(parts, qIdx) {
    const invalid = parts.findIndex(part => !Number.isInteger(part) || part < 0 || part > 100);
    if (invalid >= 0) {
        return { fieldId: `tri-part-${qIdx}-${invalid}`, key: 'admin.q.err_tri_part', fallback: 'Falta un porcentaje (entero de 0 a 100)' };
    }
    if (parts[0] + parts[1] + parts[2] === 100) return null;
    return { fieldId: `tri-part-${qIdx}-0`, key: 'admin.q.err_tri_sum', fallback: 'Los porcentajes deben sumar 100' };
}

/**
 * @param {Object} q - Pregunta del editor
 * @param {number} qIdx - Su posición
 * @returns {{fieldId: string, key: string, fallback: string}|null} Primer fallo de la receta
 */
function triangleProblem(q, qIdx) {
    const recipe = q.triangleRecipe || { labels: ['', '', ''], parts: [null, null, null] };
    return _triangleLabelProblem(recipe.labels, qIdx) || _trianglePartsProblem(recipe.parts, qIdx);
}
