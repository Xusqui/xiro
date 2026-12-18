/**
 * Mapa de caminos de la vista previa (camino.svg): un recuadro por elemento con su clave, una flecha
 * por enlace con el texto de la opción y «FIN» donde termina la partida. Usa las posiciones que da
 * layoutTree (core/decision-tree.js), las mismas con las que se abre el mapa en el editor de XiRo.
 */

const BOX_WIDTH = 200;
const BOX_HEIGHT = 70;
const MARGIN = 60;
// Las columnas de layoutTree dejan 80 px entre nodos; aquí se ensanchan para que quepa el texto de cada opción
const X_SCALE = 1.8;
const LABEL_MAX = 30;
const shorten = text => (text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text);
const escapeXml = text => String(text).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

function linksOf(node) {
    if (Array.isArray(node.options)) return node.options.map(option => ({ to: option.to, text: option.text }));
    return [{ to: node.next, text: '' }];
}

function arrow(from, to, text, index) {
    const startX = from.x + BOX_WIDTH;
    const startY = from.y + 16 + index * 20;
    const endY = to.y + BOX_HEIGHT / 2;
    const bend = (to.x - startX) / 2;
    const label = text ? `<text x="${startX + 8}" y="${startY - 6}" font-size="13" fill="#a33a12">${escapeXml(shorten(text))}</text>` : '';
    return `<path d="M${startX} ${startY} C${startX + bend} ${startY} ${to.x - bend} ${endY} ${to.x} ${endY}" fill="none" stroke="#444" stroke-width="2" marker-end="url(#tip)"/>${label}`;
}

function endMark(from, text, index) {
    const x = from.x + BOX_WIDTH + 10;
    const y = from.y + 20 + index * 20;
    return `<text x="${x}" y="${y}" font-size="13" font-weight="bold" fill="#444">${text ? `${escapeXml(shorten(text))}: ` : ''}FIN</text>`;
}

/**
 * @param {{tree: Object, labels: Object<string, string>}} paths - De readPaths
 * @returns {string} SVG autónomo
 */
export function pathMapSvg({ tree, labels }) {
    const placed = {};
    Object.entries(tree.nodes).forEach(([key, node]) => {
        placed[key] = { x: Math.round(node.x * X_SCALE) + MARGIN, y: node.y + MARGIN };
    });
    const parts = [];
    Object.entries(tree.nodes).forEach(([key, node]) => {
        linksOf(node).forEach((link, i) => parts.push(placed[link.to] ? arrow(placed[key], placed[link.to], link.text, i) : endMark(placed[key], link.text, i)));
    });
    Object.keys(tree.nodes).forEach(key => {
        const { x, y } = placed[key];
        const start = key === tree.start ? ' stroke="#ff5a1f" stroke-width="4"' : ' stroke="#444" stroke-width="2"';
        parts.push(`<rect x="${x}" y="${y}" width="${BOX_WIDTH}" height="${BOX_HEIGHT}" rx="6" fill="#fff"${start}/>`);
        parts.push(`<text x="${x + 12}" y="${y + 42}" font-size="18">${escapeXml(labels[key])}</text>`);
    });
    const width = Math.max(...Object.values(placed).map(p => p.x)) + BOX_WIDTH + MARGIN * 5;
    const height = Math.max(...Object.values(placed).map(p => p.y)) + BOX_HEIGHT + MARGIN * 2;
    const tip = '<defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><polygon points="0,0 10,5 0,10" fill="#444"/></marker></defs>';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif"><rect width="100%" height="100%" fill="#f4f2ef"/>${tip}${parts.join('')}</svg>`;
}
