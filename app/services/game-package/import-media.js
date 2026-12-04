/**
 * @fileoverview Comprueba por sus bytes cada imagen y audio de un .xirogame antes de importar nada:
 * tipo real, tamaño (imagen 5 MB, audio 10 MB, como los bancos) y sitio. El audio solo vale como
 * recurso principal de una pregunta; el SVG solo en el lienzo de una diapositiva libre y sin
 * contenido activo. Cada error lleva la ubicación del sitio que usa el recurso.
 * @module services/game-package/import-media
 */
'use strict';

const GP = require('../../public/js/core/game-package');
const { detectImageType } = require('../slide-package/image-type');
const { detectAudioType } = require('../audio-type');
const { isSafeSvg } = require('../slide-package/svg-guard');
const { IMAGE_EXTENSIONS, MAX_IMAGE_BYTES } = require('../image-store');
const { AUDIO_EXTENSIONS, MAX_BANK_AUDIO_BYTES } = require('../bank-media-store');

const MB = 1024 * 1024;
const SVG = 'image/svg+xml';

/** Tipo, extensión y bytes de una entrada de la tabla media. */
function inspect(entry) {
    const buffer = Buffer.from(entry.data, 'base64');
    const imageType = detectImageType(buffer);
    if (imageType === SVG) return { kind: 'svg', extension: 'svg', buffer, safe: isSafeSvg(buffer.toString('utf8')) };
    if (imageType) return { kind: 'image', extension: IMAGE_EXTENSIONS[imageType], buffer };
    const audioType = detectAudioType(buffer);
    if (audioType) return { kind: 'audio', extension: AUDIO_EXTENSIONS[audioType], buffer };
    return { kind: null, buffer };
}

const tooLarge = max => ({ code: 'media_too_large', params: { maxMb: max / MB } });

/** Problema de usar ese recurso en ese sitio, o null si vale. */
function siteProblem(info, where) {
    if (!info.kind) return { code: 'media_unsupported' };
    if (info.kind === 'audio') {
        if (where.field !== 'url_recurso') return { code: 'media_not_allowed_here' };
        return info.buffer.length > MAX_BANK_AUDIO_BYTES ? tooLarge(MAX_BANK_AUDIO_BYTES) : null;
    }
    if (info.kind === 'svg') {
        if (where.slide_type !== 'canvas') return { code: 'media_not_allowed_here' };
        if (!info.safe) return { code: 'media_unsafe_svg' };
    }
    return info.buffer.length > MAX_IMAGE_BYTES ? tooLarge(MAX_IMAGE_BYTES) : null;
}

/**
 * @param {Object} pkg - Paquete ya validado (validateGamePackage), con referencias media:<clave>
 * @returns {{files: Map<string, {buffer: Buffer, extension: string}>, errors: Array<{code: string, params: Object, where: Object}>}}
 *   files: solo las claves que usa algún sitio, en el orden en que aparecen
 */
function checkMedia(pkg) {
    const media = pkg.media || {};
    const inspected = new Map();
    const files = new Map();
    const errors = [];
    GP.listMediaSites(pkg).forEach(({ value, where }) => {
        const key = GP.mediaKeyOf(value);
        // Las referencias que faltan ya las señala el validador
        if (key === null || !Object.hasOwn(media, key)) return;
        if (!inspected.has(key)) inspected.set(key, inspect(media[key]));
        const info = inspected.get(key);
        const problem = siteProblem(info, where);
        if (problem) {
            errors.push({ code: problem.code, params: { key, ...problem.params }, where: GP.locate(pkg, where) });
        } else if (!files.has(key)) {
            files.set(key, { buffer: info.buffer, extension: info.extension });
        }
    });
    return { files, errors };
}

module.exports = { checkMedia };
