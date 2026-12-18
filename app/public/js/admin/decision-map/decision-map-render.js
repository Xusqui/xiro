/**
 * @fileoverview Dibujo del mapa de metro: una parada HTML por paso (número en el juego, tipo, título y
 * una salida por opción) sobre las líneas en SVG (color de la tecla de cada opción, tinta para el
 * destino único y un círculo en cada fin de la partida). Todo el texto entra con textContent.
 */

import { NODE_WIDTH, nodeHeight, portPoint, entryPoint, endPoint, linkPath, canvasSize } from './decision-map-geometry.js?v=20261217120000';
import { itemTitle, typeLabel } from './decision-map-messages.js?v=20261217120000';

const SVG_NS = 'http://www.w3.org/2000/svg';
const OPTION_COLORS = 6;

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

function svgElement(tag, attributes) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
    return node;
}

/** Enlaces de una parada: [{ option: índice|null, to }] */
function linksOf(node) {
    if (Array.isArray(node.options)) return node.options.map((option, index) => ({ option: index, to: option.to }));
    return [{ option: null, to: node.next }];
}

function lineClass(option) {
    return option === null ? 'xdm-line xdm-line--single' : `xdm-line xdm-line--option-${option % OPTION_COLORS}`;
}

function drawLink(svg, tree, key, link) {
    const from = portPoint(tree.nodes[key], link.option);
    const target = typeof link.to === 'string' ? tree.nodes[link.to] : null;
    if (!target && link.to !== null) return;
    const to = target ? entryPoint(target) : endPoint(from);
    const data = { 'data-from': key, 'data-option': link.option ?? '' };
    svg.append(svgElement('path', { d: linkPath(from, to), class: lineClass(link.option), ...data }));
    if (!target) svg.append(svgElement('circle', { cx: to.x + 10, cy: to.y, r: 10, class: 'xdm-end', ...data }));
}

function drawLines(desk, tree, size) {
    const svg = svgElement('svg', { class: 'xdm-lines', width: size.width, height: size.height, 'aria-hidden': 'true' });
    Object.keys(tree.nodes).forEach(key => linksOf(tree.nodes[key]).forEach(link => drawLink(svg, tree, key, link)));
    desk.append(svg);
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
        'xdm-node--loose': key !== state.tree.start && !state.incoming.has(key)
    };
}

function drawNode(desk, key, state) {
    const node = state.tree.nodes[key];
    const position = state.positions.get(key) ?? 0;
    const item = state.items[position - 1];
    const box = element('div', 'xdm-node');
    Object.entries(stateClasses(key, state)).forEach(([name, on]) => box.classList.toggle(name, on));
    Object.assign(box.style, { left: `${node.x}px`, top: `${node.y}px`, width: `${NODE_WIDTH}px`, height: `${nodeHeight(node)}px` });
    box.tabIndex = 0;
    box.dataset.node = key;
    box.setAttribute('role', 'button');
    box.setAttribute('aria-pressed', String(key === state.selectedKey));
    box.setAttribute('aria-label', `${position} · ${itemTitle(item)}`);
    box.append(...nodeBody(key, node, item, position));
    desk.append(box);
}

function incomingKeys(tree) {
    const keys = new Set();
    Object.values(tree.nodes).forEach(node =>
        linksOf(node).forEach(link => {
            if (typeof link.to === 'string') keys.add(link.to);
        })
    );
    return keys;
}

/**
 * Pinta el mapa entero dentro de desk (lo vacía antes).
 * @param {HTMLElement} desk
 * @param {{tree: Object, items: Array, selectedKey: ?string, errors: Object<string, Array>}} options
 */
export function renderMap(desk, { tree, items, selectedKey, errors }) {
    const size = canvasSize(tree);
    desk.textContent = '';
    Object.assign(desk.style, { width: `${size.width}px`, height: `${size.height}px` });
    drawLines(desk, tree, size);
    const positions = new Map(items.map((item, index) => [item.node_key, index + 1]));
    const state = { tree, items, selectedKey, errors, positions, incoming: incomingKeys(tree) };
    Object.keys(tree.nodes).forEach(key => drawNode(desk, key, state));
}
