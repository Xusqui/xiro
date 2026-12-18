/**
 * @fileoverview Camino de un juego con decisiones: qué pregunta es cada paso y cuál viene después.
 *
 * `game.questions` contiene solo los pasos ya jugados y crece al avanzar; el catálogo de nodos va
 * aparte, en `game.decisionTree` ({ tree, steps }). Cada paso del camino (`game.decisionPath`,
 * paralelo a `game.questions`) es { nodeKey, round: first|runoff|repeat, options, decision?, chosen? }:
 * el desempate y la repetición son pasos propios, con su posición, así no se mezclan votos.
 *
 * ARQUITECTURA: Domain Service (funciones puras, sin I/O).
 *
 * @module domain/services/DecisionPathEngine
 */

'use strict';

const PENDING = Object.freeze({ kind: 'pending' });

const clone = value => JSON.parse(JSON.stringify(value));
const firstStep = nodeKey => ({ nodeKey, round: 'first', options: null });
const destination = to => (to === null || to === undefined ? { kind: 'end' } : { kind: 'step', step: firstStep(to) });

/** Índices originales de las opciones en juego: las empatadas en el desempate, todas si no. */
function optionIndexes(node, step) {
    return step.round === 'runoff' ? step.options : node.options.map((_option, index) => index);
}

/**
 * Catálogo de pasos del juego: cada elemento preparado, por su clave de nodo.
 * @param {Object} tree - Árbol validado ({ version, start, nodes })
 * @param {Array<Object>} preparedItems - Preguntas y diapositivas preparadas, con node_key
 * @returns {{tree: Object, steps: Object<string, Object>}}
 */
function buildDecisionCatalog(tree, preparedItems) {
    const steps = {};
    for (const item of preparedItems || []) {
        if (item && typeof item.node_key === 'string') steps[item.node_key] = item;
    }
    return { tree, steps };
}

/**
 * Camino inicial: solo el nodo de inicio.
 * @param {{tree: Object}} catalog
 * @returns {Array<Object>}
 */
function startPath(catalog) {
    return [firstStep(catalog.tree.start)];
}

/**
 * Pregunta de un paso. El desempate es una encuesta simple solo con las empatadas, aunque la original
 * sea múltiple; la repetición es la encuesta completa. Siempre una copia: dos pasos del mismo nodo no
 * comparten objetos.
 * @param {{steps: Object}} catalog
 * @param {Object} step - Paso del camino
 * @returns {Object} Pregunta lista para jugar
 */
function stepQuestion(catalog, step) {
    const question = clone(catalog.steps[step.nodeKey]);
    if (step.round === 'runoff') {
        question.question_type = 'survey';
        question.options = step.options.map(index => question.options[index]);
    }
    if (step.round !== 'first') question.decisionRound = step.round;
    return question;
}

/**
 * Preguntas de un camino, en orden.
 * @param {Object} catalog
 * @param {Array<Object>} path
 * @returns {Array<Object>}
 */
function questionsForPath(catalog, path) {
    return path.map(step => stepQuestion(catalog, step));
}

/**
 * Estado inicial de una partida con decisiones.
 * @param {Object} tree - Árbol validado
 * @param {Array<Object>} preparedItems - Elementos preparados, sin barajar
 * @returns {{decisionTree: Object, decisionPath: Array<Object>, questions: Array<Object>}}
 */
function startDecisionGame(tree, preparedItems) {
    const decisionTree = buildDecisionCatalog(tree, preparedItems);
    const decisionPath = startPath(decisionTree);
    return { decisionTree, decisionPath, questions: questionsForPath(decisionTree, decisionPath) };
}

/**
 * Votación de un paso para DecisionPathPolicy.resolveBallot: votos por posición en la pregunta del paso
 * y, en cada entrada, el índice de la opción original y su destino.
 * @param {Object} catalog
 * @param {Object} step
 * @param {Array<number|string>} counts - Votos por posición
 * @returns {Array<{option: number, votes: number, to: ?string}>|null} null si el paso no decide
 */
function ballotFor(catalog, step, counts) {
    const node = catalog.tree.nodes[step.nodeKey];
    if (!node || !Array.isArray(node.options)) return null;
    return optionIndexes(node, step).map((option, position) => ({
        option,
        votes: Number(counts?.[position]) || 0,
        to: node.options[option].to
    }));
}

/**
 * Paso que sigue a uno ya jugado.
 * @param {Object} catalog
 * @param {Object} step - Paso actual
 * @param {Object|null|undefined} decision - Resultado de resolveBallot (con `chosen` si eligió el presentador)
 * @returns {{kind: 'step', step: Object}|{kind: 'end'}|{kind: 'pending'}}
 */
function nextStepAfter(catalog, step, decision) {
    const node = catalog.tree.nodes[step.nodeKey];
    if (!Array.isArray(node.options)) return destination(node.next);
    if (!decision) return PENDING;
    switch (decision.kind) {
        case 'winner':
        case 'advance':
            return destination(decision.to);
        case 'runoff':
            return { kind: 'step', step: { nodeKey: step.nodeKey, round: 'runoff', options: decision.options.slice() } };
        case 'repeat':
            return { kind: 'step', step: { nodeKey: step.nodeKey, round: 'repeat', options: null } };
        case 'manual':
            return Number.isInteger(decision.chosen) ? destination(node.options[decision.chosen].to) : PENDING;
        default:
            return PENDING;
    }
}

/**
 * ¿Termina la partida después de este paso, decida lo que decida la votación?
 * @param {Object} catalog
 * @param {Object} step
 * @returns {boolean}
 */
function isFinalStep(catalog, step) {
    const node = catalog.tree.nodes[step.nodeKey];
    if (!node) return false;
    if (!Array.isArray(node.options)) return node.next === null || node.next === undefined;
    return optionIndexes(node, step).every(index => node.options[index].to === null);
}

module.exports = {
    buildDecisionCatalog,
    startPath,
    stepQuestion,
    questionsForPath,
    startDecisionGame,
    ballotFor,
    nextStepAfter,
    isFinalStep
};
