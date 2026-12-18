/**
 * @fileoverview Geometría del mapa de metro: tamaño de cada parada, salida de cada opción (lado
 * derecho, una fila por opción), entrada (mitad del lado izquierdo), fin de la partida y líneas con
 * esquinas redondeadas. Coordenadas en píxeles del lienzo, sin zoom.
 */

export const NODE_WIDTH = 200;
const SINGLE_HEIGHT = 72;
const HEADER_HEIGHT = 56;
const OPTION_ROW = 26;
const END_GAP = 56;
const CORNER = 14;
const MARGIN = { right: 240, bottom: 160 };

/** @returns {number} Alto de la parada: cabecera y una fila por opción */
export function nodeHeight(node) {
    if (!Array.isArray(node.options)) return SINGLE_HEIGHT;
    return HEADER_HEIGHT + node.options.length * OPTION_ROW + 8;
}

/** Salida de una opción (índice) o del destino único (null). */
export function portPoint(node, optionIndex) {
    if (optionIndex === null) return { x: node.x + NODE_WIDTH, y: node.y + nodeHeight(node) / 2 };
    return { x: node.x + NODE_WIDTH, y: node.y + HEADER_HEIGHT + optionIndex * OPTION_ROW + OPTION_ROW / 2 };
}

export function entryPoint(node) {
    return { x: node.x, y: node.y + nodeHeight(node) / 2 };
}

/** Círculo de fin de la partida, a la derecha de la salida. */
export function endPoint(port) {
    return { x: port.x + END_GAP, y: port.y };
}

const round = value => Math.round(value);

/**
 * Línea de metro: horizontal, giro con curva, vertical, giro y horizontal hasta la entrada.
 * @returns {string} Atributo d de un <path>
 */
export function linkPath(from, to) {
    const [x1, y1, x2, y2] = [from.x, from.y, to.x, to.y].map(round);
    if (y1 === y2) return `M${x1} ${y1} H${x2}`;
    const middle = x2 > x1 + 2 * CORNER ? round((x1 + x2) / 2) : x1 + CORNER * 2;
    const radius = Math.min(CORNER, Math.abs(y2 - y1) / 2);
    const down = y2 > y1 ? 1 : -1;
    const side = x2 >= middle ? 1 : -1;
    return [
        `M${x1} ${y1}`,
        `H${middle - radius}`,
        `Q${middle} ${y1} ${middle} ${y1 + down * radius}`,
        `V${y2 - down * radius}`,
        `Q${middle} ${y2} ${middle + side * radius} ${y2}`,
        `L${x2} ${y2}`
    ].join(' ');
}

/** Tamaño del lienzo: todas las paradas, sus finales y un margen para soltar más. */
export function canvasSize(tree) {
    const nodes = Object.values(tree.nodes || {});
    const width = Math.max(0, ...nodes.map(node => node.x + NODE_WIDTH)) + MARGIN.right;
    const height = Math.max(0, ...nodes.map(node => node.y + nodeHeight(node))) + MARGIN.bottom;
    return { width, height };
}
