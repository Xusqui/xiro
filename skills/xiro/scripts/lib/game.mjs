/**
 * Construye un juego personalizado completo (.xirogame) a partir de un spec JSON (formato en
 * references/juego.md): diapositivas libres, instrucciones y preguntas en un solo archivo y en su orden.
 * Al final lo comprueba con el validador real de XiRo: si no lo importaría, no devuelve nada.
 */

import * as R from './rules.mjs';
import { buildCanvases, SpecError, TOOL_MARK } from './build.mjs';
import { GameMedia } from './game-media.mjs';
import { questionFrom } from './game-questions.mjs';
import { simulateGameImport, describeGameError } from './game-check.mjs';
import { isObj, clean, unknownKeys, enumValue, intValue } from './spec-values.mjs';
import { gamePkg, howtoTopics } from './xiro.mjs';
import { PATH_KEYS, pathSuffix, readPaths } from './game-paths.mjs';

const ITEM_KEYS = ['slide', 'question', 'howto'];
// Los demás ajustes (rachas, puntos al azar, tema…) pasan tal cual y los comprueba el validador de XiRo
const NOT_FOR_SPEC = { pin: 'el PIN lo crea XiRo! al importar', questions: 'las preguntas van en "items"', image_url: 'la portada va en "cover"' };

/** Clase del elemento ('slide' | 'question' | 'howto'), con exactamente una. */
function itemKind(item, where) {
    if (!isObj(item)) throw new SpecError(`${where}: debe ser un objeto con "slide", "question" o "howto"`);
    const input = clean(item);
    PATH_KEYS.forEach(key => delete input[key]);
    unknownKeys(input, [...ITEM_KEYS, ...PATH_KEYS], where);
    const kinds = Object.keys(input);
    if (kinds.length !== 1) throw new SpecError(`${where}: lleva ${kinds.length} clases y tiene que ser una sola: "slide", "question" o "howto"`);
    return kinds[0];
}

function checkSpec(spec) {
    if (!isObj(spec)) throw new SpecError('el spec debe ser un objeto JSON');
    const top = clean(spec);
    unknownKeys(top, ['game', 'items'], 'spec');
    if (!isObj(top.game)) throw new SpecError('spec: falta "game" con los ajustes del juego (al menos "name")');
    if (!Array.isArray(top.items) || !top.items.length || top.items.length > gamePkg.MAX_ITEMS) {
        throw new SpecError(`spec: "items" debe ser una lista de 1 a ${gamePkg.MAX_ITEMS} elementos`);
    }
    const game = clean(top.game);
    if (typeof game.name !== 'string' || !game.name.trim()) throw new SpecError('game: falta "name" (nombre del juego)');
    Object.keys(NOT_FOR_SPEC).forEach(key => {
        if (key in game) throw new SpecError(`game: quita "${key}": ${NOT_FOR_SPEC[key]}`);
    });
    return { game, items: top.items, kinds: top.items.map((item, i) => itemKind(item, `Elemento ${i + 1}`)) };
}

/** Tono del final de un juego con caminos: calm (sobrio, por defecto) o celebrate. */
function decisionEndTone(value, paths) {
    if (value === undefined) return 'calm';
    if (!paths) throw new SpecError('game: "decision_end_tone" solo vale en juegos con decisiones (elementos con "key")');
    return enumValue(value, ['calm', 'celebrate'], 'game', 'decision_end_tone');
}

/** Lienzos con cada asset:aN cambiado por su media:<clave>. */
function canvasesWithMedia(built, media) {
    const refs = new Map(built.assets.list.map(asset => [R.assetRef(asset.id), media.add(asset.mime, asset.buffer)]));
    return built.canvases.map(canvas => R.mapCanvasMedia(canvas, { image: url => refs.get(url) || url }).canvas);
}

/** Función que da la data: URI de cada imagen de los lienzos (para pintarlos fuera de XiRo). */
export function assetResolver(assets) {
    const byRef = new Map(assets.map(asset => [R.assetRef(asset.id), asset]));
    return url => (byRef.has(url) ? `data:${byRef.get(url).mime};base64,${byRef.get(url).buffer.toString('base64')}` : url);
}

/** Portada: un recurso de imagen o { "slide": N }, la diapositiva N del juego tal como se ve. */
async function coverRef(cover, built, media) {
    if (cover === undefined || cover === null) return null;
    if (!isObj(cover) || cover.slide === undefined) return (await media.image(cover, 'game · cover')).ref;
    if (!built.canvases.length) throw new SpecError('game · cover: el juego no tiene diapositivas');
    const number = intValue(cover.slide, 1, built.canvases.length, 'game · cover', 'slide');
    if (!media.raster) throw new SpecError('game · cover: hace falta Chrome para usar una diapositiva de portada; pon una imagen');
    return media.add('image/png', media.raster.canvas(built.canvases[number - 1], assetResolver(built.assets.list)));
}

/** Todas las preguntas, en orden. Junta los errores de todas para corregirlas de una vez. */
async function buildQuestions({ items, kinds }, media) {
    const questions = [];
    const errors = [];
    for (let i = 0; i < items.length; i++) {
        if (kinds[i] !== 'question') continue;
        try {
            questions.push({ item: i + 1, ...(await questionFrom(items[i].question, media, `Elemento ${i + 1}`)) });
        } catch (err) {
            if (!(err instanceof SpecError)) throw err;
            errors.push(...err.message.split('\n'));
        }
    }
    if (errors.length) throw new SpecError(`hay ${errors.length} error(es) en las preguntas:\n${errors.map(e => `  - ${e}`).join('\n')}`);
    return questions;
}

/** Elementos del paquete y, para el resumen, qué es cada uno. */
function assemble({ items, kinds }, canvases, questions, paths) {
    const { items: built, outline } = assembleItems({ items, kinds }, canvases, questions);
    if (!paths) return { items: built, outline };
    return {
        items: built.map((item, i) => ({ ...item, node_key: paths.nodeKeys[i] })),
        outline: outline.map((line, i) => line + pathSuffix(paths, paths.nodeKeys[i]))
    };
}

function assembleItems({ items, kinds }, canvases, questions) {
    const next = { slide: 0, question: 0 };
    const outline = [];
    const built = items.map((item, i) => {
        if (kinds[i] === 'howto') {
            outline.push(`Instrucciones de ${item.howto}`);
            return { kind: 'slide', slide_type: 'howto', slide_howto: enumValue(item.howto, howtoTopics, `Elemento ${i + 1}`, 'howto') };
        }
        const index = next[kinds[i]]++;
        if (kinds[i] === 'question') {
            outline.push(`Pregunta ${questions[index].question.type} — «${questions[index].question.questionText}»`);
            return { kind: 'question', index };
        }
        outline.push(`Diapositiva ${index + 1} — «${R.firstText(canvases[index]) || 'sin texto'}»`);
        return { kind: 'slide', slide_type: 'canvas', slide_canvas: canvases[index] };
    });
    return { items: built, outline };
}

/**
 * Spec → juego. Lanza SpecError con un mensaje claro si algo no vale.
 * @param {Object} spec
 * @param {{baseDir: string, raster: Object|null}} options - raster: createRaster() de raster.mjs, o null sin Chrome
 * @returns {Promise<{name: string, pkg: Object, text: string, bytes: number, outline: string[], paths: Object|null, areas: Object[], notes: string[],
 *   slides: {canvases: Object[], imported: Object[], assets: Object[], warnings: string[]}}>}
 */
export async function buildGame(spec, { baseDir, raster }) {
    const checked = checkSpec(spec);
    const { cover, decision_end_tone: endToneSpec, ...settings } = checked.game;
    const slideSpecs = checked.items.filter((_item, i) => checked.kinds[i] === 'slide').map(item => item.slide);
    const built = await buildCanvases(slideSpecs, { baseDir, seed: settings.name });
    const media = new GameMedia({ baseDir, raster });
    const image = await coverRef(cover, built, media);
    const questions = await buildQuestions(checked, media);
    const questionOf = [];
    questions.forEach(q => { questionOf[q.item - 1] = q.question; });
    const paths = readPaths(checked.items, questionOf);
    const endTone = decisionEndTone(endToneSpec, paths);
    const { items, outline } = assemble(checked, canvasesWithMedia(built, media), questions, paths);
    const pkg = {
        format: gamePkg.FORMAT,
        // Solo los juegos con decisiones usan el formato 2; los demás se importan también en XiRo anteriores
        formatVersion: paths ? gamePkg.DECISION_FORMAT_VERSION : gamePkg.LINEAR_FORMAT_VERSION,
        generator: TOOL_MARK,
        exportedAt: new Date().toISOString(),
        game: { ...settings, ...(image ? { image_url: image } : {}) },
        bank: { questions: questions.map(q => q.question) },
        items,
        // El tono va fuera de "game", como lo exporta XiRo (las instalaciones sin el ajuste lo ignoran)
        ...(paths ? { decisionTree: paths.tree, decisionEndTone: endTone } : {}),
        media: media.table
    };
    const text = JSON.stringify(pkg);
    const { errors } = simulateGameImport(text);
    if (errors.length) throw new SpecError(`XiRo no importaría el juego (${errors.length}):\n${errors.map(e => `  - ${describeGameError(e, paths && paths.labels)}`).join('\n')}`);
    return {
        name: settings.name.trim(), pkg, text, bytes: Buffer.byteLength(text, 'utf8'), outline, paths,
        areas: questions.filter(q => q.area).map(q => ({ item: q.item, ...q.area })),
        notes: [...built.notes, ...media.notes],
        slides: { canvases: built.canvases, imported: built.imported, assets: built.assets.list, warnings: built.warnings }
    };
}
