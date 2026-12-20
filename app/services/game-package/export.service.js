/**
 * @fileoverview Exporta un juego personalizado como .xirogame: ajustes, las preguntas que usa (una
 * vez cada una, en un solo banco), todas las diapositivas en su orden y sus imágenes y audios de
 * /uploads/. Un editor solo exporta sus juegos; el admin, todos. Formato: docs/CUSTOM_GAME_PACKAGE.md.
 * @module services/game-package/export.service
 */
'use strict';

const GP = require('../../public/js/core/game-package');
const { questionFromRow } = require('./question-from-row');
const { bundleMedia, readUploadFile, packageTooLarge } = require('./package-media');
const { loadGameForExport } = require('./export-query');
const { SLIDE_INSERTS } = require('../db/custom-game-slides');
const { assertEditorCanModifyResource } = require('../db/resource-ownership.service');
const { version: APP_VERSION } = require('../../package.json');

const GAME_FIELDS = [
    'name',
    'language',
    'image_url',
    'visible_to_presenter',
    'use_streaks',
    'streak_threshold',
    'streak_bonus_percentage',
    'use_double_streaks',
    'double_streak_threshold',
    'double_streak_bonus_percentage',
    'use_random_points',
    'random_points_min',
    'random_points_max',
    'slide_theme'
];
// DECIMAL: pg los devuelve como texto
const DECIMAL_GAME_FIELDS = ['streak_bonus_percentage', 'double_streak_bonus_percentage'];

function gameNotFound() {
    return Object.assign(new Error('Juego no encontrado'), { status: 404, code: 'GAME_NOT_FOUND' });
}

/** Ajustes del juego, sin PIN, id ni propietario (decisiones 3 y 9). */
function gameSettings(row) {
    const game = {};
    GAME_FIELDS.forEach(field => {
        if (row[field] === undefined) return;
        const decimal = DECIMAL_GAME_FIELDS.includes(field) && row[field] !== null;
        game[field] = decimal ? Number(row[field]) : row[field];
    });
    return game;
}

/** Solo los campos que guarda su tipo de diapositiva, más el pie. */
function slideItem(row) {
    const item = { kind: 'slide', slide_type: row.slide_type };
    SLIDE_INSERTS[row.slide_type].fields.forEach(field => {
        item[field] = row[field];
    });
    if (row.slide_footer) item.slide_footer = row.slide_footer;
    return item;
}

const isSlide = row => Object.hasOwn(SLIDE_INSERTS, row.slide_type);

/** Juego con decisiones: cada elemento lleva la clave de su paso en el árbol. */
function withNodeKey(item, row, hasTree) {
    return hasTree && typeof row.node_key === 'string' ? { ...item, node_key: row.node_key } : item;
}

/** Elementos en orden; cada pregunta distinta va una vez al banco y los elementos apuntan a ella. */
function buildContent(rows, hasTree) {
    const questions = [];
    const indexById = new Map();
    const items = rows
        .filter(row => isSlide(row) || (row.question_id !== null && row.question_id !== undefined))
        .map(row => {
            if (isSlide(row)) return withNodeKey(slideItem(row), row, hasTree);
            if (!indexById.has(row.question_id)) {
                indexById.set(row.question_id, questions.length);
                questions.push(questionFromRow(row));
            }
            return withNodeKey({ kind: 'question', index: indexById.get(row.question_id) }, row, hasTree);
        });
    return { questions, items };
}

function draftPackage(data, { appVersion, now }) {
    const tree = data.game.decision_tree || null;
    const { questions, items } = buildContent(data.rows, tree !== null);
    return {
        format: GP.FORMAT,
        // Solo los juegos con decisiones usan el formato 2; los lineales los leen también instalaciones anteriores
        formatVersion: tree ? GP.DECISION_FORMAT_VERSION : GP.LINEAR_FORMAT_VERSION,
        generator: `XiRo! ${appVersion}`,
        exportedAt: now().toISOString(),
        game: gameSettings(data.game),
        ...(questions.length > 0 ? { bank: { questions } } : {}),
        items,
        // El tono va fuera de `game`: una instalación que lee el formato 2 sin este ajuste lo ignora
        ...(tree ? { decisionTree: tree, decisionEndTone: data.game.decision_end_tone || 'calm' } : {})
    };
}

/**
 * @param {number} customGameId - ID del juego
 * @param {Object} [options]
 * @param {number|null} [options.actorUserId] - Editor que exporta (null si es el admin)
 * @param {Function} [options.load] - Lector del juego (loadGameForExport)
 * @param {Function} [options.readUpload] - Lector de /uploads/ (readUploadFile)
 * @param {Function} [options.assertOwner] - Comprobación de propiedad (assertEditorCanModifyResource)
 * @param {string} [options.appVersion] - Versión de XiRo! que exporta
 * @param {function(): Date} [options.now] - Reloj
 * @param {number} [options.maxBytes] - Tamaño máximo del archivo
 * @returns {Promise<{fileName: string, body: string, warnings: Array<Object>}>}
 * @throws {Error} OWNER_FORBIDDEN (403), NOT_FOUND o GAME_NOT_FOUND (404), GAME_PACKAGE_TOO_LARGE (413)
 */
async function exportGamePackage(customGameId, options = {}) {
    const {
        actorUserId = null,
        load = loadGameForExport,
        readUpload = readUploadFile,
        assertOwner = assertEditorCanModifyResource,
        appVersion = APP_VERSION,
        now = () => new Date(),
        maxBytes = GP.MAX_PACKAGE_BYTES
    } = options;
    await assertOwner('custom_game', customGameId, actorUserId);
    const data = await load(customGameId);
    if (!data) throw gameNotFound();
    const { pkg, warnings } = await bundleMedia(draftPackage(data, { appVersion, now }), { readUpload, maxBytes });
    if (warnings.length > 0) pkg.warnings = warnings;
    const body = JSON.stringify(pkg);
    if (Buffer.byteLength(body) > maxBytes) throw packageTooLarge();
    return { fileName: GP.fileNameFor(data.game.name), body, warnings };
}

module.exports = { exportGamePackage };
