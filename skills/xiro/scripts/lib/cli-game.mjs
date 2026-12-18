/** Órdenes de juegos completos: construir un .xirogame desde su spec y comprobar uno ya hecho. */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { assetResolver, buildGame } from './game.mjs';
import { pathMapSvg } from './game-paths.mjs';
import { describeGameError, simulateGameImport } from './game-check.mjs';
import { createRaster } from './raster.mjs';
import { dataUri, designWarnings, kb, outputFile, printWarnings, readJson, say } from './cli-common.mjs';
import { gamePkg } from './xiro.mjs';

const AREA_FILE_RE = /^elemento-\d+-area\.png$|^camino\.(svg|png)$/;
const SLIDE_FILE_RE = /^slide-\d+\.png$|^index\.html$/;

/**
 * Borra las vistas previas de una construcción anterior que esta no va a rehacer: las áreas siempre
 * (se vuelven a pintar si hay Chrome) y las diapositivas si el juego ya no tiene (renderPreview limpia las suyas).
 */
function removeStalePreviews(dir, { hasSlides }) {
    if (!existsSync(dir)) return;
    const isStale = file => AREA_FILE_RE.test(file) || (!hasSlides && SLIDE_FILE_RE.test(file));
    readdirSync(dir).filter(isStale).forEach(file => rmSync(path.join(dir, file), { force: true }));
}

/** PNG de cada «Toca la imagen» con su área pintada encima, para comprobar que cae donde debe. */
function writeAreaPreviews(areas, raster, dir) {
    mkdirSync(dir, { recursive: true });
    areas.forEach(({ item, points, aspect, mime, buffer }) => {
        const width = 1000;
        const height = Math.round(width / aspect);
        const polygon = points.map(p => `${p.x * width},${p.y * height}`).join(' ');
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><image width="${width}" height="${height}" preserveAspectRatio="none" href="${dataUri(mime, buffer)}"/><polygon points="${polygon}" fill="#ff00ff66" stroke="#ff00ff" stroke-width="4"/></svg>`;
        const file = path.join(dir, `elemento-${item}-area.png`);
        writeFileSync(file, raster.svg(svg, width, height));
        say('', `  Área del elemento ${item}: ${file}`);
    });
}

/** Mapa de caminos (camino.svg y, con Chrome, camino.png), para ver de un vistazo a dónde lleva cada opción. */
function writePathMap(paths, raster, dir) {
    mkdirSync(dir, { recursive: true });
    const svg = pathMapSvg(paths);
    writeFileSync(path.join(dir, 'camino.svg'), svg);
    const [, width, height] = /width="(\d+)" height="(\d+)"/.exec(svg);
    const file = path.join(dir, raster ? 'camino.png' : 'camino.svg');
    if (raster) writeFileSync(file, raster.svg(svg, Number(width), Number(height)));
    say('', `  Mapa de caminos: ${file}`);
}

/**
 * game <juego.json>: construye el juego, lo comprueba con las reglas de XiRo y lo deja en Descargas.
 * @param {string} specPath
 * @param {{out?: string, previewDir?: string, preview?: boolean, write?: boolean}} opts
 */
export async function runGame(specPath, opts) {
    const specDir = path.dirname(path.resolve(specPath));
    const raster = createRaster();
    const game = await buildGame(readJson(specPath), { baseDir: specDir, raster });
    const questions = game.pkg.bank.questions.length;
    say('OK', `«${game.name}»: ${game.pkg.items.length} elementos (${questions} preguntas) y ${Object.keys(game.pkg.media).length} recursos — XiRo lo importaría sin errores`);
    game.outline.forEach((line, i) => say('', `  ${i + 1}. ${line.replace(/\s*\n\s*/g, ' ')}`));
    game.notes.forEach(note => say('NOTA', note));
    if (opts.write !== false) {
        const file = outputFile(opts.out, gamePkg.fileNameFor(game.name));
        writeFileSync(file, game.text);
        say('OK', `Archivo: ${file} (${kb(game.bytes)}) — en XiRo: Juegos personalizados → «Importar juego»`);
    }
    const measured = opts.preview !== false;
    const dir = opts.previewDir || path.join(specDir, `${path.parse(gamePkg.fileNameFor(game.name)).name}-preview`);
    const { canvases, assets, warnings } = game.slides;
    if (measured) removeStalePreviews(dir, { hasSlides: canvases.length > 0 });
    if (measured && raster && game.areas.length) writeAreaPreviews(game.areas, raster, dir);
    if (measured && game.paths) writePathMap(game.paths, raster, dir);
    if (!canvases.length) return;
    printWarnings(designWarnings({ canvases, resolve: assetResolver(assets), title: game.name, dir, notes: warnings, preview: measured }), measured);
}

/**
 * check <archivo.xirogame>: dice si XiRo lo importaría y, si no, dónde está cada error.
 * @returns {boolean} true si lo importaría
 */
export function checkGame(file) {
    const text = readFileSync(file, 'utf8');
    const { errors } = simulateGameImport(text);
    if (errors.length) {
        console.log(`XiRo NO lo importaría (${errors.length} error(es)):`);
        errors.forEach(error => console.log(`  - ${describeGameError(error)}`));
        return false;
    }
    const pkg = JSON.parse(text.replace(/^﻿/, ''));
    const questions = ((pkg.bank && pkg.bank.questions) || []).length;
    say('OK', `${path.basename(file)}: «${pkg.game.name}», ${pkg.items.length} elementos, ${questions} preguntas, ${kb(Buffer.byteLength(text))} — XiRo lo importaría sin errores`);
    return true;
}
