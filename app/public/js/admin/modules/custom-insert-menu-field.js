/**
 * @fileoverview Fila «En la posición [n] [→]» del menú «+» del juego personalizado: el número y el
 * botón de insertar forman un solo control, con la pista del rango admitido. Lo usa custom-insert-menu.js.
 * @module admin/modules/custom-insert-menu-field
 */

const _INSERT_FIELD_HINT_ID = 'xiroInsertHint';

/** Crea un elemento con clase y atributos. */
function _insertFieldEl(tag, className, attrs) {
    const el = document.createElement(tag);
    el.className = className;
    Object.entries(attrs || {}).forEach(([name, value]) => el.setAttribute(name, String(value)));
    return el;
}

/**
 * Lee el campo de posición: entero entre 1 y total+1, o null si no es un número.
 * @param {HTMLInputElement} input - Campo de posición
 * @param {number} total - Elementos del juego
 * @returns {number|null}
 */
function _insertFieldRead(input, total) {
    const raw = String(input.value).trim();
    const value = Number(raw);
    if (raw === '' || !Number.isFinite(value)) return null;
    return Math.min(total + 1, Math.max(1, Math.round(value)));
}

/** Texto del botón de insertar para una posición. */
function _insertFieldGoTitle(position) {
    if (position === null) return _t('admin.custom.insert_at', null, 'En la posición');
    return _t('admin.custom.insert_go_title', null, 'Insertar en la posición {n}').replace('{n}', String(position));
}

/**
 * Pone al día el botón de insertar: título con la posición y data-ready si el número es válido.
 * @param {HTMLElement} root - Menú o fila que contiene el campo y el botón
 * @param {number} total - Elementos del juego
 */
function _insertFieldSync(root, total) {
    const input = root.querySelector('[data-insert-position]');
    const go = root.querySelector('[data-insert-choice="at"]');
    const position = _insertFieldRead(input, total);
    const title = _insertFieldGoTitle(position);
    go.setAttribute('data-ready', String(position !== null));
    go.setAttribute('title', title);
    go.setAttribute('aria-label', title);
}

/**
 * Sube o baja el número una posición sin salir del rango (flechas del teclado en el campo).
 * @param {HTMLElement} root - Menú o fila
 * @param {number} total - Elementos del juego
 * @param {number} delta - +1 o -1
 */
function _insertFieldStep(root, total, delta) {
    const input = root.querySelector('[data-insert-position]');
    const current = _insertFieldRead(input, total) ?? total + 1;
    input.value = String(Math.min(total + 1, Math.max(1, current + delta)));
    input.removeAttribute('aria-invalid');
    _insertFieldSync(root, total);
}

/** Campo numérico de la posición. */
function _insertFieldInput(total, suggested) {
    const input = _insertFieldEl('input', 'xiro-insert-menu__input', {
        id: 'xiroInsertPosition',
        type: 'number',
        inputmode: 'numeric',
        min: 1,
        max: total + 1,
        'data-insert-position': '',
        'aria-describedby': _INSERT_FIELD_HINT_ID
    });
    input.value = String(suggested);
    return input;
}

/** Botón de insertar (flecha), pegado al campo. */
function _insertFieldGo() {
    const go = _insertFieldEl('button', 'xiro-insert-menu__go', { type: 'button', 'data-insert-choice': 'at' });
    go.appendChild(_insertFieldEl('i', 'fas fa-arrow-right', { 'aria-hidden': 'true' }));
    return go;
}

/** Pista «de 1 a N» bajo la etiqueta. */
function _insertFieldHint(total) {
    const hint = _insertFieldEl('span', 'xiro-insert-menu__hint', { id: _INSERT_FIELD_HINT_ID, 'data-insert-hint': '' });
    hint.textContent = _t('admin.custom.insert_range_hint', null, 'de {min} a {max}')
        .replace('{min}', '1')
        .replace('{max}', String(total + 1));
    return hint;
}

/** Escribir quita la marca de error; al salir del campo el número se ajusta al rango. */
function _insertFieldBind(row, input, total) {
    input.addEventListener('input', () => {
        input.removeAttribute('aria-invalid');
        _insertFieldSync(row, total);
    });
    input.addEventListener('change', () => {
        const position = _insertFieldRead(input, total);
        if (position !== null) input.value = String(position);
        _insertFieldSync(row, total);
    });
}

/**
 * Construye la fila «En la posición [n] [→]» con su pista de rango.
 * @param {number} total - Elementos del juego
 * @param {number} suggested - Posición propuesta (desde 1)
 * @returns {HTMLElement}
 */
function _insertFieldBuildRow(total, suggested) {
    const row = _insertFieldEl('div', 'xiro-insert-menu__at');
    const label = _insertFieldEl('label', 'xiro-insert-menu__label', { for: 'xiroInsertPosition' });
    label.textContent = _t('admin.custom.insert_at', null, 'En la posición');
    const input = _insertFieldInput(total, suggested);
    const field = _insertFieldEl('div', 'xiro-insert-menu__field');
    field.append(input, _insertFieldGo());
    row.append(label, field, _insertFieldHint(total));
    _insertFieldBind(row, input, total);
    _insertFieldSync(row, total);
    return row;
}

const _insertFieldApi = {
    el: _insertFieldEl,
    read: _insertFieldRead,
    step: _insertFieldStep,
    buildRow: _insertFieldBuildRow
};

if (typeof window !== 'undefined') window.XiroInsertMenuField = _insertFieldApi;

if (typeof module !== 'undefined' && module.exports) {
    module.exports = _insertFieldApi;
}
