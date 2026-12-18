/**
 * @fileoverview Miniatura del mapa de caminos (abajo a la derecha): la casilla «Inicio», una marca por
 * paso, las líneas rectas entre salidas y conectores y el recuadro de lo que se ve. Pulsar en ella
 * lleva a ese punto del mapa. Todo en píxeles de la mesa (los de decision-map-scene.js).
 */

import { START_KEY } from './decision-map-scene.js?v=20261218210000';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MINI = { width: 160, height: 96 };

function svgElement(tag, attributes) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
    return node;
}

function drawLinks(svg, links) {
    links
        .filter(link => link.socket)
        .forEach(({ start, socket }) =>
            svg.append(
                svgElement('line', { x1: start.x, y1: start.y, x2: socket.x, y2: socket.y, class: 'xdm-mini__line' })
            )
        );
}

function drawBoxes(svg, boxes) {
    Object.entries(boxes).forEach(([key, box]) => {
        const kind = key === START_KEY ? 'xdm-mini__start' : 'xdm-mini__node';
        svg.append(
            svgElement('rect', { x: box.x, y: box.y, width: box.width, height: box.height, rx: 14, class: kind })
        );
    });
}

/**
 * Pinta la miniatura dentro de container (lo vacía antes).
 * @param {HTMLElement} container
 * @param {{scene: Object, view: {x: number, y: number, width: number, height: number},
 *   onJump: (point: {x: number, y: number}) => void}} options - scene de buildScene; view en píxeles de la mesa
 */
export function renderMinimap(container, { scene, view, onJump }) {
    const { size } = scene;
    container.textContent = '';
    const svg = svgElement('svg', {
        viewBox: `0 0 ${size.width} ${size.height}`,
        width: MINI.width,
        height: MINI.height,
        preserveAspectRatio: 'xMidYMid meet',
        role: 'img'
    });
    svg.setAttribute('aria-label', _t('admin.decisions.minimap', null, 'Miniatura del mapa'));
    drawLinks(svg, scene.links);
    drawBoxes(svg, scene.boxes);
    svg.append(svgElement('rect', { ...view, class: 'xdm-mini__view' }));
    svg.addEventListener('click', event => {
        const box = svg.getBoundingClientRect();
        const scale = Math.max(size.width / box.width, size.height / box.height);
        const offset = { x: (box.width - size.width / scale) / 2, y: (box.height - size.height / scale) / 2 };
        onJump({ x: (event.clientX - box.left - offset.x) * scale, y: (event.clientY - box.top - offset.y) * scale });
    });
    container.append(svg);
}
