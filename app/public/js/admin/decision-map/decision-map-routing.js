/**
 * @fileoverview Trazado de las líneas del mapa de metro: en ángulo recto, de la salida (lado derecho)
 * al conector de entrada (izquierda, arriba o abajo) y sin pasar nunca por detrás de una parada.
 * Si dos giros no bastan, busca un camino por los bordes de todas las paradas.
 */

const STUB = 24;
const CLEAR = 12;
const CORNER = 14;
const BEND_COST = 40;
const CROSS_COST = 100000;
const REACH = 480;
const MAX_STREETS = 20;
const OUTWARD = { left: { x: -1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };

const point = (x, y) => ({ x: Math.round(x), y: Math.round(y) });
const sameLine = (a, b, c) => (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y);

function inflate(box) {
    return {
        left: box.x - CLEAR,
        right: box.x + box.width + CLEAR,
        top: box.y - CLEAR,
        bottom: box.y + box.height + CLEAR
    };
}

/** ¿El tramo entra en el interior del rectángulo? Ir justo por su borde no cuenta. */
function hits(a, b, rect) {
    return (
        Math.min(a.x, b.x) < rect.right &&
        Math.max(a.x, b.x) > rect.left &&
        Math.min(a.y, b.y) < rect.bottom &&
        Math.max(a.y, b.y) > rect.top
    );
}

/** Quita puntos repetidos y los que no giran. */
function simplify(points) {
    const unique = points.filter(
        (p, index) => index === 0 || p.x !== points[index - 1].x || p.y !== points[index - 1].y
    );
    return unique.filter(
        (p, index) => index === 0 || index === unique.length - 1 || !sameLine(unique[index - 1], p, unique[index + 1])
    );
}

function crossings(path, rects) {
    let count = 0;
    for (let index = 1; index < path.length; index++)
        count += rects.filter(rect => hits(path[index - 1], path[index], rect)).length;
    return count;
}

function routeCost(middle, ends, context) {
    const full = simplify([ends.start, ...middle, ends.end]);
    const length = full
        .slice(1)
        .reduce((sum, p, index) => sum + Math.abs(p.x - full[index].x) + Math.abs(p.y - full[index].y), 0);
    // A igual longitud, las calles del centro: así las líneas sin obstáculos giran a medio camino
    const offCenter =
        middle.reduce((sum, p) => sum + Math.abs(p.x - context.mid.x) + Math.abs(p.y - context.mid.y), 0) / 1000;
    return {
        full,
        crossed: crossings(middle, context.rects),
        cost: length + (full.length - 2) * BEND_COST + offCenter
    };
}

function streets(values, center) {
    return [...new Set(values.map(Math.round))]
        .sort((a, b) => Math.abs(a - center) - Math.abs(b - center))
        .slice(0, MAX_STREETS);
}

function nearbyRects(from, to, obstacles) {
    const area = {
        left: Math.min(from.x, to.x) - REACH,
        right: Math.max(from.x, to.x) + REACH,
        top: Math.min(from.y, to.y) - REACH,
        bottom: Math.max(from.y, to.y) + REACH
    };
    return obstacles
        .map(inflate)
        .filter(
            rect => rect.left < area.right && rect.right > area.left && rect.top < area.bottom && rect.bottom > area.top
        );
}

function twoTurnRoutes(from, to, xs, ys) {
    return [
        ...xs.map(x => [from, point(x, from.y), point(x, to.y), to]),
        ...ys.map(y => [from, point(from.x, y), point(to.x, y), to])
    ];
}

// Búsqueda en anchura sobre las intersecciones de los márgenes de las cajas.
// Acorta también los extremos cuando una parada está muy cerca de otra.
function detour(ends, outward, obstacles, gap) {
    const rects = obstacles.map(box => ({
        left: box.x - gap, right: box.x + box.width + gap,
        top: box.y - gap, bottom: box.y + box.height + gap
    }));
    const from = point(ends.start.x + gap, ends.start.y);
    const to = point(ends.end.x + outward.x * gap, ends.end.y + outward.y * gap);
    const sorted = values => [...new Set(values)].sort((a, b) => a - b);
    const xs = sorted([from.x, to.x, ...rects.flatMap(r => [r.left, r.right])]);
    const ys = sorted([from.y, to.y, ...rects.flatMap(r => [r.top, r.bottom])]);
    const queue = [{ i: xs.indexOf(from.x), j: ys.indexOf(from.y), p: from }];
    const visited = new Set([queue[0].j * xs.length + queue[0].i]);
    for (let cursor = 0; cursor < queue.length; cursor++) {
        const current = queue[cursor];
        const { i, j, p } = current;
        if (p.x === to.x && p.y === to.y) {
            const path = [ends.end];
            for (let step = current; step; step = step.previous) path.push(step.p);
            return simplify([...path, ends.start].reverse());
        }
        for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
            const id = y * xs.length + x;
            if (xs[x] === undefined || ys[y] === undefined || visited.has(id)) continue;
            const next = point(xs[x], ys[y]);
            if (rects.some(rect => hits(p, next, rect))) continue;
            visited.add(id);
            queue.push({ i: x, j: y, p: next, previous: current });
        }
    }
    return null;
}

function cheapest(routes, ends, context) {
    return routes
        .map(middle => routeCost(middle, ends, context))
        .reduce((best, route) => {
            const total = route.cost + route.crossed * CROSS_COST;
            return !best || total < best.total ? { ...route, total } : best;
        }, null);
}

/**
 * @param {{x: number, y: number}} start - Salida (sale hacia la derecha)
 * @param {{x: number, y: number, side: 'left'|'top'|'bottom'}} socket - Conector de entrada
 * @param {Array<{x: number, y: number, width: number, height: number}>} obstacles - Cajas de la mesa
 * @returns {Array<{x: number, y: number}>} Puntos de la línea, del primero al último
 */
export function routeLink(start, socket, obstacles) {
    const ends = { start: point(start.x, start.y), end: point(socket.x, socket.y) };
    const outward = OUTWARD[socket.side] || OUTWARD.left;
    const from = point(start.x + STUB, start.y);
    const to = point(socket.x + outward.x * STUB, socket.y + outward.y * STUB);
    const rects = nearbyRects(from, to, obstacles);
    const mid = point((from.x + to.x) / 2, (from.y + to.y) / 2);
    const context = { rects, mid };
    const xs = streets([from.x, to.x, mid.x, ...rects.flatMap(rect => [rect.left, rect.right])], mid.x);
    const ys = streets([from.y, to.y, mid.y, ...rects.flatMap(rect => [rect.top, rect.bottom])], mid.y);
    const simple = cheapest(twoTurnRoutes(from, to, xs, ys), ends, context);
    if (simple.crossed === 0) return simple.full;
    return detour(ends, outward, obstacles, CLEAR) || detour(ends, outward, obstacles, 6) || simple.full;
}

function toward(from, to, distance) {
    const length = Math.abs(to.x - from.x) + Math.abs(to.y - from.y) || 1;
    return point(from.x + ((to.x - from.x) * distance) / length, from.y + ((to.y - from.y) * distance) / length);
}

/** @returns {string} Atributo d de un <path> con las esquinas redondeadas */
export function roundedPath(points) {
    const parts = [`M${points[0].x} ${points[0].y}`];
    for (let index = 1; index < points.length - 1; index++) {
        const [previous, corner, next] = [points[index - 1], points[index], points[index + 1]];
        const lengthIn = Math.abs(corner.x - previous.x) + Math.abs(corner.y - previous.y);
        const lengthOut = Math.abs(next.x - corner.x) + Math.abs(next.y - corner.y);
        const radius = Math.min(CORNER, lengthIn / 2, lengthOut / 2);
        const enter = toward(corner, previous, radius);
        const leave = toward(corner, next, radius);
        parts.push(`L${enter.x} ${enter.y}`, `Q${corner.x} ${corner.y} ${leave.x} ${leave.y}`);
    }
    const last = points.at(-1);
    parts.push(`L${last.x} ${last.y}`);
    return parts.join(' ');
}
