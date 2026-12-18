/**
 * Lo que haría XiRo con un .xirogame antes de escribir nada: el validador y la comprobación de recursos
 * reales (GamePackageValidator.js e import-media.js, copiados en lib/xiro/).
 */

import { checkMedia, gamePkg, validateGamePackage } from './xiro.mjs';
import { PackageError } from './check.mjs';

/**
 * @param {string} text - Contenido del .xirogame
 * @returns {{pkg: Object|null, errors: Array<{code: string, params: Object, where: Object}>}} pkg normalizado; null si no pasa el validador
 * @throws {PackageError} Si no es JSON o pasa de 100 MB
 */
export function simulateGameImport(text) {
    if (Buffer.byteLength(text, 'utf8') > gamePkg.MAX_PACKAGE_BYTES) throw new PackageError('GAME_PACKAGE_TOO_LARGE', 'el juego pasa de 100 MB: reduce o quita imágenes y audios');
    let data;
    try {
        data = JSON.parse(text.replace(/^﻿/, ''));
    } catch (err) {
        throw new PackageError('GAME_PACKAGE_INVALID', `no es JSON válido: ${err.message}`);
    }
    const { value, errors } = validateGamePackage(data);
    if (errors.length) return { pkg: null, errors };
    return { pkg: value, errors: checkMedia(value).errors };
}

const MESSAGES = {
    not_a_game_package: () => 'no es un juego de XiRo!',
    too_new: p => `es de una versión más nueva del formato (${p.version}; esta skill conoce la ${p.supported})`,
    unknown_item: p => `clase de elemento desconocida (${p.kind}${p.slide_type ? `, ${p.slide_type}` : ''})`,
    missing_question: p => `apunta a la pregunta ${p.index}, que no existe`,
    bad_media_entry: () => 'entrada de media no válida',
    missing_media: p => `falta el recurso ${p.key}`,
    external_media: p => `la imagen o el audio tiene que ir dentro del archivo, no enlazado (${p.value})`,
    media_unsupported: p => `${p.key} no es una imagen ni un audio admitidos`,
    media_too_large: p => `${p.key} pasa de ${p.maxMb} MB`,
    media_not_allowed_here: p => `${p.key}: ese tipo de recurso no vale en este sitio`,
    media_unsafe_svg: p => `${p.key}: el SVG lleva contenido que XiRo no admite`,
    decision_tree_needs_v2: () => 'trae caminos pero no es del formato 2',
    bad_decision_tree: p => (TREE_MESSAGES[p.reason] ? TREE_MESSAGES[p.reason](p) : `el camino no es válido (${p.reason})`)
};

// Motivos de core/decision-tree.js (los de claves y destinos los para antes game-paths.mjs)
const TREE_MESSAGES = {
    type_not_allowed: () => 'este tipo no se admite en un juego con decisiones: solo encuestas, nubes de palabras, diapositivas e instrucciones',
    cycle: () => 'forma un bucle: un camino vuelve a un paso anterior, y en XiRo nunca se repite un paso',
    unreachable: () => 'ningún camino llega aquí desde el primer elemento',
    option_without_text: () => 'una encuesta que decide necesita texto en cada opción',
    options_changed: () => 'las opciones del camino no coinciden con las de la encuesta',
    bad_tree: p => `el árbol está mal formado${p.message ? `: ${p.message}` : ''}`
};

/**
 * «Elemento 5 · opción 2 · option_image_url: falta el recurso m3».
 * @param {{code: string, params: Object, where: Object}} error
 * @param {Object<string, string>} [labels] - Clave de nodo → "key" del spec, en juegos con decisiones
 */
export function describeGameError({ code, params, where }, labels) {
    const place = [
        where.section === 'game' && 'Ajustes del juego',
        where.item && `Elemento ${where.item}`,
        where.node && `paso «${(labels && labels[where.node]) || where.node}»`,
        where.question && `«${where.question}»`,
        where.element && `elemento ${where.element} del lienzo`,
        where.option && `opción ${where.option}`,
        where.media && `recurso ${where.media}`,
        where.field
    ].filter(Boolean);
    const message = MESSAGES[code] ? MESSAGES[code](params) : params.message || code;
    return `${place.length ? `${place.join(' · ')}: ` : ''}${message}`;
}
