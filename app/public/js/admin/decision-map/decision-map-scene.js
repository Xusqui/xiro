/**
 * @fileoverview Escena del mapa de metro, calculada a partir del árbol y sin tocar el DOM: la casilla
 * «Inicio» (solo visual: no se guarda en el árbol), la caja de cada parada, cada línea con su salida y
 * los conectores de entrada de cada parada: uno por línea que llega y uno libre para soltar la
 * siguiente. Una línea llega por la izquierda si viene de antes; si viene de la derecha o de la misma
 * columna, entra por arriba (origen más alto) o por abajo, para que nunca quede tapada.
 */

import {
    START_BOX,
    SOCKET_SPACING,
    nodeBox,
    portPoint,
    startPort,
    canvasSize
} from './decision-map-geometry.js?v=20261218210000';

export const START_KEY = '__start';
// Una línea entra por la izquierda solo si le queda sitio para girar antes de la parada
const LEFT_ENTRY_ROOM = 48;
// Distancia mínima de un conector a la esquina de su parada
const SOCKET_EDGE = 12;

/** Enlaces de una parada: [{ option: índice|null, to }] */
function linksOf(node) {
    if (Array.isArray(node.options)) return node.options.map((option, index) => ({ option: index, to: option.to }));
    return [{ option: null, to: node.next }];
}

function rawLinks(tree) {
    const links = [];
    if (typeof tree.start === 'string' && tree.nodes[tree.start])
        links.push({ from: START_KEY, option: null, to: tree.start });
    Object.keys(tree.nodes).forEach(key =>
        linksOf(tree.nodes[key]).forEach(({ option, to }) => {
            if (to === null || (typeof to === 'string' && tree.nodes[to])) links.push({ from: key, option, to });
        })
    );
    return links;
}

function buildBoxes(tree, links) {
    const incoming = {};
    links.forEach(link => link.to && (incoming[link.to] = (incoming[link.to] || 0) + 1));
    const boxes = { [START_KEY]: { ...START_BOX } };
    Object.keys(tree.nodes).forEach(key => (boxes[key] = nodeBox(tree.nodes[key], (incoming[key] || 0) + 1)));
    return boxes;
}

function entrySide(start, box) {
    if (start.x + LEFT_ENTRY_ROOM <= box.x) return 'left';
    if (start.y < box.y) return 'top';
    if (start.y > box.y + box.height) return 'bottom';
    return start.y < box.y + box.height / 2 ? 'top' : 'bottom';
}

/** Reparte n conectores a lo largo de arriba o de abajo, sin tocar las esquinas. */
function spread(origin, length, index, count) {
    return Math.round(origin + (length * (index + 1)) / (count + 1));
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * Alturas de los conectores de la izquierda: cada uno a la altura de su línea si cabe (así entra recta),
 * sin pisarse ni salirse de la parada; el libre, en el hueco más grande que queda.
 */
function leftHeights(box, lineHeights) {
    const [low, high] = [box.y + SOCKET_EDGE, box.y + box.height - SOCKET_EDGE];
    const ys = lineHeights.map(y => clamp(Math.round(y), low, high));
    for (let index = 1; index < ys.length; index++) ys[index] = Math.max(ys[index], ys[index - 1] + SOCKET_SPACING);
    if (ys.length && ys.at(-1) > high) ys[ys.length - 1] = high;
    for (let index = ys.length - 2; index >= 0; index--)
        ys[index] = Math.min(ys[index], ys[index + 1] - SOCKET_SPACING);
    const bounds = [low - SOCKET_SPACING, ...ys, high + SOCKET_SPACING];
    const gap = bounds
        .slice(1)
        .reduce((best, y, index) => (y - bounds[index] > best.size ? { size: y - bounds[index], at: index } : best), {
            size: -1,
            at: 0
        });
    return { linked: ys, free: clamp(Math.round((bounds[gap.at] + bounds[gap.at + 1]) / 2), low, high) };
}

function placeSockets(box, sideLinks) {
    const left = sideLinks.left.sort((a, b) => a.start.y - b.start.y);
    const heights = leftHeights(
        box,
        left.map(link => link.start.y)
    );
    const sockets = left.map((link, index) => ({ x: box.x, y: heights.linked[index], side: 'left', link }));
    sockets.push({ x: box.x, y: heights.free, side: 'left', link: null });
    ['top', 'bottom'].forEach(side => {
        const row = sideLinks[side].sort((a, b) => a.start.x - b.start.x);
        const y = side === 'top' ? box.y : box.y + box.height;
        row.forEach((link, index) => sockets.push({ x: spread(box.x, box.width, index, row.length), y, side, link }));
    });
    return sockets.map(({ link, ...point }) => {
        if (link) link.socket = point;
        return { ...point, free: !link, option: link ? link.option : null, from: link ? link.from : null };
    });
}

/**
 * @param {Object} tree - Árbol en el formato de core/decision-tree.js
 * @returns {{boxes: Object<string, Object>, links: Array<{from: string, option: ?number, to: ?string,
 *   start: {x: number, y: number}, socket?: Object}>, sockets: Object<string, Array>, size: Object}}
 */
export function buildScene(tree) {
    const links = rawLinks(tree);
    const boxes = buildBoxes(tree, links);
    links.forEach(link => {
        link.start =
            link.from === START_KEY ? startPort() : portPoint(boxes[link.from], tree.nodes[link.from], link.option);
    });
    const sockets = {};
    Object.keys(tree.nodes).forEach(key => {
        const sideLinks = { left: [], top: [], bottom: [] };
        links.filter(link => link.to === key).forEach(link => sideLinks[entrySide(link.start, boxes[key])].push(link));
        sockets[key] = placeSockets(boxes[key], sideLinks);
    });
    return { boxes, links, sockets, size: canvasSize(Object.values(boxes)) };
}
