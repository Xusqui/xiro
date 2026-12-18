/**
 * @fileoverview .xirogame formato 2: el árbol de un juego con decisiones y la clave de nodo de cada
 * elemento. Se valida con las mismas reglas que impiden lanzar el juego (core/decision-tree.js) y cada
 * error se sitúa en su paso: clave de nodo, opción (desde 1) y número de elemento del archivo.
 */
'use strict';

const GP = require('../../public/js/core/game-package');
const { validateDecisionTree } = require('../../public/js/core/decision-tree');
const { decisionTreeSchema } = require('../../validation/decision-tree-schema');

const fail = (code, where, params) => ({ code, params: params || {}, where: where || {} });

/** Elemento como lo lee validateDecisionTree: su clave, su tipo y, si es pregunta, sus opciones. */
function playItem(entry, rawQuestions) {
    // Sin clave también entra: así el validador lo señala en lugar de perderlo
    if (entry.kind !== 'question') return { node_key: entry.node_key, slide_type: entry.slide_type };
    const question = rawQuestions[entry.index] || {};
    return { node_key: entry.node_key, slide_type: 'question', question_type: question.type, options: question.options };
}

/** Número de elemento (desde 1) del paso, para que quien corrige el archivo lo encuentre. */
function itemNumberOf(items, nodeKey) {
    const index = items.findIndex(entry => entry && entry.node_key === nodeKey);
    return index === -1 ? null : index + 1;
}

function located(items, issue) {
    const item = issue.where.node ? itemNumberOf(items, issue.where.node) : null;
    const where = item === null ? issue.where : { ...issue.where, item };
    return fail('bad_decision_tree', where, { reason: issue.code, ...issue.params });
}

/**
 * Valida el árbol del paquete, si lo hay, y añade sus errores a la lista.
 * @param {Object} envelope - Sobre ya validado (formatVersion, decisionTree, items, bank)
 * @param {Array<Object>} errors - Errores del paquete, se modifica
 * @returns {Object|null} El árbol (null en un juego lineal)
 */
function checkDecisionTree(envelope, errors) {
    const tree = envelope.decisionTree;
    if (tree === undefined || tree === null) return null;
    if (envelope.formatVersion < GP.DECISION_FORMAT_VERSION) {
        errors.push(fail('decision_tree_needs_v2', {}, { version: envelope.formatVersion }));
        return null;
    }
    const { error } = decisionTreeSchema.validate(tree);
    if (error) {
        errors.push(fail('bad_decision_tree', {}, { reason: 'bad_tree', message: error.details[0].message }));
        return null;
    }
    const rawQuestions = (envelope.bank && envelope.bank.questions) || [];
    const playItems = envelope.items.map(entry => playItem(entry, rawQuestions));
    validateDecisionTree(tree, playItems).forEach(issue => errors.push(located(envelope.items, issue)));
    return tree;
}

/**
 * Clave de nodo de un elemento validado (solo en paquetes con árbol).
 * @param {Object} entry - Elemento del archivo
 * @param {boolean} hasTree - Si el paquete trae árbol
 * @returns {{node_key: string}|{}} Para mezclar con el elemento validado
 */
function nodeKeyOf(entry, hasTree) {
    return hasTree && entry && typeof entry.node_key === 'string' ? { node_key: entry.node_key } : {};
}

module.exports = { checkDecisionTree, nodeKeyOf };
