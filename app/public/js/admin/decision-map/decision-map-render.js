/**
 * @fileoverview Dibujo del mapa de metro: la casilla «Inicio» arriba a la izquierda y una parada HTML
 * por paso (número en el juego, tipo, título y una salida por opción), entre la capa de líneas y la de
 * conectores de entrada (decision-map-lines.js). Todo el texto entra con textContent.
 */

import { itemTitle, typeLabel } from './decision-map-messages.js?v=20261218210000';
import { START_KEY, buildScene } from './decision-map-scene.js?v=20261218210000';
import { renderLines } from './decision-map-lines.js?v=20261218233000';

const OPTION_COLORS = 6;

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

function place(node, box) {
    Object.assign(node.style, {
        left: `${box.x}px`,
        top: `${box.y}px`,
        width: `${box.width}px`,
        height: `${box.height}px`
    });
}

/** Casilla «Inicio»: solo visual (el inicio se elige en el panel del paso); su línea va al paso de inicio. */
function drawStart(desk, box) {
    const start = element('div', 'xdm-start');
    const flag = element('i', 'fas fa-flag');
    flag.setAttribute('aria-hidden', 'true');
    start.append(
        flag,
        element('span', 'xdm-start__label', _t('admin.decisions.start_box', null, 'Inicio')),
        element('span', 'xdm-start__port')
    );
    start.setAttribute('aria-hidden', 'true');
    place(start, box);
    desk.append(start);
}

function port(key, option) {
    const kind = option === null ? 'single' : `option-${option % OPTION_COLORS}`;
    const handle = element('span', `xdm-port xdm-port--${kind}`);
    handle.dataset.node = key;
    handle.dataset.option = option ?? '';
    return handle;
}

function nodeBody(key, node, item, position) {
    const head = element('div', 'xdm-node__head');
    head.append(element('span', 'xdm-node__number', String(position)), element('span', 'xdm-node__type', typeLabel(item)));
    const parts = [head, element('b', 'xdm-node__title', itemTitle(item))];
    if (!Array.isArray(node.options)) return [...parts, port(key, null)];
    node.options.forEach((option, index) => {
        const row = element('div', 'xdm-node__option');
        row.append(element('span', 'xdm-node__option-text', option.text), port(key, index));
        parts.push(row);
    });
    return parts;
}

function stateClasses(key, state) {
    const errors = state.errors[key] || [];
    return {
        'xdm-node--selected': key === state.selectedKey,
        'xdm-node--start': key === state.tree.start,
        'xdm-node--error': errors.length > 0,
        'xdm-node--changed': errors.some(error => error.code === 'options_changed'),
        'xdm-node--loose': key !== state.tree.start && state.scene.sockets[key].every(socket => socket.free)
    };
}

function drawNode(desk, key, state) {
    const node = state.tree.nodes[key];
    const position = state.positions.get(key) ?? 0;
    const item = state.items[position - 1];
    const box = element('div', 'xdm-node');
    Object.entries(stateClasses(key, state)).forEach(([name, on]) => box.classList.toggle(name, on));
    place(box, state.scene.boxes[key]);
    box.tabIndex = 0;
    box.dataset.node = key;
    box.setAttribute('role', 'button');
    box.setAttribute('aria-pressed', String(key === state.selectedKey));
    box.setAttribute('aria-label', `${position} · ${itemTitle(item)}`);
    box.append(...nodeBody(key, node, item, position));
    desk.append(box);
}

/**
 * Pinta el mapa entero dentro de desk (lo vacía antes).
 * @param {HTMLElement} desk
 * @param {{tree: Object, items: Array, selectedKey: ?string, errors: Object<string, Array>}} options
 */
export function renderMap(desk, { tree, items, selectedKey, errors }) {
    const scene = buildScene(tree);
    desk.textContent = '';
    Object.assign(desk.style, { width: `${scene.size.width}px`, height: `${scene.size.height}px` });
    drawStart(desk, scene.boxes[START_KEY]);
    const positions = new Map(items.map((item, index) => [item.node_key, index + 1]));
    const state = { tree, items, selectedKey, errors, positions, scene };
    Object.keys(tree.nodes).forEach(key => drawNode(desk, key, state));
    renderLines(desk, scene);
}
