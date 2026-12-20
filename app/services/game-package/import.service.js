/**
 * @fileoverview Importa un .xirogame, todo o nada (decisión 8 del plan):
 * 1. Lee el archivo y valida todo (formato, juego, preguntas, diapositivas y cada recurso por sus
 *    bytes). Con cualquier error responde 422 con la lista y su ubicación sin escribir nada.
 * 2. Escribe los recursos en /uploads/ con el hash del contenido como nombre.
 * 3. En una sola transacción crea el banco (si hay preguntas; oculto al presentador) y el juego,
 *    ambos del usuario que importa y con PIN nuevo. Si algo falla, ROLLBACK; los ficheros ya
 *    escritos los recoge la limpieza de huérfanos.
 * Formato: docs/CUSTOM_GAME_PACKAGE.md.
 * @module services/game-package/import.service
 */
'use strict';

const GP = require('../../public/js/core/game-package');
const { validateGamePackage } = require('../../application/validators/GamePackageValidator');
const { checkMedia } = require('./import-media');
const { pickName, takenNames, newUniquePin } = require('./import-names');
const { storeHashedBuffer } = require('../image-store');
const { createBankWithQuestions, bankSettings } = require('../db/bank.service');
const { insertCustomGame } = require('../db/custom-game.service');
const { creatorOf } = require('../db/resource-ownership.service');
const { applyLaunchProtection } = require('../db/launch-protection.service');
const pinCache = require('../pin-cache.service');
const { pool } = require('../../config/database');
const logger = require('../../config/logger');

const MAX_REPORTED_ERRORS = 200;
const INVALID_MESSAGE = 'El archivo no es un juego de XiRo! válido';
const MB = 1024 * 1024;

function packageError(code, status, message, params) {
    return Object.assign(new Error(message), { code, status, ...(params ? { params } : {}) });
}

function parseBuffer(buffer, maxBytes) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0)
        throw packageError('GAME_PACKAGE_INVALID', 400, INVALID_MESSAGE);
    if (buffer.length > maxBytes) {
        throw packageError('GAME_PACKAGE_TOO_LARGE', 413, 'El archivo pasa de 100 MB', {
            mb: GP.MAX_PACKAGE_BYTES / MB
        });
    }
    try {
        return JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/, ''));
    } catch (_err) {
        throw packageError('GAME_PACKAGE_INVALID', 400, INVALID_MESSAGE);
    }
}

/** Error del archivo: formato ajeno (400), versión nueva (422) o la lista de errores (422). */
function rejection(errors) {
    const [first] = errors;
    if (first.code === 'not_a_game_package') return packageError('GAME_PACKAGE_INVALID', 400, INVALID_MESSAGE);
    if (first.code === 'too_new') {
        return packageError(
            'GAME_PACKAGE_TOO_NEW',
            422,
            'El archivo se creó con una versión más reciente de XiRo!',
            first.params
        );
    }
    return packageError('GAME_PACKAGE_REJECTED', 422, 'No se ha importado nada: el archivo tiene errores', {
        total: errors.length,
        errors: errors.slice(0, MAX_REPORTED_ERRORS)
    });
}

/** Paso 1: todo validado antes de escribir nada. */
function checkPackage(buffer, maxBytes) {
    const { value, errors } = validateGamePackage(parseBuffer(buffer, maxBytes));
    if (errors.length > 0) throw rejection(errors);
    const { files, errors: mediaErrors } = checkMedia(value);
    if (mediaErrors.length > 0) throw rejection(mediaErrors);
    return { pkg: value, files };
}

/** Paso 2: cada recurso una vez; devuelve su URL por clave. */
async function writeFiles(files, writeMedia) {
    const urlByKey = new Map();
    for (const [key, { buffer, extension }] of files) {
        urlByKey.set(key, await writeMedia(buffer, extension));
    }
    return urlByKey;
}

const defaultWriteMedia = (buffer, extension) => storeHashedBuffer(buffer, { prefix: 'import', extension });



async function createBank(client, pkg, { owner, pin }) {
    const { questions } = pkg.bank;
    if (questions.length === 0) return { bankId: null, bankName: null, questionIds: [] };
    const base = pkg.game.name;
    const bankName = pickName(base, await takenNames(client, 'bank', base));
    const settings = bankSettings({
        name: bankName,
        language: pkg.game.language,
        visible_to_presenter: false,
        image_url: pkg.game.image_url || null
    });
    const { bankId, questionIds } = await createBankWithQuestions(client, {
        pin,
        questions,
        settings,
        owner: creatorOf(owner)
    });
    return { bankId, bankName, questionIds };
}

/** Elementos para custom_game_questions: cada index pasa a ser el id nuevo de la pregunta. */
function gameRows(items, questionIds) {
    return items.map(entry => {
        if (entry.kind === 'question') {
            const question = { slide_type: 'question', question_id: questionIds[entry.index] };
            return entry.node_key ? { ...question, node_key: entry.node_key } : question;
        }
        const { kind: _kind, ...slide } = entry;
        return slide;
    });
}

async function createGame(client, pkg, { owner, pin, questionIds }) {
    const base = pkg.game.name;
    const name = pickName(base, await takenNames(client, 'custom_game', base));
    const { ownerRole, ownerUserId } = creatorOf(owner);
    const row = await insertCustomGame(client, {
        ...pkg.game,
        name,
        pin,
        created_by_role: ownerRole,
        created_by_user_id: ownerUserId,
        // Formato 2: el árbol del juego con decisiones (undefined en los lineales: no se escribe)
        decision_tree: pkg.decisionTree || undefined,
        decision_end_tone: pkg.decisionTree ? pkg.decisionEndTone || 'calm' : undefined,
        questions: gameRows(pkg.items, questionIds)
    });
    return { gameId: row.id, gameName: name };
}

/** Archivo cifrado: el juego y su banco quedan con la contraseña de lanzamiento y la fecha del original. */
async function protectImported(client, { gameId, bankId }, launchProtection) {
    const changes = { password: launchProtection.password, releasedAt: launchProtection.releasedAt || null };
    await applyLaunchProtection('custom_game', gameId, changes, client);
    if (bankId) await applyLaunchProtection('bank', bankId, changes, client);
}

/** Paso 3: banco y juego en una sola transacción. */
async function writeInTransaction(pkg, deps) {
    const pinOptions = { pinExists: deps.pinExists, random: deps.random };
    const pin = await newUniquePin(pinOptions);
    const bankPin = pkg.bank.questions.length > 0 ? await newUniquePin({ ...pinOptions, avoid: [pin] }) : null;
    const client = await deps.connect();
    try {
        await client.query('BEGIN');
        const bank = await createBank(client, pkg, { owner: deps.owner, pin: bankPin });
        const game = await createGame(client, pkg, { owner: deps.owner, pin, questionIds: bank.questionIds });
        if (deps.launchProtection) {
            await protectImported(client, { gameId: game.gameId, bankId: bank.bankId }, deps.launchProtection);
        }
        await client.query('COMMIT');
        return { ...game, pin, bankId: bank.bankId, bankName: bank.bankName, bankPin };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

function invalidatePins(pins) {
    pins.filter(Boolean).forEach(pin => {
        pinCache.invalidate(pin);
        pinCache.invalidate(`presenter:${pin}`);
    });
}

/**
 * @param {Buffer} buffer - Contenido del archivo
 * @param {Object} options
 * @param {{role: string, userId: number}} options.owner - Usuario que importa (será el propietario)
 * @param {function(): Promise<Object>} [options.connect] - Cliente pg (pool.connect)
 * @param {function(Buffer, string): Promise<string>} [options.writeMedia] - Escribe un recurso y da su URL
 * @param {Function} [options.pinExists] - Comprobación global de PIN
 * @param {function(): number} [options.random] - Como Math.random
 * @param {number} [options.maxBytes] - Tamaño máximo del archivo
 * @returns {Promise<{gameId: number, gameName: string, pin: string, bankId: number|null, bankName: string|null,
 *   bankPin: string|null, items: number, questions: number}>}
 * @throws {Error} GAME_PACKAGE_INVALID (400), GAME_PACKAGE_TOO_LARGE (413), GAME_PACKAGE_TOO_NEW y
 *   GAME_PACKAGE_REJECTED (422, params.errors con su ubicación), GAME_PACKAGE_NO_PIN (503), o el de la BD
 */
async function importGamePackage(buffer, options = {}) {
    const { connect = () => pool.connect(), writeMedia = defaultWriteMedia, maxBytes = GP.MAX_PACKAGE_BYTES } = options;
    const { pkg, files } = checkPackage(buffer, maxBytes);
    const urlByKey = await writeFiles(files, writeMedia);
    const ready = GP.mapMedia(pkg, value => urlByKey.get(GP.mediaKeyOf(value)) || value);
    const result = await writeInTransaction(ready, { ...options, connect });
    invalidatePins([result.pin, result.bankPin]);
    logger.info('Juego personalizado importado', {
        gameId: result.gameId,
        items: pkg.items.length,
        questions: pkg.bank.questions.length,
        files: files.size,
        userId: options.owner && options.owner.userId
    });
    return { ...result, items: pkg.items.length, questions: pkg.bank.questions.length };
}

module.exports = { importGamePackage };
