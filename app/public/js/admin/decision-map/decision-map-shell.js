/**
 * @fileoverview Armazón del editor de caminos a pantalla completa: barra superior (volver, nombre,
 * deshacer, rehacer, ordenar, zoom, avisos que impiden lanzar, guardar), panel «Contenido», mesa del
 * mapa, panel del paso y línea de atajos. También la lista de avisos y el mensaje breve.
 * Hoja de estilos propia (css/decision-map.css), cargada solo al abrir el mapa.
 */

import { errorText } from './decision-map-messages.js?v=20261218210000';

const STYLESHEET_ID = 'decision-map-stylesheet';
const STYLESHEET_URL = '/css/decision-map.css?v=20261218230000';
const TOAST_MS = 3200;

const text = (key, fallback, vars) => _t(`admin.decisions.${key}`, vars || null, fallback);

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

function actionButton(action, label, icon) {
    const node = element('button', `xdm-tool xdm-tool--${action}`);
    node.type = 'button';
    node.dataset.mapAction = action;
    if (icon) {
        const glyph = element('i', `fas ${icon}`);
        glyph.setAttribute('aria-hidden', 'true');
        node.append(glyph);
    }
    const caption = element('span', 'xdm-tool__label', label);
    node.append(caption);
    // En pantallas estrechas algunos botones solo muestran el icono: el nombre queda en aria-label
    if (label) node.setAttribute('aria-label', label);
    return node;
}

export function ensureStyles() {
    if (document.getElementById(STYLESHEET_ID)) return;
    const link = Object.assign(document.createElement('link'), { id: STYLESHEET_ID, rel: 'stylesheet', href: STYLESHEET_URL });
    document.head.append(link);
}

function topBar(title, parts) {
    const bar = element('header', 'xdm-bar');
    const back = actionButton('close', '', 'fa-arrow-left');
    back.setAttribute('aria-label', text('back', 'Volver al juego'));
    const name = element('div', 'xdm-bar__name');
    const heading = element('h1', '', title);
    heading.id = 'xdm-title';
    name.append(heading, parts.subtitle);
    const zoom = element('div', 'xdm-zoom');
    zoom.append(actionButton('zoom-out', '−'), parts.zoomValue, actionButton('zoom-in', '+'));
    const warnings = element('div', 'xdm-warnings');
    warnings.append(parts.errorsButton, parts.errorsList);
    const tools = element('div', 'xdm-bar__tools');
    tools.append(actionButton('undo', text('undo', 'Deshacer'), 'fa-rotate-left'), actionButton('redo', text('redo', 'Rehacer'), 'fa-rotate-right'));
    tools.append(actionButton('layout', text('layout', 'Ordenar'), 'fa-diagram-project'), zoom, warnings, actionButton('save', text('save', 'Guardar'), 'fa-floppy-disk'));
    bar.append(back, name, tools);
    return bar;
}

function shortcuts() {
    const foot = element('footer', 'xdm-foot');
    const hints = [
        text('hint_drag', 'Arrastra desde una opción hasta un paso para enlazar'),
        text('hint_pan', 'Arrastra el fondo para moverte'),
        text('hint_zoom', 'La rueda del ratón acerca y aleja'),
        text('hint_undo', 'Ctrl+Z deshace'),
        text('hint_cycle', 'Un enlace que cierre un bucle se rechaza al soltarlo')
    ];
    hints.forEach(hint => foot.append(element('span', '', hint)));
    return foot;
}

/** @returns {Object} Elementos del editor (root, desk, viewport, content, panel, errorsButton…) */
export function buildShell(title) {
    const parts = {
        subtitle: element('p', 'xdm-bar__sub'),
        zoomValue: element('span', 'xdm-zoom__value', '100 %'),
        errorsButton: actionButton('errors', ''),
        errorsList: Object.assign(element('ul', 'xdm-errors'), { hidden: true }),
        content: element('section', 'xdm-content'),
        viewport: element('div', 'xdm-viewport'),
        desk: element('div', 'xdm-desk'),
        panel: element('aside', 'xdm-panel'),
        minimap: element('div', 'xdm-mini'),
        toast: element('p', 'xdm-toast')
    };
    parts.root = element('div', 'xdm');
    parts.root.id = 'decision-map';
    parts.root.setAttribute('role', 'dialog');
    parts.root.setAttribute('aria-modal', 'true');
    parts.root.setAttribute('aria-labelledby', 'xdm-title');
    parts.errorsButton.setAttribute('aria-expanded', 'false');
    parts.panel.setAttribute('aria-live', 'polite');
    parts.toast.setAttribute('role', 'status');
    parts.viewport.append(parts.desk);
    // La miniatura va fuera de la zona que se desplaza, encima de ella
    const stage = element('div', 'xdm-stage');
    stage.append(parts.viewport, parts.minimap);
    const main = element('main', 'xdm-main');
    main.append(parts.content, stage, parts.panel);
    parts.root.append(topBar(title, parts), main, shortcuts(), parts.toast);
    return parts;
}

function warningLabel(count) {
    if (count === 0) return text('ready', 'Listo para lanzar');
    if (count === 1) return text('one_warning', '1 aviso impide lanzar');
    return text('warnings', '{n} avisos impiden lanzar', { n: count });
}

/** Botón de avisos y su lista; cada aviso lleva a su paso. */
export function renderWarnings(parts, { errors, titleOf, onPick }) {
    const label = warningLabel(errors.length);
    parts.errorsButton.querySelector('.xdm-tool__label').textContent = label;
    parts.errorsButton.setAttribute('aria-label', label);
    parts.errorsButton.classList.toggle('xdm-tool--ok', errors.length === 0);
    parts.errorsList.textContent = '';
    errors.forEach(error => {
        const entry = element('button', 'xdm-errors__item', errorText(error, titleOf));
        const node = error.where?.node || error.params?.node || '';
        entry.type = 'button';
        entry.dataset.node = node;
        entry.addEventListener('click', () => onPick(node));
        const row = element('li');
        row.append(entry);
        parts.errorsList.append(row);
    });
}

export function setWarningsOpen(parts, open) {
    parts.errorsList.hidden = !open;
    parts.errorsButton.setAttribute('aria-expanded', String(open));
}

let toastTimer = null;
/** Mensaje breve (enlace rechazado por bucle…). */
export function showToast(parts, message) {
    parts.toast.textContent = message;
    parts.toast.classList.add('xdm-toast--visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => parts.toast.classList.remove('xdm-toast--visible'), TOAST_MS);
}
