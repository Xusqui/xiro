'use strict';

/**
 * @fileoverview Respuesta de la IA del mapa de caminos (texto JSON) → historia lista para montar.
 * La IA devuelve `{ title, steps: [...] }`; cada paso es una diapositiva (`title`, `text`, `next`) o una
 * encuesta (`question`, `options: [{ text, next }]`), con un `id` suyo y destinos por `id` (null = fin).
 * Aquí se cambian los `id` por las claves de XiRo (n1, n2… en orden), se comprueba el árbol con las
 * mismas reglas que impiden lanzar (core/decision-tree.js) y se colocan los nodos (layoutTree).
 */

const DT = require('../../public/js/core/decision-tree');
const { stripMarkdown } = require('../response-parser');

const LIMITS = { id: 40, title: 120, text: 400, question: 300, option: 100, gameTitle: 80, minOptions: 2, maxOptions: 4 };

function invalid(message) {
    const error = new Error(message);
    error.code = 'AI_DECISION_INVALID';
    return error;
}

const cut = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function parseObject(text) {
    let parsed;
    try {
        parsed = JSON.parse(stripMarkdown(String(text)));
    } catch {
        throw invalid('The reply is not valid JSON');
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalid('The reply is not a JSON object');
    return parsed;
}

function readIds(steps) {
    const seen = new Set();
    return steps.map((step, i) => {
        const id = cut(step && step.id, LIMITS.id);
        if (!id) throw invalid(`steps[${i}] has no "id"`);
        if (seen.has(id)) throw invalid(`steps[${i}]: id "${id}" is repeated; every id must be unique`);
        seen.add(id);
        return id;
    });
}

function target(value, keyOf, place) {
    if (value === null) return null;
    if (typeof value === 'string' && keyOf.has(value.trim())) return keyOf.get(value.trim());
    throw invalid(`${place}: "next" is ${JSON.stringify(value)}, which is not the id of any step (use null to end the game)`);
}

function readSlide(step, keyOf, place) {
    const title = cut(step.title, LIMITS.title);
    if (!title) throw invalid(`${place}: a slide needs a "title"`);
    return { type: 'slide', title, text: cut(step.text, LIMITS.text), node: { next: target(step.next, keyOf, place) } };
}

function readSurvey(step, keyOf, place) {
    const question = cut(step.question, LIMITS.question);
    if (!question) throw invalid(`${place}: a survey needs a "question"`);
    const options = Array.isArray(step.options) ? step.options : [];
    if (options.length < LIMITS.minOptions || options.length > LIMITS.maxOptions) {
        throw invalid(`${place}: a survey needs ${LIMITS.minOptions} to ${LIMITS.maxOptions} "options"`);
    }
    const texts = options.map((option, j) => cut(option && option.text, LIMITS.option) || `${j + 1}`);
    const links = options.map((option, j) => ({ text: texts[j], to: target(option && option.next, keyOf, `${place} option ${j + 1}`) }));
    return { type: 'survey', question, options: texts.map(text => ({ text })), node: { options: links } };
}

function readStep(step, keyOf, i) {
    const place = `steps[${i}]`;
    if (step && step.type === 'slide') return readSlide(step, keyOf, place);
    if (step && step.type === 'survey') return readSurvey(step, keyOf, place);
    throw invalid(`${place}: "type" must be "slide" or "survey"`);
}

/** Elemento como lo lee validateDecisionTree. */
function playItem(step) {
    if (step.type === 'slide') return { node_key: step.nodeKey, slide_type: 'canvas' };
    return { node_key: step.nodeKey, slide_type: 'question', question_type: 'survey', options: step.options };
}

function checkTree(tree, steps, ids) {
    const errors = DT.validateDecisionTree(tree, steps.map(playItem));
    if (errors.length === 0) return;
    const idOf = key => ids[steps.findIndex(step => step.nodeKey === key)] || key;
    const lines = errors.map(error => `${error.code}${error.where.node ? ` at step "${idOf(error.where.node)}"` : ''}`);
    throw invalid(`The paths cannot be played: ${lines.join('; ')}. Paths may merge but never go back to an earlier step, and every step must be reachable from the first`);
}

/**
 * @param {string} text - Respuesta del modelo
 * @param {{maxSteps: number}} options - Pasos pedidos como mucho
 * @returns {{title: string, steps: Array<Object>, tree: Object}} Pasos con `nodeKey` y árbol colocado
 * @throws {Error} con `code` 'AI_DECISION_INVALID' y un motivo en inglés para el reintento
 */
function parseDecisionReply(text, { maxSteps }) {
    const reply = parseObject(text);
    const rawSteps = Array.isArray(reply.steps) ? reply.steps : [];
    if (rawSteps.length === 0) throw invalid('"steps" must be a non-empty array');
    if (rawSteps.length > maxSteps) throw invalid(`Too many steps: at most ${maxSteps}`);
    const ids = readIds(rawSteps);
    const keyOf = new Map(ids.map((id, i) => [id, `n${i + 1}`]));
    const read = rawSteps.map((step, i) => ({ nodeKey: `n${i + 1}`, ...readStep(step, keyOf, i) }));
    const nodes = {};
    read.forEach(step => {
        nodes[step.nodeKey] = { x: 0, y: 0, ...step.node };
    });
    const tree = { version: DT.TREE_VERSION, start: 'n1', nodes };
    const steps = read.map(({ node: _node, ...step }) => step);
    checkTree(tree, steps, ids);
    return { title: cut(reply.title, LIMITS.gameTitle), steps, tree: DT.layoutTree(tree) };
}

module.exports = { parseDecisionReply, LIMITS };
