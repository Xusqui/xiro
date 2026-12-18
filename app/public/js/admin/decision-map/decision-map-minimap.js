/**
 * @fileoverview Miniatura del mapa de caminos (abajo a la derecha): una marca por paso, las líneas
 * rectas entre ellos y el recuadro de lo que se ve. Pulsar en ella lleva a ese punto del mapa.
 */

import { NODE_WIDTH, nodeHeight, canvasSize } from './decision-map-geometry.js?v=20261217120000';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MINI = { width: 160, height: 96 };

function svgElement(tag, attributes) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
    return node;
}

function targetsOf(node) {
    const links = Array.isArray(node.options) ? node.options.map(option => option.to) : [node.next];
    return links.filter(to => typeof to === 'string');
}

function drawLinks(svg, tree) {
    Object.values(tree.nodes).forEach(node =>
        targetsOf(node).forEach(to => {
            const target = tree.nodes[to];
            if (!target) return;
            const from = { x: node.x + NODE_WIDTH, y: node.y + nodeHeight(node) / 2 };
            svg.append(svgElement('line', { x1: from.x, y1: from.y, x2: target.x, y2: target.y + nodeHeight(target) / 2, class: 'xdm-mini__line' }));
        })
    );
}

/**
 * Pinta la miniatura dentro de container (lo vacía antes).
 * @param {HTMLElement} container
 * @param {{tree: Object, view: {x: number, y: number, width: number, height: number},
 *   onJump: (point: {x: number, y: number}) => void}} options - view en píxeles del mapa
 */
export function renderMinimap(container, { tree, view, onJump }) {
    const size = canvasSize(tree);
    container.textContent = '';
    const svg = svgElement('svg', { viewBox: `0 0 ${size.width} ${size.height}`, width: MINI.width, height: MINI.height, preserveAspectRatio: 'xMidYMid meet', role: 'img' });
    svg.setAttribute('aria-label', _t('admin.decisions.minimap', null, 'Miniatura del mapa'));
    drawLinks(svg, tree);
    Object.values(tree.nodes).forEach(node => svg.append(svgElement('rect', { x: node.x, y: node.y, width: NODE_WIDTH, height: nodeHeight(node), rx: 14, class: 'xdm-mini__node' })));
    svg.append(svgElement('rect', { ...view, class: 'xdm-mini__view' }));
    svg.addEventListener('click', event => {
        const box = svg.getBoundingClientRect();
        const scale = Math.max(size.width / box.width, size.height / box.height);
        const offset = { x: (box.width - size.width / scale) / 2, y: (box.height - size.height / scale) / 2 };
        onJump({ x: (event.clientX - box.left - offset.x) * scale, y: (event.clientY - box.top - offset.y) * scale });
    });
    container.append(svg);
}
