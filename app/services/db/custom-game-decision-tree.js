/**
 * @fileoverview Guardado del árbol de un juego con decisiones: el árbol (custom_games.decision_tree), la
 * clave de nodo de cada elemento (custom_game_questions.node_key) y las comprobaciones previas. Todas
 * las funciones de escritura trabajan dentro de la transacción de quien llama.
 * @module services/db/custom-game-decision-tree
 */
'use strict';

const { pool } = require('../../config/database');
const DT = require('../../public/js/core/decision-tree');

const ALLOWED_QUESTION_TYPES = [...DT.DECIDING_QUESTION_TYPES, ...DT.SINGLE_NEXT_QUESTION_TYPES];

const httpError = (message, status, code) => Object.assign(new Error(message), { status, code });

/**
 * Guarda el árbol. undefined no lo toca, null lo quita (juego lineal) y un objeto lo reemplaza.
 * @param {Object} client - Cliente pg de la transacción
 * @param {number} customGameId - ID del juego
 * @param {Object|null|undefined} tree - Árbol ya validado con decisionTreeSchema
 * @returns {Promise<void>}
 */
async function writeDecisionTree(client, customGameId, tree) {
    if (tree === undefined) return;
    await client.query('UPDATE custom_games SET decision_tree = $1::jsonb WHERE id = $2', [
        tree === null ? null : JSON.stringify(tree),
        customGameId
    ]);
}

/**
 * Guarda el tono del final (calm o celebrate, ya validado). undefined no lo toca: un editor
 * desactualizado no debe cambiarlo.
 * @param {Object} client - Cliente pg de la transacción
 * @param {number} customGameId - ID del juego
 * @param {string|undefined} tone - Tono del final
 */
async function writeDecisionEndTone(client, customGameId, tone) {
    if (tone === undefined) return;
    await client.query('UPDATE custom_games SET decision_end_tone = $1 WHERE id = $2', [tone, customGameId]);
}

/**
 * Guarda la clave de nodo de cada elemento ya insertado, en una sola consulta. La posición de cada
 * fila es su índice en `questions` (las filas se acaban de insertar en ese orden).
 * @param {Object} client - Cliente pg de la transacción
 * @param {number} customGameId - ID del juego
 * @param {Array<{node_key?: string}>} questions - Elementos en el orden en que se insertaron
 * @returns {Promise<void>}
 */
async function writeNodeKeys(client, customGameId, questions) {
    const positions = [];
    const keys = [];
    questions.forEach((item, position) => {
        if (typeof item.node_key !== 'string') return;
        positions.push(position);
        keys.push(item.node_key);
    });
    if (keys.length === 0) return;
    await client.query(
        `UPDATE custom_game_questions AS cgq SET node_key = keyed.node_key
         FROM unnest($2::int[], $3::text[]) AS keyed(position, node_key)
         WHERE cgq.custom_game_id = $1 AND cgq.position = keyed.position`,
        [customGameId, positions, keys]
    );
}

async function loadQuestionTypes(client, questions) {
    const ids = [...new Set(questions.filter(q => q.slide_type === 'question').map(q => Number(q.question_id)))];
    if (ids.length === 0) return new Map();
    const result = await client.query('SELECT id, question_type FROM questions WHERE id = ANY($1::int[])', [ids]);
    return new Map(result.rows.map(row => [Number(row.id), row.question_type]));
}

function notAllowedType(item, questionTypes) {
    if (item.slide_type !== 'question') {
        return DT.ALLOWED_SLIDE_TYPES.includes(item.slide_type) ? null : item.slide_type;
    }
    const type = questionTypes.get(Number(item.question_id));
    // Una pregunta borrada no tiene tipo: la quita keepExistingQuestions al guardar
    return type === undefined || ALLOWED_QUESTION_TYPES.includes(type) ? null : type;
}

/**
 * Con árbol, rechaza las preguntas que puntúan y las diapositivas que no admiten estos juegos (decisiones
 * 2, 3 y 17), estén o no enlazadas en el árbol.
 * @param {Object} client - Cliente pg
 * @param {Object|null|undefined} tree - Árbol que se va a guardar
 * @param {Array<Object>} questions - Elementos del juego
 * @returns {Promise<void>}
 * @throws {Error} 400 DECISION_GAME_TYPE_NOT_ALLOWED con params.items [{position (desde 1), type}]
 */
async function assertDecisionContent(client, tree, questions) {
    if (tree === null || tree === undefined) return;
    const questionTypes = await loadQuestionTypes(client, questions);
    const details = [];
    questions.forEach((item, index) => {
        const type = notAllowedType(item, questionTypes);
        if (type !== null) details.push({ position: index + 1, type });
    });
    if (details.length === 0) return;
    const error = httpError('Los juegos con decisiones solo admiten encuestas y diapositivas', 400, 'DECISION_GAME_TYPE_NOT_ALLOWED');
    error.params = { items: details };
    throw error;
}

/**
 * Un editor abierto desde antes de los juegos con decisiones no envía el árbol: al reinsertar las filas
 * perdería las claves de nodo, así que no se le deja guardar un juego que ya tiene árbol.
 * @param {boolean} hasStoredTree - El juego guardado tiene árbol
 * @param {Object} data - Datos que se van a guardar
 * @throws {Error} 409 DECISION_TREE_EDITOR_OUTDATED
 */
function assertEditorSendsTree(hasStoredTree, data) {
    if (data.decision_tree === undefined && hasStoredTree === true) {
        throw httpError('Recarga el editor: este juego tiene caminos', 409, 'DECISION_TREE_EDITOR_OUTDATED');
    }
}

/**
 * @param {number} customGameId - ID del juego
 * @param {Object} [queryable=pool] - Pool o cliente pg
 * @returns {Promise<Object|null>} El árbol, o null si el juego es lineal o no existe
 */
async function getCustomGameDecisionTree(customGameId, queryable = pool) {
    const result = await queryable.query('SELECT decision_tree FROM custom_games WHERE id = $1', [customGameId]);
    return result.rows[0]?.decision_tree ?? null;
}

/**
 * Final de un juego con decisiones: nombre del juego y tono del final (calm o celebrate; sin valor, calm).
 * @param {number} customGameId - ID del juego
 * @param {Object} [queryable=pool] - Pool o cliente pg
 * @returns {Promise<{title: string, tone: string}|null>} null si el juego no existe
 */
async function getCustomGameDecisionEnding(customGameId, queryable = pool) {
    const result = await queryable.query('SELECT name, decision_end_tone FROM custom_games WHERE id = $1', [customGameId]);
    const row = result.rows[0];
    if (!row) return null;
    return { title: row.name || '', tone: row.decision_end_tone === 'celebrate' ? 'celebrate' : 'calm' };
}

module.exports = {
    writeDecisionTree,
    writeDecisionEndTone,
    writeNodeKeys,
    assertDecisionContent,
    assertEditorSendsTree,
    getCustomGameDecisionTree,
    getCustomGameDecisionEnding
};
