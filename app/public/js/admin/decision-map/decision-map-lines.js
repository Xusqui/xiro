/**
 * @fileoverview Líneas y conectores de entrada del mapa de metro, en dos capas SVG: las líneas debajo
 * de las paradas (con el color de la tecla de cada opción, tinta para el destino único y para «Inicio»,
 * y un octógono rojo en cada fin de la partida) y los conectores encima, para que ninguno quede tapado.
 * Se vuelven a trazar solas mientras se arrastra una parada, sin tocar las paradas.
 */

import { endPoint } from './decision-map-geometry.js?v=20261218210000';
import { routeLink, roundedPath } from './decision-map-routing.js?v=20261218210000';
import { START_KEY } from './decision-map-scene.js?v=20261218210000';

const SVG_NS = 'http://www.w3.org/2000/svg';
const OPTION_COLORS = 6;
const SOCKET_RADIUS = 7;
const END_RADIUS = 11;
const STOP_POINTS = '-5,-11 5,-11 11,-5 11,5 5,11 -5,11 -11,5 -11,-5';

function svgElement(tag, attributes) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
    return node;
}

const colorOf = option => (option === null ? 'single' : `option-${option % OPTION_COLORS}`);

// En cajas superpuestas puede no existir ningún pasillo. Mantener visible ese enlace.
function overlaps(points, boxes) {
    return points.slice(1).some(({ x, y }, i) => boxes.some(box =>
        Math.min(x, points[i].x) < box.x + box.width && Math.max(x, points[i].x) > box.x &&
        Math.min(y, points[i].y) < box.y + box.height && Math.max(y, points[i].y) > box.y
    ));
}

function drawLink(svg, overlay, link, obstacles) {
    const data = { 'data-from': link.from, 'data-option': link.option ?? '', 'data-to': link.to ?? '' };
    const startClass = link.from === START_KEY ? ' xdm-line--start' : '';
    const kind = `xdm-line xdm-line--${colorOf(link.option)}${startClass}`;
    if (link.to === null) {
        const end = endPoint(link.start);
        if (overlaps([link.start, { ...end, x: end.x + 2 * END_RADIUS }], obstacles)) svg = overlay;
        svg.append(svgElement('path', { d: roundedPath([link.start, end]), class: kind, ...data }));
        svg.append(
            svgElement('polygon', {
                points: STOP_POINTS,
                transform: `translate(${end.x + END_RADIUS} ${end.y})`,
                class: 'xdm-end', ...data
            })
        );
        return;
    }
    const points = routeLink(link.start, link.socket, obstacles);
    const layer = overlaps(points, obstacles) ? overlay : svg;
    layer.append(svgElement('path', { d: roundedPath(points), class: kind, ...data }));
}

const ENTRY_ANGLE = { left: 0, top: 90, bottom: -90 };

function entryMarker(key, socket) {
    const { x, y, side, option } = socket;
    const attrs = { 'data-node': key };
    if (socket.free) {
        return svgElement('circle', {
            ...attrs, cx: x, cy: y, r: SOCKET_RADIUS, class: 'xdm-socket xdm-socket--free'
        });
    }
    // La punta rebasa ligeramente el borde y cubre el extremo redondeado de la línea.
    return svgElement('polygon', {
        ...attrs,
        class: `xdm-socket xdm-socket--${colorOf(option)}`,
        points: '-12,-9 5,0 -12,9',
        transform: `translate(${x} ${y}) rotate(${ENTRY_ANGLE[side]})`,
        'stroke-linejoin': 'round',
        'paint-order': 'stroke fill'
    });
}

function layer(className, size) {
    return svgElement('svg', { class: className, width: size.width, height: size.height, 'aria-hidden': 'true' });
}

/**
 * Traza (o vuelve a trazar) las líneas y los conectores de la escena dentro de desk.
 * @param {HTMLElement} desk
 * @param {ReturnType<import('./decision-map-scene.js').buildScene>} scene
 */
export function renderLines(desk, scene) {
    desk.querySelectorAll(':scope > .xdm-lines, :scope > .xdm-sockets').forEach(old => old.remove());
    const obstacles = Object.values(scene.boxes);
    const lines = layer('xdm-lines', scene.size);
    const sockets = layer('xdm-sockets', scene.size);
    scene.links.forEach(link => drawLink(lines, sockets, link, obstacles));
    Object.entries(scene.sockets).forEach(([key, list]) =>
        list.forEach(socket => sockets.append(entryMarker(key, socket)))
    );
    desk.prepend(lines);
    desk.append(sockets);
}
