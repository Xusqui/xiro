/**
 * @fileoverview Reglas puras del editor de caminos («Mapa de metro»): claves de nodo, árbol en línea
 * recta al activar el interruptor, sincronía con los elementos del juego, enlaces (un bucle se rechaza
 * al soltar), opciones nuevas de una encuesta cambiada en el banco y orden automático.
 * Nunca cambia lo que recibe: cada operación devuelve un árbol nuevo (así deshacer es guardar copias).
 * Formato del árbol y validación: core/decision-tree.js (global XiroDecisionTree).
 */

const COLUMN_WIDTH = 280;
const ROW_HEIGHT = 150;
const KEY_NUMBER = /^n(\d{1,5})$/;

const clone = value => JSON.parse(JSON.stringify(value));
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const itemType = item => (item.slide_type === 'question' ? item.question_type : item.slide_type);

/** Texto de una opción del banco (las filas lo traen como optionText, option_text o text). */
function bankOptionText(option) {
    const text = option?.optionText ?? option?.option_text ?? option?.text ?? '';
    return typeof text === 'string' ? text.trim() : '';
}

/** @returns {string[]} Textos de las opciones de la encuesta tal como están ahora en el banco */
export function optionTexts(item) {
    return (item?.options || []).map(bankOptionText);
}

/** 'options' si el paso decide por votación, 'next' si tiene un solo destino, null si no se admite. */
export function stepKindOf(item) {
    if (item.slide_type === 'question') {
        if (XiroDecisionTree.DECIDING_QUESTION_TYPES.includes(item.question_type)) return 'options';
        return XiroDecisionTree.SINGLE_NEXT_QUESTION_TYPES.includes(item.question_type) ? 'next' : null;
    }
    return XiroDecisionTree.ALLOWED_SLIDE_TYPES.includes(item.slide_type) ? 'next' : null;
}

/** @returns {Array<{position: number, type: string}>} Elementos que no se admiten (posición desde 1) */
export function unsupportedItems(items) {
    return items.flatMap((item, index) => (stepKindOf(item) ? [] : [{ position: index + 1, type: itemType(item) }]));
}

/** Copia de los elementos con clave de nodo: respeta las que hay y da la siguiente libre al resto. */
export function assignNodeKeys(items) {
    const numbers = items.map(item => Number(KEY_NUMBER.exec(item.node_key || '')?.[1] || 0));
    let next = Math.max(0, ...numbers);
    return items.map(item => (KEY_NUMBER.test(item.node_key || '') ? { ...item } : { ...item, node_key: `n${++next}` }));
}

function emptyNode(item, x, y) {
    if (stepKindOf(item) === 'options') return { x, y, options: (item.options || []).map(o => ({ text: bankOptionText(o) })) };
    return { x, y };
}

/** Árbol en línea recta (al activar el interruptor): cada opción lleva al siguiente y el último termina. */
export function createLinearTree(items) {
    const nodes = {};
    items.forEach((item, index) => {
        const to = index + 1 < items.length ? items[index + 1].node_key : null;
        const node = emptyNode(item, 0, index * ROW_HEIGHT);
        if (node.options) node.options.forEach(option => (option.to = to));
        else node.next = to;
        nodes[item.node_key] = node;
    });
    return { version: XiroDecisionTree.TREE_VERSION, start: items[0]?.node_key ?? null, nodes };
}

function dropLinksTo(node, removed) {
    if (node.options) node.options.forEach(option => removed.has(option.to) && delete option.to);
    else if (removed.has(node.next)) delete node.next;
}

/**
 * Pone el árbol al día con los elementos del juego: quita los nodos de elementos borrados (los enlaces que
 * iban a ellos quedan sin destino) y añade un nodo sin enlaces, debajo de todo, para cada elemento nuevo.
 */
export function syncTreeWithItems(tree, items) {
    const synced = clone(tree);
    const keys = new Set(items.map(item => item.node_key));
    const removed = new Set(Object.keys(synced.nodes).filter(key => !keys.has(key)));
    removed.forEach(key => delete synced.nodes[key]);
    Object.values(synced.nodes).forEach(node => dropLinksTo(node, removed));
    const bottom = Math.max(0, ...Object.values(synced.nodes).map(node => node.y + ROW_HEIGHT));
    items.filter(item => !has(synced.nodes, item.node_key)).forEach((item, index) => {
        synced.nodes[item.node_key] = emptyNode(item, index * COLUMN_WIDTH, bottom);
    });
    if (!has(synced.nodes, synced.start)) synced.start = items[0]?.node_key ?? null;
    return synced;
}

function targetsOf(node) {
    const links = node.options ? node.options.map(option => option.to) : [node.next];
    return links.filter(to => typeof to === 'string');
}

/** ¿Enlazar from → to cerraría un bucle? (to ya lleva hasta from, o es el mismo nodo) */
export function wouldCreateCycle(tree, from, to) {
    const pending = [to];
    const seen = new Set();
    while (pending.length) {
        const key = pending.pop();
        if (key === from) return true;
        if (seen.has(key) || !tree.nodes[key]) continue;
        seen.add(key);
        pending.push(...targetsOf(tree.nodes[key]));
    }
    return false;
}

/**
 * Cambia el destino de una opción (option = índice) o del paso de un solo destino (option = null).
 * @param {Object} tree
 * @param {{node: string, option: ?number}} link
 * @param {string|null|undefined} to - Clave, null = fin de la partida, undefined = sin destino
 * @returns {{tree: Object, error?: 'cycle'}}
 */
export function linkTo(tree, link, to) {
    if (typeof to === 'string' && wouldCreateCycle(tree, link.node, to)) return { tree, error: 'cycle' };
    const updated = clone(tree);
    const node = updated.nodes[link.node];
    const holder = link.option === null ? node : node.options[link.option];
    const field = link.option === null ? 'next' : 'to';
    if (to === undefined) delete holder[field];
    else holder[field] = to;
    return { tree: updated };
}

export function setStart(tree, key) {
    return { ...clone(tree), start: key };
}

export function moveNode(tree, key, x, y) {
    const moved = clone(tree);
    moved.nodes[key].x = Math.max(0, Math.round(x));
    moved.nodes[key].y = Math.max(0, Math.round(y));
    return moved;
}

/** Encuesta cambiada en el banco: opciones nuevas; las que siguen igual conservan su destino. */
export function refreshOptions(tree, key, item) {
    const updated = clone(tree);
    const previous = new Map((updated.nodes[key].options || []).map(option => [option.text, option]));
    updated.nodes[key].options = (item.options || []).map(raw => {
        const text = bankOptionText(raw);
        const old = previous.get(text);
        return old && has(old, 'to') ? { text, to: old.to } : { text };
    });
    return updated;
}

/** Ordena el mapa: por columnas desde el inicio (regla común de core/decision-tree.js). */
export function autoLayout(tree) {
    return XiroDecisionTree.layoutTree(tree);
}

/** Avisos de validateDecisionTree agrupados por nodo ('' = los del árbol entero). */
export function errorsByNode(errors) {
    const grouped = {};
    errors.forEach(error => {
        const key = error.where?.node || error.params?.node || '';
        (grouped[key] = grouped[key] || []).push(error);
    });
    return grouped;
}
