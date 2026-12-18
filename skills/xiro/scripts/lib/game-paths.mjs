/**
 * Juegos con decisiones en el spec (references/juego.md, «Juegos con decisiones»): cada elemento lleva
 * "key" (un nombre legible) y "next" (un destino) o, si es una encuesta que decide, "to" (un destino por
 * opción). Aquí se pasan a las claves de XiRo (n1, n2… en el orden de items), al árbol de
 * core/decision-tree.js con sus nodos ya ordenados, y al mapa SVG de la vista previa.
 */

import { SpecError } from './spec-values.mjs';
import { decisionTree as DT } from './xiro.mjs';

export const PATH_KEYS = ['key', 'next', 'to'];
const LABEL_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/i;
const where = i => `Elemento ${i + 1}`;
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

/** Si algún elemento lleva "key", "next" o "to", el juego es con decisiones. */
export const hasPaths = items => items.some(item => PATH_KEYS.some(key => has(item, key)));

function readLabels(items) {
    const firstUse = new Map();
    return items.map((item, i) => {
        if (typeof item.key !== 'string' || !LABEL_RE.test(item.key)) {
            throw new SpecError(`${where(i)}: falta "key" o no vale (letras, números, - y _, hasta 40); en un juego con decisiones todos los elementos la llevan`);
        }
        if (firstUse.has(item.key)) throw new SpecError(`${where(i)}: la clave "${item.key}" está repetida (también en el elemento ${firstUse.get(item.key) + 1})`);
        firstUse.set(item.key, i);
        return item.key;
    });
}

/** Clave de XiRo del destino: null termina la partida. */
function destination(label, nodeOf, place) {
    if (label === null) return null;
    if (typeof label === 'string' && nodeOf.has(label)) return nodeOf.get(label);
    throw new SpecError(`${place} lleva a ${JSON.stringify(label)}, que no es la clave de ningún elemento (o null para terminar)`);
}

function decidingNode(item, question, nodeOf, i) {
    if (has(item, 'next')) throw new SpecError(`${where(i)}: una encuesta que decide lleva "to" (un destino por opción), no "next"`);
    const texts = question.options.map(option => option.optionText);
    if (!Array.isArray(item.to) || item.to.length !== texts.length) {
        throw new SpecError(`${where(i)}: "to" debe ser una lista con ${texts.length} destinos, uno por opción y en su orden`);
    }
    return { options: texts.map((text, j) => ({ text, to: destination(item.to[j], nodeOf, `${where(i)} · opción ${j + 1}`) })) };
}

function singleNode(item, nodeOf, i) {
    if (has(item, 'to')) throw new SpecError(`${where(i)}: solo las encuestas que deciden llevan "to"; aquí va "next" (un destino o null)`);
    if (!has(item, 'next')) throw new SpecError(`${where(i)}: falta "next" (clave del paso siguiente, o null para terminar)`);
    return { next: destination(item.next, nodeOf, `${where(i)} · "next"`) };
}

/**
 * Árbol del juego, o null si no tiene caminos.
 * @param {Object[]} items - Elementos del spec
 * @param {Array<Object|undefined>} questionOf - Pregunta del paquete de cada elemento (undefined si no es pregunta)
 * @returns {{tree: Object, nodeKeys: string[], labels: Object<string, string>}|null}
 * @throws {SpecError} Si falta una clave o un destino
 */
export function readPaths(items, questionOf) {
    if (!hasPaths(items)) return null;
    const labels = readLabels(items);
    const nodeKeys = labels.map((_label, i) => `n${i + 1}`);
    const nodeOf = new Map(labels.map((label, i) => [label, nodeKeys[i]]));
    const nodes = {};
    items.forEach((item, i) => {
        const question = questionOf[i];
        const deciding = question && DT.DECIDING_QUESTION_TYPES.includes(question.type);
        nodes[nodeKeys[i]] = { x: 0, y: 0, ...(deciding ? decidingNode(item, question, nodeOf, i) : singleNode(item, nodeOf, i)) };
    });
    const tree = DT.layoutTree({ version: DT.TREE_VERSION, start: nodeKeys[0], nodes });
    return { tree, nodeKeys, labels: Object.fromEntries(nodeKeys.map((key, i) => [key, labels[i]])) };
}

/** « → bosque | rio» o « → fin», para el resumen de la orden. */
export function pathSuffix(paths, nodeKey) {
    const node = paths.tree.nodes[nodeKey];
    const name = to => (to === null ? 'fin' : paths.labels[to]);
    const targets = Array.isArray(node.options) ? node.options.map(option => name(option.to)) : [name(node.next)];
    return ` [${paths.labels[nodeKey]}] → ${targets.join(' | ')}`;
}

export { pathMapSvg } from './game-paths-map.mjs';
