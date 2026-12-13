/**
 * @fileoverview Servicio para Fusionar bancos de preguntas
 * @module services/db/bank-merge.service
 *
 * Funcionalidad modular para combinar preguntas de múltiples bancos
 * en un nuevo banco sin modificar los originales.
 */

const { pool } = require('../../config/database');
const pinCache = require('../pin-cache.service');
const { normalizeCreatorRole } = require('./resource-ownership.service');
const { DEFAULTS: RANDOM_POINTS_DEFAULTS } = require('./random-points-config.service');

function normalizeMergeOptions(options = {}) {
    const {
        created_by_role = 'admin',
        created_by_user_id = null,
        visible_to_presenter = true,
        use_streaks = false,
        streak_threshold = 3,
        streak_bonus_percentage = 0.5,
        use_double_streaks = false,
        double_streak_threshold = 5,
        double_streak_bonus_percentage = 1.0,
        use_random_points = false,
        random_points_min = RANDOM_POINTS_DEFAULTS.random_points_min,
        random_points_max = RANDOM_POINTS_DEFAULTS.random_points_max,
        shuffle_questions = true
    } = options;

    return {
        ownerRole: normalizeCreatorRole(created_by_role),
        ownerUserId:
            Number.isInteger(Number(created_by_user_id)) && Number(created_by_user_id) > 0
                ? Number(created_by_user_id)
                : null,
        visible_to_presenter,
        use_streaks,
        streak_threshold,
        streak_bonus_percentage,
        use_double_streaks,
        double_streak_threshold,
        double_streak_bonus_percentage,
        use_random_points,
        random_points_min,
        random_points_max,
        shuffle_questions
    };
}

function validateMergeInput(bankIds, newName) {
    if (!Array.isArray(bankIds) || bankIds.length < 2) {
        throw new Error('Debes seleccionar al menos 2 bancos para mezclar');
    }

    if (!newName || newName.trim().length === 0) {
        throw new Error('El nombre del nuevo banco es obligatorio');
    }
}

function resolvePin(newPin) {
    if (newPin) {
        return newPin.toUpperCase().trim();
    }
    return Math.floor(100000 + Math.random() * 900000).toString();
}

async function getExistingBanks(client, bankIds) {
    const banksCheck = await client.query(
        `SELECT id, name
         FROM question_banks
         WHERE id = ANY($1::int[])`,
        [bankIds]
    );

    if (banksCheck.rows.length !== bankIds.length) {
        throw new Error('Uno o más bancos seleccionados no existen');
    }

    return banksCheck.rows;
}

async function ensurePinAvailable(client, pin) {
    const pinCheck = await client.query('SELECT id FROM question_banks WHERE pin = $1', [pin]);

    if (pinCheck.rows.length > 0) {
        throw new Error(`Ya existe un banco con el PIN ${pin}`);
    }
}

async function createMergedBank(client, newName, pin, mergeOptions) {
    const result = await client.query(
        `INSERT INTO question_banks
         (name, pin, visible_to_presenter, created_by_role, created_by_user_id,
          use_streaks, streak_threshold, streak_bonus_percentage,
          use_double_streaks, double_streak_threshold, double_streak_bonus_percentage,
          use_random_points, random_points_min, random_points_max, shuffle_questions)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING id`,
        [
            newName,
            pin,
            mergeOptions.visible_to_presenter,
            mergeOptions.ownerRole,
            mergeOptions.ownerUserId,
            mergeOptions.use_streaks,
            mergeOptions.streak_threshold,
            mergeOptions.streak_bonus_percentage,
            mergeOptions.use_double_streaks,
            mergeOptions.double_streak_threshold,
            mergeOptions.double_streak_bonus_percentage,
            mergeOptions.use_random_points,
            mergeOptions.random_points_min,
            mergeOptions.random_points_max,
            mergeOptions.shuffle_questions
        ]
    );

    return result.rows[0].id;
}

async function getQuestionsToMerge(client, bankIds) {
    const questionsResult = await client.query(
        `SELECT
            q.id,
            q.question_text,
            q.question_type,
            q.tipo_contenido,
            q.url_recurso,
            q.time_limit,
            q.correct_answer,
            q.max_points,
            q.hint_text,
            q.tolerance_mode,
            q.tolerance_value,
            q.tolerance_cap,
            q.correct_word,
            q.question_image_url,
            q.hotspot_area,
            q.hotspot_tolerance,
            q.image_credit,
            q.max_words, q.triangle_recipe, q.triangle_tolerance,
            q.mc_points_per_correct,
            q.mc_penalty_per_incorrect,
            q.mc_perfect_bonus
         FROM questions q
         WHERE q.bank_id = ANY($1::int[])
         ORDER BY q.bank_id, q.bank_position NULLS LAST, q.id`,
        [bankIds]
    );

    return questionsResult.rows;
}

async function cloneQuestion(client, question, newBankId) {
    const newQuestionResult = await client.query(
        `INSERT INTO questions
         (bank_id, question_text, question_type, tipo_contenido,
          url_recurso, time_limit, correct_answer, max_points,
          hint_text, tolerance_mode, tolerance_value, tolerance_cap, correct_word, question_image_url,
          hotspot_area, hotspot_tolerance, image_credit, max_words,
          mc_points_per_correct, mc_penalty_per_incorrect, mc_perfect_bonus, triangle_recipe, triangle_tolerance)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
         RETURNING id`,
        [
            newBankId,
            question.question_text,
            question.question_type,
            question.tipo_contenido,
            question.url_recurso,
            question.time_limit,
            question.correct_answer,
            question.max_points,
            question.hint_text,
            question.tolerance_mode,
            question.tolerance_value,
            question.tolerance_cap,
            question.correct_word,
            question.question_image_url,
            // pg devuelve el JSONB como objeto: se vuelve a guardar como texto JSON
            question.hotspot_area === null || question.hotspot_area === undefined
                ? null
                : JSON.stringify(question.hotspot_area),
            question.hotspot_tolerance ?? null,
            question.image_credit ?? null,
            question.max_words ?? 1,
            // Sin valor (fila antigua) se deja el de la columna, como antes
            question.mc_points_per_correct ?? 10,
            question.mc_penalty_per_incorrect ?? 10,
            question.mc_perfect_bonus ?? 20,
            question.triangle_recipe ? JSON.stringify(question.triangle_recipe) : null,
            question.triangle_tolerance ?? null
        ]
    );

    return newQuestionResult.rows[0].id;
}

/**
 * Copia las opciones de todas las preguntas en una sola consulta, sin traerlas al servidor.
 * @param {Object} client - Cliente pg de la transacción
 * @param {number[]} sourceQuestionIds - Preguntas originales
 * @param {number[]} targetQuestionIds - Sus copias, en el mismo orden
 */
async function cloneOptions(client, sourceQuestionIds, targetQuestionIds) {
    await client.query(
        `INSERT INTO options
         (question_id, option_text, is_correct, justification, order_index, match_value, option_image_url)
         SELECT copied.target_id, COALESCE(o.option_text, ''), o.is_correct, o.justification, o.order_index,
                o.match_value, NULLIF(o.option_image_url, '')
         FROM unnest($1::int[], $2::int[]) AS copied(source_id, target_id)
         JOIN options o ON o.question_id = copied.source_id
         ORDER BY copied.target_id, COALESCE(o.order_index, o.id)`,
        [sourceQuestionIds, targetQuestionIds]
    );
}

async function copyQuestionsToMergedBank(client, questions, newBankId) {
    const newQuestionIds = [];
    for (const question of questions) {
        newQuestionIds.push(await cloneQuestion(client, question, newBankId));
    }
    if (questions.length) {
        await cloneOptions(
            client,
            questions.map(question => question.id),
            newQuestionIds
        );
    }
    return questions.length;
}

function buildMergeSuccessResponse({ newBankId, pin, totalQuestions, bankIds, bankNames, newName }) {
    return {
        success: true,
        id: newBankId,
        pin,
        totalQuestions,
        message: `Banco "${newName}" creado exitosamente mezclando ${bankIds.length} bancos (${bankNames}). Total de preguntas: ${totalQuestions}`,
        code: 'BANKS_MERGED',
        params: { newName, mergedCount: bankIds.length, bankNames, totalQuestions }
    };
}

/**
 * Mezcla múltiples bancos de preguntas en uno nuevo
 * @param {Array<number>} bankIds - Array de IDs de bancos a mezclar
 * @param {string} newName - Nombre del nuevo banco
 * @param {string|null} newPin - PIN del nuevo banco (opcional, se genera automático si es null)
 * @param {Object} options - Opciones adicionales del banco
 * @returns {Promise<{success: boolean, id: number, message: string}>}
 */
async function mergeBanks(bankIds, newName, newPin = null, options = {}) {
    validateMergeInput(bankIds, newName);

    const mergeOptions = normalizeMergeOptions(options);

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const pin = resolvePin(newPin);
        const banks = await getExistingBanks(client, bankIds);
        await ensurePinAvailable(client, pin);

        const newBankId = await createMergedBank(client, newName, pin, mergeOptions);
        const questions = await getQuestionsToMerge(client, bankIds);
        const totalQuestions = await copyQuestionsToMergedBank(client, questions, newBankId);

        await client.query('COMMIT');

        pinCache.invalidate(pin);
        pinCache.invalidate(`presenter:${pin}`);

        const bankNames = banks.map(b => b.name).join(', ');
        return buildMergeSuccessResponse({ newBankId, pin, totalQuestions, bankIds, bankNames, newName });
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Obtiene información resumida de múltiples bancos
 * @param {Array<number>} bankIds - Array de IDs de bancos
 * @returns {Promise<Array>} Array con información de cada banco
 */
async function getBanksInfo(bankIds) {
    if (!Array.isArray(bankIds) || bankIds.length === 0) {
        return [];
    }

    const result = await pool.query(
        `SELECT 
            qb.id,
            qb.name,
            qb.pin,
            COUNT(q.id)::int as question_count
         FROM question_banks qb
         LEFT JOIN questions q ON q.bank_id = qb.id
         WHERE qb.id = ANY($1::int[])
         GROUP BY qb.id, qb.name, qb.pin
         ORDER BY qb.name`,
        [bankIds]
    );

    return result.rows;
}

module.exports = {
    mergeBanks,
    getBanksInfo
};
