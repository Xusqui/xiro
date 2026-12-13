/**
 * Pasa a PNG, con Chrome, lo que XiRo no admite fuera de un lienzo: los SVG de preguntas y portada,
 * y una diapositiva entera cuando hace de portada del juego.
 */

import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runChrome, findChrome, previewHtml } from './preview.mjs';
import * as R from './rules.mjs';

// Chrome no baja de 500 px de ancho de ventana
const MIN_WIDTH = 500;
const LONG_SIDE = 1600;

/** Medidas en píxeles con la proporción pedida y el lado largo en LONG_SIDE. */
function outputSize(w, h) {
    const scale = Math.max(LONG_SIDE / Math.max(w, h), MIN_WIDTH / w);
    return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

function screenshot(binary, html, { width, height, hash = '' }) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'xiroslide-raster-'));
    try {
        const page = path.join(dir, 'page.html');
        const png = path.join(dir, 'out.png');
        writeFileSync(page, html);
        runChrome(binary, path.join(dir, 'profile'), [`--window-size=${width},${height}`, `--screenshot=${png}`, pathToFileURL(page).href + hash]);
        if (!existsSync(png)) throw new Error('Chrome no pudo convertir la imagen a PNG');
        return readFileSync(png);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

/**
 * @returns {{svg: function(string, number, number): Buffer, canvas: function(Object, Function): Buffer}|null}
 *   svg(código, ancho, alto) y canvas(lienzo, resolve) devuelven un PNG; null si no hay Chrome
 */
export function createRaster() {
    const binary = findChrome();
    if (!binary) return null;
    return {
        svg(code, w, h) {
            const { width, height } = outputSize(w, h);
            const uri = `data:image/svg+xml;base64,${Buffer.from(code).toString('base64')}`;
            const html = `<!doctype html><style>html,body{margin:0;background:#fff}img{display:block;width:${width}px;height:${height}px}</style><img src="${uri}">`;
            return screenshot(binary, html, { width, height });
        },
        canvas(canvas, resolve) {
            const html = previewHtml({ canvases: [canvas], resolve, title: 'portada', notes: [] });
            return screenshot(binary, html, { width: R.WIDTH, height: R.HEIGHT, hash: '#slide=0' });
        }
    };
}
