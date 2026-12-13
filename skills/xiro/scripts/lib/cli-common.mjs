/** Piezas comunes de las órdenes de xiroslide.mjs: mensajes, lectura de JSON, nombre de salida y vista previa. */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SpecError, TOOL_MARK } from './build.mjs';
import { lintCanvases } from './lint.mjs';
import { previewHtml, renderPreview, reportWarnings } from './preview.mjs';

export const kb = bytes => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
export const say = (tag, msg) => console.log(`${tag.padEnd(6)}${msg}`);
export const dataUri = (mime, buffer) => `data:${mime};base64,${buffer.toString('base64')}`;

export function readJson(file) {
    const text = readFileSync(file, 'utf8');
    try {
        return JSON.parse(text);
    } catch (err) {
        const pos = /position (\d+)/.exec(err.message);
        const line = pos ? text.slice(0, Number(pos[1])).split('\n').length : null;
        throw new SpecError(`${file} no es JSON válido${line ? ` (línea ${line})` : ''}: ${err.message}`);
    }
}

function defaultOutDir() {
    if (existsSync('/mnt/user-data/outputs')) return '/mnt/user-data/outputs';
    const downloads = path.join(os.homedir(), 'Downloads');
    return existsSync(downloads) ? downloads : process.cwd();
}

/** ¿Lo generó esta herramienta? En un .xiroslide, generator es un objeto; en un .xirogame, un texto. */
export function isOurs(file) {
    try {
        const { generator } = JSON.parse(readFileSync(file, 'utf8')) || {};
        return generator === TOOL_MARK || !!(generator && generator.tool === TOOL_MARK);
    } catch {
        return false;
    }
}

/**
 * Ruta de salida: la pedida con --out si ya trae la extensión; si no, fileName en esa carpeta (o en Descargas),
 * con -2, -3… si el nombre lo ocupa un archivo que no se puede sobrescribir.
 * @param {string|undefined} out - Valor de --out
 * @param {string} fileName - Nombre con su extensión
 * @param {function(string): boolean} [canOverwrite]
 */
export function outputFile(out, fileName, canOverwrite = isOurs) {
    const { name, ext } = path.parse(fileName);
    if (out && out.toLowerCase().endsWith(ext)) {
        mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
        return path.resolve(out);
    }
    const dir = out ? path.resolve(out) : defaultOutDir();
    mkdirSync(dir, { recursive: true });
    let file = path.join(dir, fileName);
    for (let n = 2; existsSync(file) && !canOverwrite(file); n++) file = path.join(dir, `${name}-${n}${ext}`);
    return file;
}

/**
 * Pinta la vista previa, la mide con Chrome y devuelve todos los avisos de diseño (sin vista previa,
 * solo los que se pueden calcular sin navegador).
 */
export function designWarnings({ canvases, resolve, title, dir, notes, preview }) {
    if (!preview) return [...notes, ...lintCanvases(canvases)];
    const html = list => previewHtml({ canvases, resolve, title, notes: list });
    const result = renderPreview({ html: html(notes), outDir: dir, slideCount: canvases.length, canvases });
    const all = [...notes, ...lintCanvases(canvases, { contrast: !result.contrast, overlap: !result.report }), ...reportWarnings(result, canvases)];
    writeFileSync(result.htmlPath, html(all));
    say('OK', `Vista previa: ${result.htmlPath}`);
    result.pngs.forEach(p => say('', `  ${p}`));
    if (!result.chrome) say('NOTA', 'sin Chrome/Chromium: no hay PNG ni medidas de texto (abre el index.html en un navegador)');
    else if (!result.report) say('AVISO', 'Chrome no devolvió las medidas de texto: los avisos de letra reducida, contraste real y solapes no están comprobados');
    return all;
}

export function printWarnings(list, measured) {
    if (!list.length) return say('OK', measured ? 'Sin avisos de diseño' : 'Sin avisos de diseño (estimado sin navegador)');
    console.log(measured ? `AVISOS (${list.length}):` : `AVISOS estimados sin navegador (${list.length}); --preview los mide de verdad:`);
    list.forEach(w => console.log(`  - ${w}`));
}
