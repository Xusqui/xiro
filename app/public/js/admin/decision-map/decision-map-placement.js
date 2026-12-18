/** Separación en coordenadas del mapa, independiente del zoom. */
import { DESK_GUTTER } from './decision-map-geometry.js?v=20261218210000';
import { buildScene, START_KEY } from './decision-map-scene.js?v=20261218210000';

const GAP = 24;
const intersects = (a, size, b, length) => a < b + length + GAP && a + size + GAP > b;

// Fusiona los intervalos prohibidos que contienen el punto pedido. Los extremos
// quedan disponibles incluso si el hueco entre dos pasos tiene el tamaño justo.
function exits(value, intervals) {
    let low = value;
    let high = value;
    intervals.sort(([a], [b]) => a - b);
    for (const [a, b] of intervals) if (a < high && high < b) high = b;
    for (let i = intervals.length - 1; i >= 0; i--) {
        const [a, b] = intervals[i];
        if (a < low && low < b) low = a;
    }
    return [low, high];
}

/** Mantiene fijas las demás cajas y elige el desplazamiento horizontal o vertical más corto. */
export function placeDragged(boxes, key, wantedX, wantedY) {
    const x = Math.max(DESK_GUTTER, Math.round(wantedX));
    const y = Math.max(0, Math.round(wantedY));
    const { width, height } = boxes[key];
    const horizontal = [];
    const vertical = [];
    for (const [id, box] of Object.entries(boxes)) {
        if (id === key || id === START_KEY) continue;
        if (intersects(y, height, box.y, box.height))
            horizontal.push([box.x - width - GAP, box.x + box.width + GAP]);
        if (intersects(x, width, box.x, box.width))
            vertical.push([box.y - height - GAP, box.y + box.height + GAP]);
    }
    const distance = p => Math.abs(p.x - x) + Math.abs(p.y - y);
    return [
        ...exits(x, horizontal).map(left => ({ x: left, y })),
        ...exits(y, vertical).map(top => ({ x, y: top }))
    ].filter(p => p.x >= DESK_GUTTER && p.y >= 0).sort((a, b) => distance(a) - distance(b))[0];
}

/** Al abrir, ordenar o cambiar entradas, conserva las columnas y deja espacio a las cajas altas. */
export function separateNodes(tree) {
    const { boxes } = buildScene(tree);
    const nodes = { ...tree.nodes };
    const placed = [];
    for (const key of Object.keys(nodes).sort((a, b) => boxes[a].y - boxes[b].y)) {
        const box = boxes[key];
        const vertical = [];
        for (const other of placed) {
            if (intersects(box.x, box.width, other.x, other.width))
                vertical.push([other.y - box.height - GAP, other.y + other.height + GAP]);
        }
        box.y = exits(box.y, vertical)[1];
        placed.push(box);
        if (box.y !== nodes[key].y) nodes[key] = { ...nodes[key], y: box.y };
    }
    return { ...tree, nodes };
}
