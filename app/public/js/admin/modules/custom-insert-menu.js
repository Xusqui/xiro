/**
 * @fileoverview Menú del «+» del juego personalizado: Al principio / Al final / En la posición [n].
 * Se abre bajo el botón que lo lanza (o encima si no cabe), con una flechita hacia él; se maneja con
 * teclado (flechas, Inicio/Fin, Intro, Escape, Tab sale) y solo hay uno abierto.
 * La fila «En la posición» vive en custom-insert-menu-field.js.
 * @module admin/modules/custom-insert-menu
 */

// En el navegador llega como global de un script anterior; en Jest, con require
const _insertMenuField =
    typeof module !== 'undefined' && module.exports
        ? module.require('./custom-insert-menu-field')
        : window.XiroInsertMenuField;

let _insertMenu = null;

/** Botón «Al principio» / «Al final» con su icono a la izquierda del texto. */
function _insertMenuChoice(kind, text, icon) {
    const button = _insertMenuField.el('button', 'xiro-insert-menu__item', { type: 'button', 'data-insert-choice': kind });
    const label = _insertMenuField.el('span', 'xiro-insert-menu__text');
    label.textContent = text;
    button.append(_insertMenuField.el('i', `fas ${icon}`, { 'aria-hidden': 'true' }), label);
    return button;
}

/** «Al principio» y «Al final» en la misma línea. */
function _insertMenuEnds() {
    const ends = _insertMenuField.el('div', 'xiro-insert-menu__ends');
    ends.append(
        _insertMenuChoice('start', _t('admin.custom.insert_start', null, 'Al principio'), 'fa-angles-up'),
        _insertMenuChoice('end', _t('admin.custom.insert_end', null, 'Al final'), 'fa-angles-down')
    );
    return ends;
}

/** Construye el menú completo. */
function _insertMenuBuild(total, suggested) {
    const menu = _insertMenuField.el('div', 'xiro-insert-menu', {
        'data-insert-menu': '',
        role: 'dialog',
        'aria-label': _t('admin.custom.insert_menu_label', null, 'Dónde añadir')
    });
    menu.append(_insertMenuEnds(), _insertMenuField.buildRow(total, suggested));
    return menu;
}

/**
 * Coloca el menú bajo el ancla (o encima si no cabe), con su borde izquierdo a 20px del centro
 * del ancla para que la flechita (--xiro-insert-caret-x) apunte a él.
 */
function _insertMenuPlace(menu, anchor) {
    const rect = anchor.getBoundingClientRect();
    const viewW = document.documentElement.clientWidth || 0;
    const viewH = document.documentElement.clientHeight || 0;
    const width = menu.offsetWidth || 240;
    const height = menu.offsetHeight || 0;
    const centerX = rect.left + (rect.width || 0) / 2;
    const above = viewH > 0 && rect.bottom + 8 + height > viewH && rect.top - height - 8 > 0;
    const top = above ? rect.top - height - 8 : rect.bottom + 8;
    const left = viewW ? Math.min(Math.max(8, centerX - 20), Math.max(8, viewW - width - 8)) : centerX - 20;
    menu.setAttribute('data-placement', above ? 'above' : 'below');
    menu.style.top = `${Math.round(top)}px`;
    menu.style.left = `${Math.round(left)}px`;
    menu.style.setProperty('--xiro-insert-caret-x', `${Math.round(centerX - left)}px`);
}

/** Resuelve la elección de un botón; null si la posición no es válida. */
function _insertMenuChoiceOf(kind) {
    if (kind !== 'at') return { where: kind };
    const input = _insertMenu.element.querySelector('[data-insert-position]');
    const position = _insertMenuField.read(input, _insertMenu.total);
    if (position === null) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return null;
    }
    return { where: 'at', position };
}

/** Cierra el menú con la elección y avisa a quien lo abrió. */
function _insertMenuChoose(kind) {
    const choice = _insertMenuChoiceOf(kind);
    if (!choice) return;
    const onChoose = _insertMenu.onChoose;
    closeInsertMenu({ restoreFocus: true });
    onChoose(choice);
}

/** Controles del menú en orden de teclado. */
function _insertMenuItems() {
    return [..._insertMenu.element.querySelectorAll('button, input')];
}

/** Mueve el foco entre opciones con las flechas. */
function _insertMenuMoveFocus(step) {
    const items = _insertMenuItems();
    const current = items.indexOf(document.activeElement);
    items[Math.min(items.length - 1, Math.max(0, current + step))].focus();
}

/** Inicio y Fin: primera opción o botón de insertar. */
function _insertMenuFocusEdge(last) {
    const items = _insertMenuItems();
    items[last ? items.length - 1 : 0].focus();
}

/** Acción de cada tecla; en el campo, las flechas cambian el número en vez de mover el foco. */
function _insertMenuKeyHandler({ key, target }) {
    const inField = target.matches('[data-insert-position]');
    if (key === 'Escape') return () => closeInsertMenu({ restoreFocus: true });
    if (key === 'Enter' && inField) return () => _insertMenuChoose('at');
    if (key === 'Home' || key === 'End') return () => _insertMenuFocusEdge(key === 'End');
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && !inField) {
        return () => _insertMenuMoveFocus(key === 'ArrowRight' ? 1 : -1);
    }
    if (key !== 'ArrowUp' && key !== 'ArrowDown') return null;
    const step = key === 'ArrowUp' ? 1 : -1;
    if (inField) return () => _insertMenuField.step(_insertMenu.element, _insertMenu.total, step);
    return () => _insertMenuMoveFocus(-step);
}

/** Teclado dentro del menú. */
function _insertMenuOnKeydown(event) {
    const handler = _insertMenuKeyHandler(event);
    if (!handler) return;
    event.preventDefault();
    handler();
}

/** Clic en una opción. */
function _insertMenuOnClick(event) {
    const button = event.target.closest('[data-insert-choice]');
    if (button) _insertMenuChoose(button.getAttribute('data-insert-choice'));
}

/** Pulsar fuera del menú lo cierra sin elegir. */
function _insertMenuOnOutside(event) {
    if (_insertMenu && !_insertMenu.element.contains(event.target)) closeInsertMenu();
}

/** Salir del menú con Tab lo cierra sin elegir. */
function _insertMenuOnFocusOut(event) {
    const next = event.relatedTarget;
    if (_insertMenu && next && !_insertMenu.element.contains(next)) closeInsertMenu();
}

/**
 * Abre el menú bajo el botón. En un juego vacío no hay nada que elegir: elige «al final» sin menú.
 * @param {{anchor: HTMLElement, total: number, suggested: number, onChoose: Function}} options
 */
function openInsertMenu({ anchor, total, suggested, onChoose }) {
    closeInsertMenu();
    const count = Math.max(0, Number(total) || 0);
    if (count === 0) {
        onChoose({ where: 'end' });
        return;
    }
    const element = _insertMenuBuild(count, suggested);
    _insertMenu = { element, anchor, total: count, onChoose };
    element.addEventListener('keydown', _insertMenuOnKeydown);
    element.addEventListener('click', _insertMenuOnClick);
    element.addEventListener('focusout', _insertMenuOnFocusOut);
    document.addEventListener('mousedown', _insertMenuOnOutside, true);
    document.body.appendChild(element);
    anchor.setAttribute('aria-haspopup', 'dialog');
    anchor.setAttribute('aria-expanded', 'true');
    _insertMenuPlace(element, anchor);
    element.querySelector('[data-insert-choice="end"]').focus();
}

/**
 * Cierra el menú abierto, si lo hay.
 * @param {{restoreFocus?: boolean}} [options] - Devolver el foco al botón que lo abrió
 */
function closeInsertMenu({ restoreFocus = false } = {}) {
    if (!_insertMenu) return;
    const { element, anchor } = _insertMenu;
    _insertMenu = null;
    document.removeEventListener('mousedown', _insertMenuOnOutside, true);
    element.remove();
    anchor.setAttribute('aria-expanded', 'false');
    if (restoreFocus && anchor.isConnected) anchor.focus();
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { openInsertMenu, closeInsertMenu };
}
