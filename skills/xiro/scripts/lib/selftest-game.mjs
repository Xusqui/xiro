/**
 * Autocomprobación de los juegos completos (.xirogame). La llama selftest.mjs:
 *   checkGames    los ejemplos de examples/juegos/, los 13 tipos de pregunta, los errores del spec, el formato
 *                 y las imágenes (selftest-game-media.mjs)
 *   compareGames  el validador copiado da lo mismo que el real del repo, en paquetes buenos y malos
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildGame } from './game.mjs';
import { QUESTION_KEYS, PACKAGE_KEY_BY_FIELD } from './game-questions.mjs';
import { simulateGameImport } from './game-check.mjs';
import { createRaster } from './raster.mjs';
import { checkGameMedia } from './selftest-game-media.mjs';
import { checkGamePaths } from './selftest-game-paths.mjs';
import { QUESTION_TYPES } from './bank.mjs';
import { howtoTopics, questionSchema, questionTypes } from './xiro.mjs';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64)]);
const SVG = "<svg viewBox='0 0 200 100'><rect width='200' height='100' fill='#ffffff'/></svg>";

/** Sustituto de Chrome para probar sin navegador: siempre el mismo PNG. */
const fakeRaster = { svg: () => PNG_1X1, canvas: () => PNG_1X1 };
const clone = value => JSON.parse(JSON.stringify(value));
const quiz = (extra = {}) => ({
    question_text: '¿Cuánto es 2 + 2?', type: 'quiz', time_limit: 20,
    options: [{ option_text: '3', is_correct: false }, { option_text: '4', is_correct: true }], ...extra
});
const hotspot = points => ({ question_text: 'Toca el punto', type: 'hotspot', time_limit: 20, url_recurso: { svg: SVG }, hotspot_area: { points } });
const gameOf = (items, game = {}) => ({ game: { name: 'Prueba', language: 'es', ...game }, items });
const slide = { background: { color: '#ffffff' }, elements: [{ type: 'rect', x: 0, y: 0, w: 100, h: 100, props: { fill: '#000000' } }] };

/** Specs que el generador debe rechazar, y qué debe decir el mensaje para poder corregirlo. */
const GAME_ERRORS = [
    ['sin elementos', gameOf([]), 'items'],
    ['sin nombre', gameOf([{ question: quiz() }], { name: '' }), 'name'],
    ['ajuste desconocido', gameOf([{ question: quiz() }], { pin: '123456' }), 'pin'],
    ['ajuste fuera de rango', gameOf([{ question: quiz() }], { streak_threshold: 99 }), 'streak_threshold'],
    ['elemento con dos clases', gameOf([{ question: quiz(), howto: 'quiz' }]), 'elemento 1'],
    ['elemento vacío', gameOf([{}]), 'elemento 1'],
    ['tema de instrucciones que no existe', gameOf([{ howto: 'parchis' }]), 'howto'],
    ['campo de pregunta desconocido', gameOf([{ question: quiz({ puntos: 3 }) }]), 'puntos'],
    ['quiz con dos correctas', gameOf([{ slide }, { question: quiz({ options: [{ option_text: 'a', is_correct: true }, { option_text: 'b', is_correct: true }] }) }]), 'elemento 2'],
    ['imagen que no existe', gameOf([{ question: quiz({ url_recurso: 'no-existe.png' }) }]), 'no existe'],
    ['audio en una opción', gameOf([{ question: quiz({ question_image_url: 'sonido.mp3' }) }]), 'audio'],
    ['hotspot sin área', gameOf([{ question: hotspot(undefined) }]), 'hotspot_area'],
    ['hotspot sin imagen', gameOf([{ question: { ...hotspot([[1, 1], [9, 1], [9, 9]]), url_recurso: null } }]), 'url_recurso'],
    ['vértice fuera de la imagen', gameOf([{ question: hotspot([[10, 10], [250, 10], [50, 50]]) }]), 'vértice 2'],
    ['área con dos vértices', gameOf([{ question: hotspot([[10, 10], [50, 50]]) }]), 'vértices'],
    ['portada de una diapositiva que no está', gameOf([{ slide }], { cover: { slide: 4 } }), 'cover'],
    ['imagen enlazada en el lienzo', gameOf([{ slide: { elements: [{ type: 'image', x: 0, y: 0, w: 100, h: 100, props: { src: 'https://example.com/a.png', embed: false } }] } }]), 'elemento 1']
];

async function checkGameErrors(report, baseDir) {
    for (const [name, spec, expected] of GAME_ERRORS) {
        try {
            await buildGame(clone(spec), { baseDir, raster: fakeRaster });
            report.fail(`juego inválido «${name}»: el generador lo aceptó`);
        } catch (err) {
            if (String(err.message).toLowerCase().includes(expected)) report.ok(`juego inválido «${name}»: rechazado`);
            else report.fail(`juego inválido «${name}»: el mensaje no menciona «${expected}»: ${err.message}`);
        }
    }
    try {
        await buildGame(gameOf([{ question: hotspot([[10, 10], [90, 10], [50, 50]]) }]), { baseDir, raster: null });
        report.fail('sin Chrome: un SVG en una pregunta debería dar un error claro');
    } catch (err) {
        if (!/chrome/i.test(err.message)) report.fail(`sin Chrome: el mensaje no lo explica: ${err.message}`);
    }
}

/** Un juego con una pregunta de cada ejemplo del esquema de bancos, con sus recursos como archivos. */
function everyTypeSpec(bankSchema) {
    const fileOf = { 'media:m1': 'foto.png', 'media:m2': 'sonido.mp3' };
    const withFiles = JSON.parse(JSON.stringify(bankSchema.questions), (_key, value) => fileOf[value] || value);
    const questions = withFiles.map(q => (q.type === 'hotspot' ? { ...hotspot([[20, 10], [100, 10], [100, 90]]), question_text: q.question_text } : q));
    return gameOf([{ slide }, ...QUESTION_TYPES.map(type => ({ howto: type })), ...questions.map(question => ({ question }))]);
}

async function checkEveryType(report, bankSchema, baseDir) {
    const { pkg } = await buildGame(everyTypeSpec(bankSchema), { baseDir, raster: fakeRaster });
    const missing = QUESTION_TYPES.filter(type => !pkg.bank.questions.some(q => q.type === type));
    if (missing.length) report.fail(`el juego pierde preguntas de tipo ${missing.join(', ')}`);
    const texts = pkg.items.filter(i => i.kind === 'question').map(i => pkg.bank.questions[i.index].questionText);
    if (texts.join('|') !== bankSchema.questions.map(q => q.question_text).join('|')) report.fail('el juego cambia el orden o el enunciado de las preguntas');
    if (Object.keys(pkg.media).length !== 2) report.fail(`cada recurso debe ir una sola vez: hay ${Object.keys(pkg.media).length} y son 2`);
    const audio = pkg.bank.questions.find(q => q.tipo_contenido === 'audio');
    if (!audio) report.fail('una pregunta con audio debe llevar tipo_contenido "audio"');
    const area = pkg.bank.questions.find(q => q.type === 'hotspot').hotspotArea;
    const [first] = area.points;
    if (area.aspect !== 2 || first.x !== 0.1 || first.y !== 0.1) report.fail(`área mal convertida de píxeles a 0-1: ${JSON.stringify(area)}`);
    if (pkg.items.length !== 1 + QUESTION_TYPES.length + bankSchema.questions.length) report.fail('el juego pierde elementos');
    report.ok(`juego con los ${QUESTION_TYPES.length} tipos de pregunta y todas las instrucciones`);
}

/** Si XiRo añade un tipo, un tema de instrucciones o un campo de pregunta, la skill tiene que enterarse. */
function checkFormatCoverage(report) {
    const differ = (a, b) => [...a].sort().join() !== [...b].sort().join();
    if (differ(QUESTION_TYPES, questionTypes.ids())) report.fail('QUESTION_TYPES de bank.mjs no coincide con question-types.js de XiRo');
    if (differ(QUESTION_TYPES, howtoTopics)) report.fail('hay tipos de pregunta sin instrucciones, o al revés: revisa references/juego.md');
    const known = QUESTION_KEYS.map(key => PACKAGE_KEY_BY_FIELD[key] || key);
    const unmapped = questionSchema.$_terms.keys.map(term => term.key).filter(key => key !== 'id' && !known.includes(key));
    if (unmapped.length) report.fail(`campos de pregunta de XiRo que la skill no escribe: ${unmapped.join(', ')}`);
    else report.ok('campos de pregunta: los de XiRo están todos cubiertos');
}

async function checkExamples(report, gamesDir, withChrome) {
    const texts = [];
    const raster = withChrome ? createRaster() : fakeRaster;
    for (const file of readdirSync(gamesDir).filter(f => /^[^.].*\.json$/.test(f)).sort()) {
        try {
            const spec = JSON.parse(readFileSync(path.join(gamesDir, file), 'utf8'));
            const game = await buildGame(spec, { baseDir: gamesDir, raster });
            const warnings = [...game.slides.warnings, ...report.designWarnings(game.slides, file)];
            if (warnings.length) report.fail(`juegos/${file}: ${warnings.join(' | ')}`);
            else report.ok(`juegos/${file}: ${game.pkg.items.length} elementos, ${game.pkg.bank.questions.length} preguntas, sin avisos`);
            texts.push([file, game.text]);
        } catch (err) {
            report.fail(`juegos/${file}: ${err.message}`);
        }
    }
    return texts;
}

/**
 * @param {{ok: Function, fail: Function, designWarnings: Function}} report
 * @param {{gamesDir: string, bankSchema: Object, withChrome: boolean}} options
 * @returns {Promise<Array<[string, string]>>} Paquetes construidos, para compareGames
 */
export async function checkGames(report, { gamesDir, bankSchema, withChrome }) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'xirogame-selftest-'));
    writeFileSync(path.join(dir, 'foto.png'), PNG_1X1);
    writeFileSync(path.join(dir, 'sonido.mp3'), MP3);
    try {
        checkFormatCoverage(report);
        await checkGameErrors(report, dir);
        await checkEveryType(report, bankSchema, dir);
        await checkGameMedia(report);
        await checkGamePaths(report, { baseDir: dir, raster: fakeRaster });
        const all = await buildGame(everyTypeSpec(bankSchema), { baseDir: dir, raster: fakeRaster });
        return [...(await checkExamples(report, gamesDir, withChrome)), ['todos-los-tipos', all.text]];
    } catch (err) {
        report.fail(`juegos: ${err.message}`);
        return [];
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

/** Paquetes mutados: lo que XiRo debe rechazar o aceptar tal cual. */
const MUTATIONS = {
    igual: () => {},
    otro_formato: p => { p.format = 'xiro-slide'; },
    version_nueva: p => { p.formatVersion = 99; },
    sin_items: p => { p.items = []; },
    con_pin: p => { p.game.pin = '123456'; },
    nombre_vacio: p => { p.game.name = ''; },
    idioma_raro: p => { p.game.language = 'xx'; },
    indice_fuera: p => { p.items.push({ kind: 'question', index: 999 }); },
    tipo_desconocido: p => { p.items.push({ kind: 'slide', slide_type: 'podcast' }); },
    pregunta_sin_tiempo: p => { delete p.bank.questions[0].time_limit; },
    tiempo_fuera: p => { p.bank.questions[0].time_limit = 500; },
    pregunta_campo_extra: p => { p.bank.questions[0].puntos = 3; },
    recurso_externo: p => { p.bank.questions[0].url_recurso = 'https://example.com/foto.png'; },
    recurso_ausente: p => { p.game.image_url = 'media:m999'; },
    clave_mala: p => { p.media.foto = { mime: 'image/png', data: 'AAAA' }; },
    base64_roto: p => { p.media.m1.data = '@@no@@'; },
    no_es_imagen: p => { p.media.m1.data = Buffer.from('x'.repeat(64)).toString('base64'); },
    imagen_enorme: p => { p.media.m1.data = Buffer.concat([PNG_1X1, Buffer.alloc(6 * 1024 * 1024)]).toString('base64'); },
    svg_en_pregunta: p => { p.media.m1 = { mime: 'image/svg+xml', data: Buffer.from(SVG.replace('<svg ', "<svg xmlns='http://www.w3.org/2000/svg' ")).toString('base64') }; },
    video_bueno: p => { p.items.push({ kind: 'slide', slide_type: 'video', slide_video: 'https://vimeo.com/123456' }); },
    video_malo: p => { p.items.push({ kind: 'slide', slide_type: 'video', slide_video: 'https://example.com/v' }); },
    camino_sin_inicio: p => { if (p.decisionTree) p.decisionTree.start = 'n999'; },
    camino_en_formato_1: p => { if (p.decisionTree) p.formatVersion = 1; }
};

/** Validador y comprobación de recursos: los dos pasos que hace XiRo antes de escribir nada. */
function realOutcome({ validateGamePackage, checkMedia }, text) {
    const { value, errors } = validateGamePackage(JSON.parse(text));
    if (errors.length) return { pkg: null, errors };
    return { pkg: value, errors: checkMedia(value).errors };
}

/**
 * @param {Object} report
 * @param {{validateGamePackage: Function, checkMedia: Function}} real - Módulos del repo
 * @param {Array<[string, string]>} texts - Paquetes de checkGames
 */
export function compareGames(report, real, texts) {
    let same = 0;
    let total = 0;
    for (const [file, text] of texts) {
        for (const [name, mutate] of Object.entries(MUTATIONS)) {
            const pkg = JSON.parse(text);
            mutate(pkg);
            const mutated = JSON.stringify(pkg);
            const expected = realOutcome(real, mutated);
            const { pkg: got, errors } = simulateGameImport(mutated);
            total++;
            if (JSON.stringify({ pkg: got, errors }) === JSON.stringify(expected)) same++;
            else report.fail(`${file} · ${name}: XiRo real=${JSON.stringify(expected.errors)} skill=${JSON.stringify(errors)}`);
        }
    }
    if (total && same === total) report.ok(`importador real de juegos: ${same}/${total} paquetes con el mismo resultado`);
    else report.fail(`importador real de juegos: ${same}/${total} paquetes con el mismo resultado`);
}
