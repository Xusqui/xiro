/**
 * @fileoverview Geometría del mapa de metro, en píxeles de la mesa (sin zoom): la casilla «Inicio» en
 * la esquina superior izquierda, las paradas a su derecha (x del árbol + DESK_GUTTER), su alto (crece
 * si sus conectores de entrada no caben), la salida de cada opción (lado derecho, una fila por opción),
 * el fin de la partida y el tamaño del lienzo.
 */

export const NODE_WIDTH = 200;
export const START_BOX = Object.freeze({ x: 0, y: 0, width: 112, height: 44 });
// Hueco de «Inicio» y su línea: ningún paso puede quedar encima de la casilla
export const DESK_GUTTER = 176;
const SINGLE_HEIGHT = 72;
const HEADER_HEIGHT = 56;
const OPTION_ROW = 26;
export const SOCKET_SPACING = 22;
const END_GAP = 56;
const MARGIN = { right: 240, bottom: 160 };

/**
 * Alto de la parada: cabecera y una fila por opción, o más si no caben sus conectores de entrada.
 * @param {Object} node - Nodo del árbol
 * @param {number} [entrySlots=1] - Conectores de entrada (líneas que llegan + uno libre)
 */
export function nodeHeight(node, entrySlots = 1) {
    const base = Array.isArray(node.options) ? HEADER_HEIGHT + node.options.length * OPTION_ROW + 8 : SINGLE_HEIGHT;
    return Math.max(base, (entrySlots + 1) * SOCKET_SPACING);
}

/** @returns {{x: number, y: number, width: number, height: number}} Caja de la parada en la mesa */
export function nodeBox(node, entrySlots = 1) {
    return { x: node.x + DESK_GUTTER, y: node.y, width: NODE_WIDTH, height: nodeHeight(node, entrySlots) };
}

/** Salida de una opción (índice) o del destino único (null), en el borde derecho de su caja. */
export function portPoint(box, node, optionIndex) {
    const right = box.x + box.width;
    if (optionIndex === null || !Array.isArray(node.options)) return { x: right, y: box.y + box.height / 2 };
    return { x: right, y: box.y + HEADER_HEIGHT + optionIndex * OPTION_ROW + OPTION_ROW / 2 };
}

/** Salida de la casilla «Inicio»: mitad de su lado derecho. */
export function startPort() {
    return { x: START_BOX.x + START_BOX.width, y: START_BOX.y + START_BOX.height / 2 };
}

/** Círculo de fin de la partida, a la derecha de la salida. */
export function endPoint(port) {
    return { x: port.x + END_GAP, y: port.y };
}

/** Tamaño del lienzo: todas las cajas, sus finales y un margen para soltar más. */
export function canvasSize(boxes) {
    const width = Math.max(0, ...boxes.map(box => box.x + box.width)) + MARGIN.right;
    const height = Math.max(0, ...boxes.map(box => box.y + box.height)) + MARGIN.bottom;
    return { width, height };
}
