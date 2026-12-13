/**
 * Tabla `media` de un .xirogame: lee cada imagen o audio del spec (archivo, URL o SVG dibujado), lo
 * deja como lo admite XiRo y lo guarda una sola vez, con clave m1, m2…
 */

import crypto from 'node:crypto';
import { detectImageType, imageSize, prepareImage, readImageSource, svgRootAttr } from './media.mjs';
import { detectAudioType, gamePkg, MAX_BANK_AUDIO_BYTES } from './xiro.mjs';
import { SpecError, isObj, clean, unknownKeys } from './spec-values.mjs';

const SVG = 'image/svg+xml';

const ALIGN_FACTOR = { Min: 0, Mid: 0.5, Max: 1 };

/**
 * Parte del viewBox que ocupa la imagen entera al pintarla a size.w×size.h, como hace el navegador
 * según preserveAspectRatio: con «meet» queda margen alrededor del dibujo, con «slice» se recorta.
 */
function svgViewportFrame(svgText, size) {
    const [vx, vy, vw, vh] = (svgRootAttr(svgText, 'viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if (!(vw > 0 && vh > 0)) return null;
    const [align = 'xMidYMid', fit = 'meet'] = (svgRootAttr(svgText, 'preserveAspectRatio') || '')
        .trim()
        .split(/\s+/)
        .filter(token => token && token !== 'defer');
    if (align === 'none') return { x: vx, y: vy, w: vw, h: vh };
    // Un valor que el navegador no entiende cuenta como el de por defecto: xMidYMid meet
    const [, alignX = 'Mid', alignY = 'Mid'] = /^x(Min|Mid|Max)Y(Min|Mid|Max)$/.exec(align) || [];
    const scale = (fit === 'slice' ? Math.max : Math.min)(size.w / vw, size.h / vh);
    const w = size.w / scale;
    const h = size.h / scale;
    return { x: vx - (w - vw) * ALIGN_FACTOR[alignX], y: vy - (h - vh) * ALIGN_FACTOR[alignY], w, h };
}

/**
 * Medidas en las que se escriben las coordenadas: las del viewBox en un SVG, los píxeles en las demás.
 * aspect = ancho / alto de la imagen tal como se ve (en un SVG con preserveAspectRatio="none" no es el del viewBox).
 * @param {Buffer} buffer - Imagen tal como vino: los vértices van en sus píxeles aunque prepareImage la reduzca
 * @param {{buffer: Buffer, type: string, w: number, h: number}} prepared - Resultado de prepareImage
 * @returns {{x: number, y: number, w: number, h: number, aspect: number}}
 */
function sourceFrame(buffer, prepared) {
    if (prepared.type === SVG) {
        const svgFrame = svgViewportFrame(prepared.buffer.toString('utf8'), prepared);
        if (svgFrame) return { ...svgFrame, aspect: prepared.w / prepared.h };
    }
    const type = detectImageType(buffer);
    const size = (type && type !== SVG && imageSize(buffer, type)) || prepared;
    return { x: 0, y: 0, w: size.w, h: size.h, aspect: size.w / size.h };
}

/** Contenido de un recurso del spec: "archivo o URL", o { "svg": "<svg…>" }. */
async function readSource(source, baseDir, where) {
    if (isObj(source)) {
        const input = clean(source);
        unknownKeys(input, ['svg'], where);
        if (typeof input.svg !== 'string' || !input.svg.trim()) throw new SpecError(`${where}: "svg" debe ser el código <svg ...>...</svg>`);
        return { buffer: Buffer.from(input.svg, 'utf8'), name: 'imagen.svg' };
    }
    if (typeof source !== 'string' || !source.trim()) throw new SpecError(`${where}: debe ser un archivo, una URL o { "svg": "<svg ...>" }`);
    if (/^(media|asset):|^\/uploads\//.test(source)) throw new SpecError(`${where}: pon el archivo o su URL completa, no ${source}`);
    try {
        return await readImageSource(source.trim(), baseDir);
    } catch (err) {
        throw new SpecError(`${where}: ${err.message}`);
    }
}

export class GameMedia {
    /** @param {{baseDir: string, raster: Object|null}} options - raster: ver raster.mjs */
    constructor({ baseDir, raster }) {
        this.baseDir = baseDir;
        this.raster = raster;
        this.table = {};
        this.keyByHash = new Map();
        this.notes = [];
    }

    /** Guarda unos bytes ya admitidos por XiRo y devuelve su referencia media:<clave>. */
    add(mime, buffer) {
        const hash = crypto.createHash('sha256').update(buffer).digest('hex');
        if (!this.keyByHash.has(hash)) {
            const key = `m${this.keyByHash.size + 1}`;
            this.keyByHash.set(hash, key);
            this.table[key] = { mime, data: buffer.toString('base64') };
        }
        return gamePkg.mediaRef(this.keyByHash.get(hash));
    }

    /**
     * Imagen de una pregunta o de la portada. Fuera del lienzo XiRo no admite SVG: se pasa a PNG.
     * @returns {Promise<{ref: string, kind: 'imagen', frame: {x: number, y: number, w: number, h: number, aspect: number}, buffer: Buffer, mime: string}>}
     */
    async image(source, where) {
        const { buffer, name } = await readSource(source, this.baseDir, where);
        if (detectAudioType(buffer)) throw new SpecError(`${where}: es un audio y aquí va una imagen (el audio solo vale en url_recurso)`);
        return this.storeImage(buffer, name, where);
    }

    /** Recurso principal de una pregunta: imagen o audio. */
    async resource(source, where) {
        const { buffer, name } = await readSource(source, this.baseDir, where);
        const audioType = detectAudioType(buffer);
        if (!audioType) return this.storeImage(buffer, name, where);
        if (buffer.length > MAX_BANK_AUDIO_BYTES) {
            throw new SpecError(`${where}: el audio pasa de ${MAX_BANK_AUDIO_BYTES / 1048576} MB`);
        }
        return { ref: this.add(audioType, buffer), kind: 'audio' };
    }

    storeImage(buffer, name, where) {
        let prepared;
        try {
            prepared = prepareImage(buffer, name);
        } catch (err) {
            throw new SpecError(`${where}: ${err.message}`);
        }
        prepared.notes.forEach(note => this.notes.push(`${where}: ${note}`));
        const frame = sourceFrame(buffer, prepared);
        const png = prepared.type === SVG ? this.rasterize(prepared, where) : null;
        const mime = png ? 'image/png' : prepared.type;
        const bytes = png || prepared.buffer;
        return { ref: this.add(mime, bytes), kind: 'imagen', frame, buffer: bytes, mime };
    }

    rasterize({ buffer, w, h }, where) {
        if (!this.raster) throw new SpecError(`${where}: XiRo no admite SVG aquí y hace falta Chrome para pasarlo a PNG; usa un PNG o un JPEG`);
        return this.raster.svg(buffer.toString('utf8'), w, h);
    }
}
