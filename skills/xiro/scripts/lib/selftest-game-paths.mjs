/**
 * Autocomprobación de los juegos con decisiones (.xirogame formato 2). La llama checkGames:
 * caminos del spec → árbol de XiRo (claves n1…, opciones con su texto, nodos ordenados), errores del
 * spec con mensajes que dicen qué corregir, y el mapa de la vista previa.
 */

import { buildGame } from './game.mjs';
import { pathMapSvg } from './game-paths.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const survey = (texts, extra = {}) => ({
    question_text: '¿Por dónde seguimos?', type: 'survey', time_limit: 20,
    options: texts.map(option_text => ({ option_text, is_correct: false, order_index: null })), ...extra
});
const slide = { background: { color: '#ffffff' }, elements: [{ type: 'rect', x: 0, y: 0, w: 100, h: 100, props: { fill: '#000000' } }] };
const quiz = {
    question_text: '¿2 + 2?', type: 'quiz', time_limit: 20,
    options: [{ option_text: '3', is_correct: false }, { option_text: '4', is_correct: true }]
};
const gameOf = items => ({ game: { name: 'Caminos', language: 'es' }, items });
const fork = () => [
    { key: 'inicio', next: 'cruce', slide },
    { key: 'cruce', to: ['bosque', 'rio'], question: survey(['Bosque', 'Río']) },
    { key: 'bosque', next: 'final', slide },
    { key: 'rio', next: 'final', slide },
    { key: 'final', next: null, slide }
];
const edit = change => {
    const items = fork();
    change(items);
    return gameOf(items);
};

/** Specs con caminos que el generador debe rechazar, y qué debe decir el mensaje. */
const PATH_ERRORS = [
    ['elemento sin clave', edit(items => delete items[2].key), 'key'],
    ['clave repetida', edit(items => { items[3].key = 'bosque'; }), 'repetida'],
    ['destino que no existe', edit(items => { items[2].next = 'cueva'; }), 'cueva'],
    ['menos destinos que opciones', edit(items => { items[1].to = ['bosque']; }), '"to"'],
    ['encuesta con next', edit(items => { items[1].next = 'bosque'; }), '"next"'],
    ['diapositiva con to', edit(items => { items[0].to = ['cruce']; }), '"to"'],
    ['pregunta que puntúa', edit(items => { items[2] = { key: 'bosque', next: 'final', question: quiz }; }), 'no se admite'],
    ['bucle', edit(items => { items[4].next = 'inicio'; }), 'bucle']
];

async function checkPathErrors(report, baseDir, raster) {
    for (const [name, spec, expected] of PATH_ERRORS) {
        try {
            await buildGame(clone(spec), { baseDir, raster });
            report.fail(`camino inválido «${name}»: el generador lo aceptó`);
        } catch (err) {
            if (String(err.message).toLowerCase().includes(expected.toLowerCase())) report.ok(`camino inválido «${name}»: rechazado`);
            else report.fail(`camino inválido «${name}»: el mensaje no menciona «${expected}»: ${err.message}`);
        }
    }
}

async function checkFork(report, baseDir, raster) {
    const { pkg, outline, paths } = await buildGame(gameOf(fork()), { baseDir, raster });
    const tree = pkg.decisionTree;
    if (pkg.formatVersion !== 2 || !tree) return report.fail(`juego con caminos: formato ${pkg.formatVersion} y árbol ${JSON.stringify(tree)}`);
    const keys = pkg.items.map(item => item.node_key).join();
    if (keys !== 'n1,n2,n3,n4,n5' || tree.start !== 'n1') report.fail(`claves de nodo inesperadas: ${keys}, inicio ${tree.start}`);
    const options = JSON.stringify(tree.nodes.n2.options);
    if (options !== JSON.stringify([{ text: 'Bosque', to: 'n3' }, { text: 'Río', to: 'n4' }])) report.fail(`opciones del cruce: ${options}`);
    if (!(tree.nodes.n5.x > tree.nodes.n3.x && tree.nodes.n3.x > tree.nodes.n2.x)) report.fail('los nodos no quedan ordenados de izquierda a derecha');
    if (!outline[1].includes('bosque') || !outline[1].includes('rio')) report.fail(`el resumen no dice a dónde lleva el cruce: ${outline[1]}`);
    const svg = pathMapSvg(paths);
    const missing = ['inicio', 'cruce', 'bosque', 'rio', 'final', 'Bosque'].filter(label => !svg.includes(label));
    if (missing.length || (svg.match(/<path /g) || []).length !== 5) report.fail(`mapa de la vista previa incompleto (faltan ${missing.join(', ')})`);
    else report.ok('juego con caminos: formato 2, árbol ordenado, resumen y mapa');
    const linear = await buildGame(gameOf([{ slide }]), { baseDir, raster });
    if (linear.pkg.formatVersion !== 1 || 'decisionTree' in linear.pkg || linear.paths) report.fail('un juego sin caminos debe seguir en el formato 1');
}

/** Tono del final: sobrio por defecto, celebración si se pide, y solo en juegos con caminos. */
async function checkEndTone(report, baseDir, raster) {
    const calm = await buildGame(gameOf(fork()), { baseDir, raster });
    const party = await buildGame({ ...gameOf(fork()), game: { name: 'Caminos', language: 'es', decision_end_tone: 'celebrate' } }, { baseDir, raster });
    const toneInGame = 'decision_end_tone' in party.pkg.game;
    if (calm.pkg.decisionEndTone !== 'calm' || party.pkg.decisionEndTone !== 'celebrate' || toneInGame) {
        report.fail(`tono del final: sobrio ${calm.pkg.decisionEndTone}, celebración ${party.pkg.decisionEndTone}, dentro de game ${toneInGame}`);
    } else report.ok('tono del final: sobrio por defecto y celebración fuera de "game"');
    for (const [name, spec, expected] of [
        ['tono desconocido', { ...gameOf(fork()), game: { name: 'Caminos', decision_end_tone: 'fiesta' } }, 'decision_end_tone'],
        ['tono en un juego lineal', { game: { name: 'Lineal', decision_end_tone: 'calm' }, items: [{ slide }] }, 'decisiones']
    ]) {
        try {
            await buildGame(spec, { baseDir, raster });
            report.fail(`«${name}»: el generador lo aceptó`);
        } catch (err) {
            if (String(err.message).includes(expected)) report.ok(`«${name}»: rechazado`);
            else report.fail(`«${name}»: el mensaje no menciona «${expected}»: ${err.message}`);
        }
    }
}

/**
 * @param {{ok: Function, fail: Function}} report
 * @param {{baseDir: string, raster: Object}} options - raster: el sustituto de Chrome de selftest-game.mjs
 */
export async function checkGamePaths(report, { baseDir, raster }) {
    await checkFork(report, baseDir, raster);
    await checkEndTone(report, baseDir, raster);
    await checkPathErrors(report, baseDir, raster);
}
