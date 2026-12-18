/**
 * @fileoverview Árbol de un juego con decisiones: qué pasos admite y qué árbol se puede lanzar.
 * Formato: { version: 1, start: 'n1', nodes: { n1: { x, y, next }, n2: { x, y, options: [{ text, to }] } } }.
 * `next` o `to` a null es el final de la partida; un destino sin definir es un error. Cada elemento
 * del juego (pregunta o diapositiva) lleva su `node_key`, y las opciones del nodo copian el texto
 * de las del banco para notar si la encuesta cambió. Lo comparten el servidor, el editor del árbol
 * y la skill /xiro. No lo carga tv.html.
 * Expone window.XiroDecisionTree y module.exports (Node/Jest).
 */
(function (root) {
    'use strict';

    const TREE_VERSION = 1;
    const MAX_NODES = 1000;
    const NODE_KEY_RE = /^n\d{1,5}$/;
    const DECIDING_QUESTION_TYPES = ['survey', 'survey_multiple'];
    const SINGLE_NEXT_QUESTION_TYPES = ['word_cloud'];
    const ALLOWED_SLIDE_TYPES = ['canvas', 'howto', 'video', 'text', 'image', 'text-image', 'info'];
    // La actividad reparte puntos a mano, y estos juegos no tienen puntos
    const EXCLUDED_SLIDE_TYPES = ['comment'];

    const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
    const issue = (code, where, params) => ({ code: code, params: params || {}, where: where || {} });
    // Las opciones se cuentan desde 1, como en el editor
    const linkWhere = (node, index) => (index === null ? { node: node } : { node: node, option: index + 1 });

    /** 'options' si el paso decide por votación, 'next' si tiene un solo destino, null si no se admite. */
    function stepKind(item) {
        if (item.slide_type === 'question') {
            if (DECIDING_QUESTION_TYPES.indexOf(item.question_type) !== -1) return 'options';
            return SINGLE_NEXT_QUESTION_TYPES.indexOf(item.question_type) !== -1 ? 'next' : null;
        }
        return ALLOWED_SLIDE_TYPES.indexOf(item.slide_type) !== -1 ? 'next' : null;
    }

    const itemType = item => (item.slide_type === 'question' ? item.question_type : item.slide_type);

    /** Texto de una opción del árbol o del banco (las filas del banco lo traen como optionText). */
    function optionText(option) {
        if (!isObject(option)) return '';
        const text = option.text !== undefined ? option.text : option.optionText;
        return typeof text === 'string' ? text.trim() : '';
    }

    /** Enlaces del nodo: [{ index, to }], con index null para el destino único. */
    function linksOf(node) {
        if (Array.isArray(node.options)) {
            return node.options.map((option, index) => ({ index: index, to: isObject(option) ? option.to : undefined }));
        }
        return [{ index: null, to: node.next }];
    }

    /** Enlaces a nodos que existen (los únicos que cuentan para bucles y alcance). */
    function targetsOf(nodes, key) {
        return linksOf(nodes[key]).filter(link => typeof link.to === 'string' && has(nodes, link.to));
    }

    /** Nodos con clave válida, en un mapa sin prototipo. Las claves no válidas son errores. */
    function collectNodes(rawNodes, errors) {
        const nodes = Object.create(null);
        Object.keys(rawNodes).forEach(key => {
            if (!NODE_KEY_RE.test(key)) errors.push(issue('bad_node_key', { node: key }));
            else if (!isObject(rawNodes[key])) errors.push(issue('bad_node', { node: key }, { expected: 'object' }));
            else nodes[key] = rawNodes[key];
        });
        return nodes;
    }

    /** Elementos por clave. Uno sin clave o con la clave de otro no se jugaría: es un error (número desde 1). */
    function indexItems(items, errors) {
        const byKey = Object.create(null);
        (Array.isArray(items) ? items : []).forEach((item, index) => {
            if (!isObject(item)) return;
            const key = item.node_key;
            if (typeof key !== 'string' || has(byKey, key)) errors.push(issue('item_without_node', { item: index + 1 }));
            else byKey[key] = item;
        });
        return byKey;
    }

    function checkOptions(key, treeOptions, bankOptions, errors) {
        const bank = Array.isArray(bankOptions) ? bankOptions.map(optionText) : [];
        bank.forEach((text, index) => {
            if (text === '') errors.push(issue('option_without_text', linkWhere(key, index)));
        });
        const same = bank.length === treeOptions.length && bank.every((text, i) => text === optionText(treeOptions[i]));
        if (!same) errors.push(issue('options_changed', { node: key }));
    }

    function checkItem(key, node, item, errors) {
        const kind = stepKind(item);
        if (kind === null) return errors.push(issue('type_not_allowed', { node: key }, { type: itemType(item) }));
        if ((kind === 'options') !== Array.isArray(node.options)) {
            return errors.push(issue('bad_node', { node: key }, { expected: kind }));
        }
        if (kind === 'options') checkOptions(key, node.options, item.options, errors);
    }

    function checkLinks(key, nodes, errors) {
        linksOf(nodes[key]).forEach(link => {
            const where = linkWhere(key, link.index);
            if (link.to === undefined) errors.push(issue('missing_destination', where));
            else if (link.to !== null && !(typeof link.to === 'string' && has(nodes, link.to))) {
                errors.push(issue('unknown_destination', where, { to: link.to }));
            }
        });
    }

    /** Recorrido en profundidad sin recursión: un enlace a un nodo de la pila abierta cierra un bucle. */
    function findCycles(nodes, errors) {
        const state = Object.create(null);
        Object.keys(nodes).forEach(first => {
            if (state[first]) return;
            state[first] = 'open';
            const stack = [{ key: first, links: targetsOf(nodes, first), next: 0 }];
            while (stack.length > 0) {
                const frame = stack[stack.length - 1];
                if (frame.next >= frame.links.length) {
                    state[frame.key] = 'done';
                    stack.pop();
                    continue;
                }
                const link = frame.links[frame.next++];
                if (state[link.to] === 'open') errors.push(issue('cycle', linkWhere(frame.key, link.index), { to: link.to }));
                else if (!state[link.to]) {
                    state[link.to] = 'open';
                    stack.push({ key: link.to, links: targetsOf(nodes, link.to), next: 0 });
                }
            }
        });
    }

    function findUnreachable(nodes, start, errors) {
        const seen = Object.create(null);
        const queue = [start];
        seen[start] = true;
        for (let i = 0; i < queue.length; i++) {
            targetsOf(nodes, queue[i]).forEach(link => {
                if (seen[link.to]) return;
                seen[link.to] = true;
                queue.push(link.to);
            });
        }
        Object.keys(nodes).forEach(key => {
            if (!seen[key]) errors.push(issue('unreachable', { node: key }));
        });
    }

    /**
     * Comprueba que el árbol se puede lanzar. Devuelve todos los errores, no solo el primero; con un
     * árbol mal formado o demasiado grande devuelve solo ese error.
     * @param {*} tree - Árbol del juego (decision_tree)
     * @param {Array<{node_key: string, slide_type: string, question_type: ?string, options: Array}>} items
     *   Elementos del juego, cada uno con la clave de su nodo
     * @returns {Array<{code: string, params: Object, where: {node?: string, option?: number}}>}
     */
    function validateDecisionTree(tree, items) {
        if (!isObject(tree) || tree.version !== TREE_VERSION || !isObject(tree.nodes)) return [issue('bad_tree')];
        if (Object.keys(tree.nodes).length > MAX_NODES) return [issue('too_many_nodes', {}, { max: MAX_NODES })];
        const errors = [];
        const nodes = collectNodes(tree.nodes, errors);
        const hasStart = typeof tree.start === 'string' && has(nodes, tree.start);
        if (!hasStart) errors.push(issue('missing_start'));
        const byKey = indexItems(items, errors);
        Object.keys(nodes).forEach(key => {
            if (byKey[key]) checkItem(key, nodes[key], byKey[key], errors);
            else errors.push(issue('node_without_item', { node: key }));
            checkLinks(key, nodes, errors);
        });
        Object.keys(byKey).forEach(key => {
            if (!has(nodes, key)) errors.push(issue('item_without_node', { node: key }));
        });
        findCycles(nodes, errors);
        if (hasStart) findUnreachable(nodes, tree.start, errors);
        return errors;
    }

    // Separación del orden automático (el editor dibuja nodos de 200 px de ancho)
    const LAYOUT_COLUMN_WIDTH = 280;
    const LAYOUT_ROW_HEIGHT = 150;

    /** Columna de cada nodo: el camino más largo desde el inicio. Un bucle se corta al pasar del total. */
    function layoutColumns(nodes, start) {
        const columns = Object.create(null);
        const limit = Object.keys(nodes).length;
        columns[start] = 0;
        const pending = [start];
        while (pending.length > 0) {
            const key = pending.shift();
            targetsOf(nodes, key).forEach(link => {
                const column = columns[key] + 1;
                if (column > limit || (has(columns, link.to) && columns[link.to] >= column)) return;
                columns[link.to] = column;
                pending.push(link.to);
            });
        }
        return columns;
    }

    /**
     * Ordena el mapa por columnas desde el inicio; lo que no se alcanza va en una columna al final.
     * No cambia el árbol recibido. Lo usan el editor («Ordenar»), el generador de IA y la skill /xiro.
     * @param {{start: string, nodes: Object}} tree - Árbol con forma válida
     * @returns {Object} Copia con x e y de cada nodo
     */
    function layoutTree(tree) {
        const laid = JSON.parse(JSON.stringify(tree));
        const nodes = collectNodes(laid.nodes, []);
        const columns = has(nodes, laid.start) ? layoutColumns(nodes, laid.start) : Object.create(null);
        const last = Object.keys(columns).reduce((max, key) => Math.max(max, columns[key]), -1) + 1;
        const rows = Object.create(null);
        Object.keys(laid.nodes).forEach(key => {
            const column = has(columns, key) ? columns[key] : last;
            rows[column] = (rows[column] || 0) + 1;
            laid.nodes[key].x = column * LAYOUT_COLUMN_WIDTH;
            laid.nodes[key].y = (rows[column] - 1) * LAYOUT_ROW_HEIGHT;
        });
        return laid;
    }

    const api = Object.freeze({
        TREE_VERSION: TREE_VERSION,
        MAX_NODES: MAX_NODES,
        NODE_KEY_RE: NODE_KEY_RE,
        DECIDING_QUESTION_TYPES: DECIDING_QUESTION_TYPES,
        SINGLE_NEXT_QUESTION_TYPES: SINGLE_NEXT_QUESTION_TYPES,
        ALLOWED_SLIDE_TYPES: ALLOWED_SLIDE_TYPES,
        EXCLUDED_SLIDE_TYPES: EXCLUDED_SLIDE_TYPES,
        validateDecisionTree: validateDecisionTree,
        layoutTree: layoutTree
    });

    root.XiroDecisionTree = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
