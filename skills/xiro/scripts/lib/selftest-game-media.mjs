/**
 * Autocomprobación de las imágenes de los juegos (.xirogame). La llama selftest-game.mjs:
 *   checkSvgAreas      el área de «Toca la imagen» cae donde se dibujó aunque el SVG no llene su PNG
 *   checkStalePreviews una construcción nueva no deja vistas previas de elementos que ya no están
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildGame } from './game.mjs';
import { runGame } from './cli-game.mjs';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const fakeRaster = { svg: () => PNG_1X1, canvas: () => PNG_1X1 };

/** Mitad izquierda del dibujo (viewBox 0 0 100 100) y lo que debe dar en 0-1 de la imagen. */
const LEFT_HALF = [[0, 0], [50, 0], [50, 100]];
const SVG_AREA_CASES = [
    ['200×100 con viewBox cuadrado: el dibujo queda centrado', 'width="200" height="100" viewBox="0 0 100 100"', [[0.25, 0], [0.5, 0], [0.5, 1]], 2],
    ['preserveAspectRatio="none": el dibujo se estira', 'width="200" height="100" viewBox="0 0 100 100" preserveAspectRatio="none"', [[0, 0], [0.5, 0], [0.5, 1]], 2],
    ['xMinYMin meet: el dibujo queda a la izquierda', 'width="200" height="100" viewBox="0 0 100 100" preserveAspectRatio="xMinYMin meet"', [[0, 0], [0.25, 0], [0.25, 1]], 2],
    ['xMaxYMax: el dibujo queda a la derecha', 'width="200" height="100" viewBox="0 0 100 100" preserveAspectRatio="xMaxYMax"', [[0.5, 0], [0.75, 0], [0.75, 1]], 2],
    ['100×200 con viewBox cuadrado: el dibujo queda centrado en vertical', 'width="100" height="200" viewBox="0 0 100 100"', [[0, 0.25], [0.5, 0.25], [0.5, 0.75]], 0.5],
    ['slice: el dibujo se recorta por los lados', 'width="100" height="100" viewBox="-50 0 200 100" preserveAspectRatio="xMidYMid slice"', [[0, 0], [0.5, 0], [0.5, 1]], 1],
    ['el viewBox de un <svg> anidado no cuenta', 'width="100" height="100"><svg viewBox="0 0 10 10"></svg', [[0, 0], [0.5, 0], [0.5, 1]], 1]
];
const SLICE_ATTRS = 'width="100" height="100" viewBox="-50 0 200 100" preserveAspectRatio="xMidYMid slice"';

const hotspotGame = (svgAttrs, points) => ({
    game: { name: 'Áreas', language: 'es' },
    items: [{ question: { question_text: 'Toca', type: 'hotspot', time_limit: 20, url_recurso: { svg: `<svg ${svgAttrs}><rect width="100" height="100"/></svg>` }, hotspot_area: { points } } }]
});

const near = (a, b) => Math.abs(a - b) < 1e-6;

async function checkSvgAreas(report, baseDir) {
    for (const [name, attrs, expected, aspect] of SVG_AREA_CASES) {
        try {
            const { pkg } = await buildGame(hotspotGame(attrs, LEFT_HALF), { baseDir, raster: fakeRaster });
            const area = pkg.bank.questions[0].hotspotArea;
            const pointsOk = area.points.length === expected.length && area.points.every((p, i) => near(p.x, expected[i][0]) && near(p.y, expected[i][1]));
            if (pointsOk && near(area.aspect, aspect)) report.ok(`área en SVG, ${name}`);
            else report.fail(`área en SVG, ${name}: ${JSON.stringify(area)}; se esperaba ${JSON.stringify(expected)} con aspecto ${aspect}`);
        } catch (err) {
            report.fail(`área en SVG, ${name}: ${err.message}`);
        }
    }
    try {
        await buildGame(hotspotGame(SLICE_ATTRS, [[-40, 0], [50, 0], [50, 100]]), { baseDir, raster: fakeRaster });
        report.fail('área en SVG, slice: un vértice en la parte recortada debería dar error');
    } catch (err) {
        if (/vértice 1/.test(err.message)) report.ok('área en SVG, slice: un vértice en la parte recortada da error');
        else report.fail(`área en SVG, slice: el mensaje no nombra el vértice: ${err.message}`);
    }
}

const STALE_FILES = ['elemento-3-area.png', 'slide-1.png', 'slide-2.png', 'index.html'];
const QUIZ_ONLY = {
    game: { name: 'Solo preguntas', language: 'es' },
    items: [{ question: { question_text: '¿2 + 2?', type: 'quiz', time_limit: 20, options: [{ option_text: '3', is_correct: false }, { option_text: '4', is_correct: true }] } }]
};

/** Vista previa de una construcción anterior con hotspots y diapositivas; el juego nuevo no tiene ninguno. */
async function staleAfterRebuild(baseDir, preview) {
    const specPath = path.join(baseDir, 'solo-preguntas.json');
    const previewDir = path.join(baseDir, preview ? 'vista' : 'vista-sin-medir');
    writeFileSync(specPath, JSON.stringify(QUIZ_ONLY));
    mkdirSync(previewDir, { recursive: true });
    STALE_FILES.forEach(file => writeFileSync(path.join(previewDir, file), 'viejo'));
    const log = console.log;
    console.log = () => {};
    try {
        await runGame(specPath, { write: false, preview, previewDir });
    } finally {
        console.log = log;
    }
    return STALE_FILES.filter(file => existsSync(path.join(previewDir, file)));
}

async function checkStalePreviews(report, baseDir) {
    try {
        const left = await staleAfterRebuild(baseDir, true);
        if (left.length) report.fail(`vista previa: quedan archivos de la construcción anterior: ${left.join(', ')}`);
        else report.ok('vista previa: sin hotspots ni diapositivas no quedan capturas viejas');
        const kept = await staleAfterRebuild(baseDir, false);
        if (kept.length !== STALE_FILES.length) report.fail('vista previa: con --no-preview no debe tocar la carpeta');
        else report.ok('vista previa: con --no-preview la carpeta queda como estaba');
    } catch (err) {
        report.fail(`vista previa: ${err.message}`);
    }
}

/**
 * @param {{ok: Function, fail: Function}} report
 */
export async function checkGameMedia(report) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'xirogame-selftest-media-'));
    try {
        await checkSvgAreas(report, dir);
        await checkStalePreviews(report, dir);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}
