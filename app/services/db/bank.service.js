/**
 * @fileoverview Question Banks database operations
 * @module services/db/bank.service
 */

const { pool } = require('../../config/database');
const { hideLaunchPasswordHash } = require('./launch-protection-fields');
const { applyLaunchProtection } = require('./launch-protection.service');
const pinCache = require('../pin-cache.service');
const { assertEditorCanModifyResource, normalizeCreatorRole } = require('./resource-ownership.service');
const { DEFAULTS: RANDOM_POINTS_DEFAULTS } = require('./random-points-config.service');
const runtimeConfig = require('../../config/runtime-config');
const { findRemovedQuestionsInUse, REMOVED_IN_USE } = require('./bank-question-usage');
const { findBankDeleteDependencies, bankInUseError, rollbackKeepingError } = require('./bank-delete');

/** time_limit de la pregunta o, si no trae, el de Config → Partidas (QUESTION_TIME_LIMIT). */
function resolveTimeLimit(question) {
    return question.time_limit || runtimeConfig.get('QUESTION_TIME_LIMIT');
}

/**
 * Obtiene todos los bancos de preguntas
 * @returns {Promise<Array>}
 */
async function getAllBanks() {
    const result = await pool.query(
        `SELECT qb.id, qb.name, qb.pin, qb.created_at, qb.created_by_role, qb.created_by_user_id,
                qb.image_url, au.username AS created_by_username
         FROM question_banks qb
         LEFT JOIN admin_users au ON au.id = qb.created_by_user_id
         ORDER BY qb.created_at DESC`
    );
    return result.rows;
}

/**
 * Obtiene todos los bancos con el conteo de preguntas
 * @returns {Promise<Array>} Array de bancos con question_count
 */
async function getAllBanksWithQuestionCounts() {
    const result = await pool.query(`
        SELECT 
            qb.id, 
            qb.name, 
            qb.pin, 
            qb.created_at,
            qb.created_by_role,
            qb.created_by_user_id,
            qb.image_url,
            au.username AS created_by_username,
            COUNT(q.id)::int as question_count
        FROM question_banks qb
        LEFT JOIN admin_users au ON au.id = qb.created_by_user_id
        LEFT JOIN questions q ON q.bank_id = qb.id
        GROUP BY qb.id, qb.name, qb.pin, qb.created_at, qb.created_by_role, qb.created_by_user_id, qb.image_url, au.username
        ORDER BY qb.created_at DESC
    `);
    return result.rows;
}

/**
 * Obtiene un banco con sus preguntas
 * @param {number} bankId - ID del banco
 * @returns {Promise<{bank: Object, questions: Array}|null>}
 */
async function getBankWithQuestions(bankId) {
    const bank = await pool.query('SELECT * FROM question_banks WHERE id = $1', [bankId]);
    if (bank.rows.length === 0) return null;

    const questions = await pool.query(
        `
        SELECT q.*, (SELECT json_agg(o.* ORDER BY COALESCE(o.order_index, o.id)) FROM options o WHERE o.question_id = q.id) as options
        FROM questions q WHERE q.bank_id = $1 ORDER BY q.bank_position NULLS LAST, q.id
    `,
        [bankId]
    );

    return { bank: hideLaunchPasswordHash(bank.rows[0]), questions: questions.rows || [] };
}

/**
 * Crea un nuevo banco de preguntas
 * @param {string} name - Nombre del banco
 * @returns {Promise<Object>}
 */
async function createBank(name, createdByRole = 'admin', createdByUserId = null) {
    const ownerRole = normalizeCreatorRole(createdByRole);
    const ownerUserId =
        Number.isInteger(Number(createdByUserId)) && Number(createdByUserId) > 0 ? Number(createdByUserId) : null;
    const result = await pool.query(
        'INSERT INTO question_banks (name, created_by_role, created_by_user_id) VALUES ($1, $2, $3) RETURNING *',
        [name, ownerRole, ownerUserId]
    );

    if (result.rows[0].pin) {
        pinCache.invalidate(result.rows[0].pin);
        pinCache.invalidate(`presenter:${result.rows[0].pin}`);
    }

    return hideLaunchPasswordHash(result.rows[0]);
}

/**
 * Elimina un banco de preguntas si no está en uso.
 * @param {number|string} bankId - ID del banco
 * @param {number|null} actorUserId - ID del editor, si corresponde
 * @returns {Promise<{success: boolean, error?: string, code?: string}>}
 * @throws {Error} Si falla la autorización o la operación de base de datos
 */
async function deleteBank(bankId, actorUserId = null) {
    const client = await pool.connect();
    let pin;
    try {
        await client.query('BEGIN');
        await assertEditorCanModifyResource('bank', bankId, actorUserId, client);
        // Las referencias nuevas por clave foránea deben esperar hasta que termine el borrado.
        const bank = await client.query('SELECT pin FROM question_banks WHERE id = $1 FOR UPDATE', [bankId]);
        pin = bank.rows[0]?.pin;
        await client.query('SELECT id FROM questions WHERE bank_id = $1 FOR UPDATE', [bankId]);

        const dependencies = await findBankDeleteDependencies(client, bankId);
        if (dependencies.length) {
            await client.query('ROLLBACK');
            return bankInUseError(dependencies);
        }

        await client.query('DELETE FROM question_banks WHERE id = $1', [bankId]);
        await client.query('COMMIT');
    } catch (error) {
        await rollbackKeepingError(client);
        throw error;
    } finally {
        client.release();
    }

    invalidatePinCaches(pin);
    return { success: true };
}

/**
 * Inserta las opciones de una pregunta en un único multi-row INSERT.
 * Reduce N queries (una por opción) a 1 query por pregunta.
 * @param {Object} client - Cliente PostgreSQL de la transacción
 * @param {number} questionId
 * @param {Array} options
 */
async function batchInsertOptions(client, questionId, options) {
    if (!options || options.length === 0) return;
    const placeholders = options
        .map(
            (_, i) =>
                `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${i * 7 + 5}, $${i * 7 + 6}, $${i * 7 + 7})`
        )
        .join(', ');
    const values = options.flatMap(opt => [
        questionId,
        opt.optionText || '',
        opt.isCorrect,
        opt.justification || null,
        opt.order_index ?? opt.orderIndex ?? null,
        opt.match_value ?? opt.matchValue ?? null,
        opt.option_image_url ?? opt.optionImageUrl ?? null
    ]);
    await client.query(
        `INSERT INTO options (question_id, option_text, is_correct, justification, order_index, match_value, option_image_url) VALUES ${placeholders}`,
        values
    );
}

function normalizeOwnerUserId(createdByUserId) {
    const parsed = Number(createdByUserId);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizePin(pin) {
    return pin ? pin.toUpperCase().trim() : null;
}

function generateFallbackPin() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

function invalidatePinCaches(pin) {
    if (!pin) {
        return;
    }
    pinCache.invalidate(pin);
    pinCache.invalidate(`presenter:${pin}`);
}

/** Área (JSON), tolerancia y crédito de «Toca la imagen»; NULL en el resto de tipos. */
/** Palabras por jugador de la nube (1 a 5); la columna es NOT NULL, así que los demás tipos guardan 1. */
function wordCloudMaxWords(question) {
    if (question.type !== 'word_cloud') return 1;
    return Math.min(5, Math.max(1, Math.trunc(Number(question.maxWords)) || 1));
}

function hotspotValues(question) {
    const isHotspot = question.type === 'hotspot';
    return [
        isHotspot && question.hotspotArea ? JSON.stringify(question.hotspotArea) : null,
        isHotspot ? (question.hotspotTolerance ?? null) : null,
        question.imageCredit || null,
        wordCloudMaxWords(question)
    ];
}

/** Receta (JSON) y tolerancia de «Triángulo»; NULL en el resto de tipos. */
function triangleValues(question) {
    const isTriangle = question.type === 'triangle';
    return [
        isTriangle && question.triangleRecipe ? JSON.stringify(question.triangleRecipe) : null,
        isTriangle ? (question.triangleTolerance ?? null) : null
    ];
}

// Valores por defecto de las columnas mc_* (migración 20260307000002)
const MC_DEFAULTS = Object.freeze({ points: 10, penalty: 10, bonus: 20 });

/** Entero de la columna mc_*, o su valor por defecto si falta o no es un número. */
function mcValue(raw, fallback) {
    const value = Number(raw);
    return raw === null || raw === undefined || raw === '' || !Number.isFinite(value) ? fallback : Math.trunc(value);
}

/** Puntos por acierto, penalización y bonus de la selección múltiple; los demás tipos, los de siempre. */
function mcScoringValues(question) {
    if (question.type !== 'multiple_choice') return [MC_DEFAULTS.points, MC_DEFAULTS.penalty, MC_DEFAULTS.bonus];
    return [
        mcValue(question.mc_points_per_correct, MC_DEFAULTS.points),
        mcValue(question.mc_penalty_per_incorrect, MC_DEFAULTS.penalty),
        mcValue(question.mc_perfect_bonus, MC_DEFAULTS.bonus)
    ];
}

function buildQuestionValues(bankId, question, position) {
    return [
        bankId,
        question.questionText,
        question.type || 'quiz',
        question.tipo_contenido || 'texto',
        question.url_recurso || null,
        resolveTimeLimit(question),
        question.correctAnswer ?? null,
        question.maxPoints ?? null,
        question.hint ?? null,
        question.toleranceMode ?? null,
        question.toleranceValue ?? null,
        question.toleranceCap ?? null,
        question.correctWord ?? null,
        question.question_image_url ?? null,
        ...hotspotValues(question),
        ...mcScoringValues(question),
        ...triangleValues(question),
        position
    ];
}

async function ensureEditPin(client, bankId, currentPin) {
    if (currentPin) {
        return currentPin;
    }

    const existingBank = await client.query('SELECT pin FROM question_banks WHERE id = $1', [bankId]);
    return existingBank.rows[0]?.pin || generateFallbackPin();
}

async function loadDependentEntities(client, bankId) {
    const dependentGamesRes = await client.query(
        `SELECT DISTINCT g.id, g.pin
         FROM games g
         INNER JOIN game_banks gb ON gb.game_id = g.id
         WHERE gb.bank_id = $1`,
        [bankId]
    );
    const dependentCustomGamesRes = await client.query(
        `SELECT DISTINCT cg.id, cg.pin
         FROM custom_games cg
         INNER JOIN custom_game_questions cgq ON cgq.custom_game_id = cg.id
         INNER JOIN questions q ON q.id = cgq.question_id
         WHERE q.bank_id = $1`,
        [bankId]
    );
    const dependentTrivialsRes = await client.query(
        `SELECT DISTINCT tg.id, tg.pin
         FROM trivial_games tg
         INNER JOIN trivial_categories tc ON tc.trivial_id = tg.id
         WHERE tc.source_id = $1 AND (tc.source_type = 'bank' OR tc.source_type IS NULL)`,
        [bankId]
    );

    return {
        dependentGames: Array.isArray(dependentGamesRes?.rows) ? dependentGamesRes.rows : [],
        dependentCustomGames: Array.isArray(dependentCustomGamesRes?.rows) ? dependentCustomGamesRes.rows : [],
        dependentTrivials: Array.isArray(dependentTrivialsRes?.rows) ? dependentTrivialsRes.rows : []
    };
}

async function updateBankMetadata(client, payload) {
    const {
        name,
        upperPin,
        language,
        visibleToPresenter,
        useStreaks,
        streakThreshold,
        streakBonusPercentage,
        useDoubleStreaks,
        doubleStreakThreshold,
        doubleStreakBonusPercentage,
        imageUrl,
        useRandomPoints,
        randomPointsMin,
        randomPointsMax,
        shuffleQuestions,
        bankId
    } = payload;

    await client.query(
        `UPDATE question_banks
         SET name = $1, pin = $2, language = $3, visible_to_presenter = $4,
             use_streaks = $5, streak_threshold = $6, streak_bonus_percentage = $7,
             use_double_streaks = $8, double_streak_threshold = $9, double_streak_bonus_percentage = $10,
             image_url = $11,
             use_random_points = $12, random_points_min = $13, random_points_max = $14,
             shuffle_questions = $15
         WHERE id = $16`,
        [
            name,
            upperPin,
            language,
            visibleToPresenter,
            useStreaks,
            streakThreshold,
            streakBonusPercentage,
            useDoubleStreaks,
            doubleStreakThreshold,
            doubleStreakBonusPercentage,
            imageUrl,
            useRandomPoints,
            randomPointsMin,
            randomPointsMax,
            shuffleQuestions,
            bankId
        ]
    );
}

async function updateExistingQuestion(client, question, position) {
    await client.query(
        `UPDATE questions
         SET question_text = $1, question_type = $2, tipo_contenido = $3, url_recurso = $4,
             time_limit = $5, correct_answer = $7, max_points = $8, hint_text = $9,
             tolerance_mode = $10, tolerance_value = $11, tolerance_cap = $12,
             correct_word = $13, question_image_url = $14,
             hotspot_area = $15, hotspot_tolerance = $16, image_credit = $17, max_words = $18,
             mc_points_per_correct = $19, mc_penalty_per_incorrect = $20, mc_perfect_bonus = $21,
             triangle_recipe = $22, triangle_tolerance = $23, bank_position = $24
         WHERE id = $6`,
        [
            question.questionText,
            question.type || 'quiz',
            question.tipo_contenido || 'texto',
            question.url_recurso || null,
            resolveTimeLimit(question),
            question.id,
            question.correctAnswer ?? null,
            question.maxPoints ?? null,
            question.hint ?? null,
            question.toleranceMode ?? null,
            question.toleranceValue ?? null,
            question.toleranceCap ?? null,
            question.correctWord ?? null,
            question.question_image_url ?? null,
            ...hotspotValues(question),
            ...mcScoringValues(question),
            ...triangleValues(question),
            position
        ]
    );
}

async function insertQuestion(client, bankId, question, position) {
    const resQ = await client.query(
        `INSERT INTO questions
         (bank_id, question_text, question_type, tipo_contenido, url_recurso, time_limit,
          correct_answer, max_points, hint_text, tolerance_mode, tolerance_value, tolerance_cap,
          correct_word, question_image_url, hotspot_area, hotspot_tolerance, image_credit, max_words,
          mc_points_per_correct, mc_penalty_per_incorrect, mc_perfect_bonus, triangle_recipe, triangle_tolerance,
          bank_position)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)
         RETURNING id`,
        buildQuestionValues(bankId, question, position)
    );
    return resQ.rows[0].id;
}

async function syncExistingBankQuestions(client, bankId, questions, keepIds = []) {
    const existingQuestionsRes = await client.query('SELECT id FROM questions WHERE bank_id = $1', [bankId]);
    const existingQuestionIds = existingQuestionsRes.rows.map(r => r.id);
    const existingQuestionIdSet = new Set(existingQuestionIds);
    const optionsByQuestionId = new Map();
    const updatedQuestionIds = [];

    for (const [position, question] of questions.entries()) {
        if (question.id && existingQuestionIdSet.has(question.id)) {
            await updateExistingQuestion(client, question, position);
            updatedQuestionIds.push(question.id);
            optionsByQuestionId.set(question.id, question.options);
        } else {
            optionsByQuestionId.set(await insertQuestion(client, bankId, question, position), question.options);
        }
    }

    await deleteByIds(client, 'DELETE FROM options WHERE question_id = ANY($1::int[])', updatedQuestionIds);
    for (const [questionId, options] of optionsByQuestionId) {
        await batchInsertOptions(client, questionId, options);
    }

    await releaseKeptQuestionPositions(client, keepIds);
    const keepIdSet = new Set(keepIds);
    const removedQuestionIds = existingQuestionIds.filter(id => !optionsByQuestionId.has(id) && !keepIdSet.has(id));
    await deleteByIds(client, 'DELETE FROM questions WHERE id = ANY($1::int[])', removedQuestionIds);
}

/** Las que se conservan sin estar en la lista del editor van al final: su posición ya es de otra pregunta. */
async function releaseKeptQuestionPositions(client, keepIds) {
    if (!keepIds.length) return;
    await client.query('UPDATE questions SET bank_position = NULL WHERE id = ANY($1::int[])', [keepIds]);
}

/** Un solo viaje a la base de datos para toda la lista; ninguno si está vacía. */
async function deleteByIds(client, sql, ids) {
    if (ids.length) await client.query(sql, [ids]);
}

/** Inserta las preguntas en orden y devuelve sus ids nuevos, en el mismo orden. */
async function insertQuestionsForNewBank(client, bankId, questions) {
    const questionIds = [];
    for (const [position, question] of questions.entries()) {
        const questionId = await insertQuestion(client, bankId, question, position);
        await batchInsertOptions(client, questionId, question.options);
        questionIds.push(questionId);
    }
    return questionIds;
}

async function createBankRecord(client, payload) {
    const {
        name,
        upperPin,
        language,
        visibleToPresenter,
        ownerRole,
        ownerUserId,
        useStreaks,
        streakThreshold,
        streakBonusPercentage,
        useDoubleStreaks,
        doubleStreakThreshold,
        doubleStreakBonusPercentage,
        imageUrl,
        useRandomPoints,
        randomPointsMin,
        randomPointsMax,
        shuffleQuestions
    } = payload;

    const resBank = await client.query(
        `INSERT INTO question_banks
         (name, pin, language, visible_to_presenter,
          created_by_role, created_by_user_id,
          use_streaks, streak_threshold, streak_bonus_percentage,
          use_double_streaks, double_streak_threshold, double_streak_bonus_percentage,
          image_url, use_random_points, random_points_min, random_points_max, shuffle_questions)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING id`,
        [
            name,
            upperPin,
            language,
            visibleToPresenter,
            ownerRole,
            ownerUserId,
            useStreaks,
            streakThreshold,
            streakBonusPercentage,
            useDoubleStreaks,
            doubleStreakThreshold,
            doubleStreakBonusPercentage,
            imageUrl,
            useRandomPoints,
            randomPointsMin,
            randomPointsMax,
            shuffleQuestions
        ]
    );

    return resBank.rows[0].id;
}

function invalidateEntityCaches(questionBankCache, entity, entityType) {
    questionBankCache.invalidate(entity.id, entityType);
    if (entity.pin) {
        questionBankCache.invalidate(entity.pin, entityType);
    }

    if (typeof questionBankCache.invalidateGame === 'function') {
        questionBankCache.invalidateGame(entity.id, entityType);
        if (entity.pin) {
            questionBankCache.invalidateGame(entity.pin, entityType);
        }
    }
}

function invalidateTrivialDependencies(questionBankCache, dependentTrivials) {
    for (const trivial of dependentTrivials) {
        invalidateEntityCaches(questionBankCache, trivial, 'trivial');
    }
}

function invalidateDependentResourceCaches(questionBankCache, dependencies) {
    const { dependentGames, dependentCustomGames, dependentTrivials } = dependencies;

    for (const game of dependentGames) {
        invalidateEntityCaches(questionBankCache, game, 'game');
    }

    for (const customGame of dependentCustomGames) {
        invalidateEntityCaches(questionBankCache, customGame, 'custom_game');
        if (customGame.pin) {
            invalidateTrivialDependencies(questionBankCache, dependentTrivials);
        }
    }
}

/** Ajustes del payload (snake_case) → campos de updateBankMetadata y createBankRecord. */
function bankSettings({
    name,
    language,
    visible_to_presenter = true,
    use_streaks = false,
    streak_threshold = 3,
    streak_bonus_percentage = 0.5,
    use_double_streaks = false,
    double_streak_threshold = 5,
    double_streak_bonus_percentage = 1.0,
    image_url = null,
    use_random_points = false,
    random_points_min = RANDOM_POINTS_DEFAULTS.random_points_min,
    random_points_max = RANDOM_POINTS_DEFAULTS.random_points_max,
    shuffle_questions = true
}) {
    return {
        name,
        language,
        visibleToPresenter: visible_to_presenter,
        useStreaks: use_streaks,
        streakThreshold: streak_threshold,
        streakBonusPercentage: streak_bonus_percentage,
        useDoubleStreaks: use_double_streaks,
        doubleStreakThreshold: double_streak_threshold,
        doubleStreakBonusPercentage: double_streak_bonus_percentage,
        imageUrl: image_url,
        useRandomPoints: use_random_points,
        randomPointsMin: random_points_min,
        randomPointsMax: random_points_max,
        shuffleQuestions: shuffle_questions
    };
}

// Devuelve { inUse } si hay preguntas borradas que usan juegos personalizados y el editor aún no ha decidido
async function applyBankEdit(client, { bankId, pin, questions, settings, removedInUse, actorUserId }) {
    await assertEditorCanModifyResource('bank', bankId, actorUserId, client);

    const upperPin = await ensureEditPin(client, bankId, normalizePin(pin));
    const dependentResources = await loadDependentEntities(client, bankId);

    // Borrar una pregunta la quita de los juegos personalizados: el editor decide antes
    const inUse = await findRemovedQuestionsInUse(client, bankId, questions);
    if (inUse.length > 0 && !removedInUse) return { inUse };
    const keepIds = removedInUse === REMOVED_IN_USE.KEEP ? inUse.map(q => q.id) : [];

    await updateBankMetadata(client, { ...settings, upperPin, bankId });
    await syncExistingBankQuestions(client, bankId, questions, keepIds);
    invalidatePinCaches(upperPin);

    return { dependentResources, keepIds };
}

/**
 * Crea un banco con sus preguntas dentro de una transacción ya abierta (no la abre ni la cierra).
 * La usa también la importación de .xirogame, que necesita los ids de las preguntas.
 * @param {Object} client - Cliente pg de la transacción
 * @param {Object} data
 * @param {string|null} data.pin - PIN del banco (uno al azar si falta)
 * @param {Array<Object>} data.questions - Preguntas ya validadas (questionSchema)
 * @param {Object} data.settings - Ajustes de bankSettings()
 * @param {{ownerRole: string, ownerUserId: number|null}} data.owner - Propietario
 * @returns {Promise<{bankId: number, questionIds: number[]}>}
 * @throws {Error} Si falla alguna consulta
 */
async function createBankWithQuestions(client, { pin, questions, settings, owner }) {
    const upperPin = normalizePin(pin) || generateFallbackPin();
    const bankId = await createBankRecord(client, { ...settings, upperPin, ...owner });

    invalidatePinCaches(upperPin);
    const questionIds = await insertQuestionsForNewBank(client, bankId, questions || []);
    return { bankId, questionIds };
}

async function createNewBank(client, payload) {
    const { bankId } = await createBankWithQuestions(client, payload);
    return bankId;
}

/**
 * Guarda un banco completo con sus preguntas
 * @param {Object} data - {id, name, pin, questions}
 * @returns {Promise<{success: boolean, id: number}>}
 */
async function saveBankComplete(data, actorUserId = null) {
    const { id, pin, questions, created_by_role = 'admin', created_by_user_id = null, removed_in_use = null } = data;
    const settings = bankSettings(data);
    const { questionBankCache } = require('../cache.service');

    const client = await pool.connect();
    const isEditingExistingBank = Boolean(id);
    let dependentResources = { dependentGames: [], dependentCustomGames: [], dependentTrivials: [] };
    let keepIds = [];

    try {
        await client.query('BEGIN');
        let bankId = id;

        if (isEditingExistingBank) {
            const edit = await applyBankEdit(client, {
                bankId,
                pin,
                questions,
                settings,
                removedInUse: removed_in_use,
                actorUserId
            });
            if (edit.inUse) {
                await client.query('ROLLBACK');
                return { success: false, code: 'BANK_QUESTIONS_IN_USE', inUse: edit.inUse };
            }
            ({ dependentResources, keepIds } = edit);
        } else {
            const owner = {
                ownerRole: normalizeCreatorRole(created_by_role),
                ownerUserId: normalizeOwnerUserId(created_by_user_id)
            };
            bankId = await createNewBank(client, { pin, questions, settings, owner });
            // Banco importado de un JSON cifrado: misma contraseña de lanzamiento y fecha que el original
            if (data.launch_protection) await applyLaunchProtection('bank', bankId, data.launch_protection, client);
        }

        await client.query('COMMIT');

        questionBankCache.invalidate(bankId, 'bank');

        if (isEditingExistingBank) {
            invalidateDependentResourceCaches(questionBankCache, dependentResources);
        }

        return { success: true, id: bankId, keptQuestions: keepIds.length };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

const BANK_QUESTIONS_SQL = `
            SELECT 
                q.id, 
                q.question_text, 
                q.question_type, 
                q.tipo_contenido, 
                q.url_recurso,
                q.question_image_url,
                q.time_limit,
                q.correct_answer,
                q.max_points,
                q.hint_text,
                q.tolerance_mode,
                q.tolerance_value,
                q.tolerance_cap,
                q.correct_word,
                q.hotspot_area,
                q.hotspot_tolerance,
                q.image_credit,
                q.max_words, q.triangle_recipe, q.triangle_tolerance,
                json_agg(
                    json_build_object(
                        'optionText', o.option_text,
                        'isCorrect', o.is_correct,
                        'justification', o.justification,
                        'order_index', o.order_index,
                        'match_value', o.match_value,
                        'option_image_url', o.option_image_url
                    ) ORDER BY CASE WHEN q.question_type IN ('order', 'matching') THEN o.order_index ELSE o.id END
                ) as options
            FROM questions q 
            LEFT JOIN options o ON o.question_id = q.id
            WHERE q.bank_id = $1 
            GROUP BY q.id, q.question_text, q.question_type, 
                     q.tipo_contenido, q.url_recurso, q.question_image_url, q.time_limit,
                     q.correct_answer, q.max_points, q.hint_text,
                     q.tolerance_mode, q.tolerance_value, q.tolerance_cap, q.correct_word
            ORDER BY q.bank_position NULLS LAST, q.id -- se cachea en este orden; prepareQuestions baraja si el banco lo pide
        `;

/**
 * Obtiene todas las preguntas de un banco (para juego directo)
 * @param {number} bankId - ID del banco
 * @returns {Promise<Array>}
 */
async function getBankQuestions(bankId) {
    const { questionBankCache } = require('../cache.service');
    const logger = require('../../config/logger');
    const metrics = require('../../state/metrics');

    const cached = questionBankCache.get(bankId, 'bank');
    if (cached) {
        logger.info('Bank questions from CACHE', { bankId, questionCount: cached.length });
        return cached;
    }

    const startTime = Date.now();

    try {
        const questionsRes = await pool.query(BANK_QUESTIONS_SQL, [bankId]);

        const duration = Date.now() - startTime;
        metrics.recordDbQuery(duration);

        questionBankCache.set(bankId, questionsRes.rows, 'bank');

        logger.debug('Bank questions loaded from DB', {
            bankId,
            questionCount: questionsRes.rows.length,
            duration: `${duration}ms`
        });

        return questionsRes.rows;
    } catch (err) {
        const metrics = require('../../state/metrics');
        metrics.recordDbError();
        const logger = require('../../config/logger');
        logger.error('Error loading bank questions', { bankId, error: err.message });
        throw err;
    }
}

module.exports = {
    getAllBanks,
    getAllBanksWithQuestionCounts,
    getBankWithQuestions,
    createBank,
    deleteBank,
    saveBankComplete,
    getBankQuestions,
    createBankWithQuestions,
    bankSettings
};
