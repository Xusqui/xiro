/**
 * @fileoverview Custom Games database operations
 * @module services/db/custom-game.service
 */

const { pool } = require('../../config/database');
const { hideLaunchPasswordHash, hideLaunchPasswordHashInRows } = require('./launch-protection-fields');
const metrics = require('../../state/metrics');
const logger = require('../../config/logger');
const { questionBankCache } = require('../cache.service');
const pinCache = require('../pin-cache.service');
const { assertEditorCanModifyResource, normalizeCreatorRole } = require('./resource-ownership.service');
const { DEFAULTS: RANDOM_POINTS_DEFAULTS } = require('./random-points-config.service');
const { insertCustomGameQuestion, keepExistingQuestions } = require('./custom-game-slides');
const {
    writeDecisionTree,
    writeDecisionEndTone,
    writeNodeKeys,
    assertDecisionContent,
    assertEditorSendsTree,
    getCustomGameDecisionTree,
    getCustomGameDecisionEnding
} = require('./custom-game-decision-tree');

/**
 * Las listas no piden el árbol (puede ocupar mucho; las columnas van una a una, sin cg.*), solo si el
 * juego lo tiene: has_decisions, calculado en la consulta.
 */
function hideDecisionTreeInRows(rows) {
    return rows.map(row => ({ ...row, has_decisions: row.has_decisions === true }));
}

/**
 * Obtiene todos los juegos personalizados
 * @returns {Promise<Array>}
 */
async function getAllCustomGames() {
    const result = await pool.query(`
        SELECT cg.id, cg.name, cg.pin, cg.created_at, cg.visible_to_presenter, cg.language, cg.image_url,
            cg.use_streaks, cg.streak_threshold, cg.streak_bonus_percentage,
            cg.use_double_streaks, cg.double_streak_threshold, cg.double_streak_bonus_percentage,
            cg.use_random_points, cg.random_points_min, cg.random_points_max, cg.slide_theme,
            cg.created_by_role, cg.created_by_user_id, cg.license_exempt,
            cg.launch_password_hash, cg.launch_released_at,
            (cg.decision_tree IS NOT NULL) AS has_decisions,
            au.username AS created_by_username,
            COALESCE(q.question_count, 0) AS question_count
        FROM custom_games cg
        LEFT JOIN admin_users au ON au.id = cg.created_by_user_id
        /* Aggregated JOIN replaces correlated subquery to avoid N+1 COUNT scans */
        LEFT JOIN (
            SELECT custom_game_id, COUNT(*) AS question_count
            FROM custom_game_questions
            GROUP BY custom_game_id
        ) q ON q.custom_game_id = cg.id
        ORDER BY cg.created_at DESC
    `);
    return hideLaunchPasswordHashInRows(hideDecisionTreeInRows(result.rows));
}

/**
 * Obtiene juegos personalizados con paginación
 * @param {Object} opts - { page, limit }
 * @returns {Promise<{games: Array, total: number, page: number, limit: number}>}
 */
async function getAllCustomGamesPaginated({ page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const startTime = Date.now();
    const [result, countResult] = await Promise.all([
        pool.query(
            `
            SELECT cg.id, cg.name, cg.pin, cg.created_at, cg.visible_to_presenter, cg.language, cg.image_url,
                cg.use_streaks, cg.streak_threshold, cg.streak_bonus_percentage,
                cg.use_double_streaks, cg.double_streak_threshold, cg.double_streak_bonus_percentage,
                cg.use_random_points, cg.random_points_min, cg.random_points_max, cg.slide_theme,
                cg.created_by_role, cg.created_by_user_id, cg.license_exempt,
                cg.launch_password_hash, cg.launch_released_at,
                (cg.decision_tree IS NOT NULL) AS has_decisions,
                au.username AS created_by_username,
                COALESCE(q.question_count, 0) AS question_count
            FROM custom_games cg
            LEFT JOIN admin_users au ON au.id = cg.created_by_user_id
            /* Aggregated JOIN replaces correlated subquery to avoid N+1 COUNT scans */
            LEFT JOIN (
                SELECT custom_game_id, COUNT(*) AS question_count
                FROM custom_game_questions
                GROUP BY custom_game_id
            ) q ON q.custom_game_id = cg.id
            ORDER BY cg.created_at DESC
            LIMIT $1 OFFSET $2
        `,
            [limit, offset]
        ),
        pool.query('SELECT COUNT(*) FROM custom_games')
    ]);
    const total = parseInt(countResult.rows[0].count, 10);
    logger.debug('getAllCustomGamesPaginated', {
        page,
        limit,
        offset,
        returned: result.rows.length,
        total,
        duration: `${Date.now() - startTime}ms`
    });
    return { games: hideLaunchPasswordHashInRows(hideDecisionTreeInRows(result.rows)), total, page, limit };
}

// Mismo orden en el INSERT y en el UPDATE: rachas, imagen y puntuación aleatoria
function customGameSettingsParams(data) {
    const {
        use_streaks = false,
        streak_threshold = 3,
        streak_bonus_percentage = 0.5,
        use_double_streaks = false,
        double_streak_threshold = 5,
        double_streak_bonus_percentage = 1.0,
        image_url = null
    } = data;
    const { use_random_points, random_points_min, random_points_max } = { ...RANDOM_POINTS_DEFAULTS, ...data };
    return [
        use_streaks,
        streak_threshold,
        streak_bonus_percentage,
        use_double_streaks,
        double_streak_threshold,
        double_streak_bonus_percentage,
        image_url,
        use_random_points,
        random_points_min,
        random_points_max
    ];
}

async function insertKeptQuestions(client, customGameId, questions) {
    const kept = await keepExistingQuestions(client, questions);
    for (let i = 0; i < kept.questions.length; i++) {
        await insertCustomGameQuestion(client, customGameId, i, kept.questions[i]);
    }
    await writeNodeKeys(client, customGameId, kept.questions);
    return kept;
}

/**
 * Guarda el tema de las diapositivas libres del juego (slide_theme). undefined no toca el tema (un editor
 * desactualizado no debe borrarlo), null lo quita y un objeto lo reemplaza.
 * @param {Object} client - Cliente de la transacción
 * @param {number} customGameId - ID del juego
 * @param {Object|null|undefined} theme - Tema completo ya validado
 */
async function writeSlideTheme(client, customGameId, theme) {
    if (theme === undefined) return;
    await client.query('UPDATE custom_games SET slide_theme = $1::jsonb WHERE id = $2', [
        theme === null ? null : JSON.stringify(theme),
        customGameId
    ]);
}

/**
 * Crea un juego personalizado con sus elementos dentro de una transacción ya abierta (no la abre
 * ni la cierra). La usa también la importación de .xirogame.
 * @param {Object} client - Cliente pg de la transacción
 * @param {Object} data - {name, pin, language, questions, ajustes, created_by_role, created_by_user_id}
 * @returns {Promise<Object>} Fila del juego creado, con removedQuestions
 * @throws {Error} Si falla alguna consulta
 */
async function insertCustomGame(client, data) {
    const {
        name,
        pin,
        language,
        questions,
        visible_to_presenter = true,
        created_by_role = 'admin',
        created_by_user_id = null
    } = data;
    const finalPin = (pin || Math.floor(100000 + Math.random() * 900000).toString()).toUpperCase();
    const ownerRole = normalizeCreatorRole(created_by_role);
    const ownerUserId =
        Number.isInteger(Number(created_by_user_id)) && Number(created_by_user_id) > 0
            ? Number(created_by_user_id)
            : null;

    const result = await client.query(
        `INSERT INTO custom_games
            (name, pin, language, visible_to_presenter, created_by_role, created_by_user_id,
             use_streaks, streak_threshold, streak_bonus_percentage,
             use_double_streaks, double_streak_threshold, double_streak_bonus_percentage,
             image_url,
             use_random_points, random_points_min, random_points_max)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING *`,
        [name, finalPin, language, visible_to_presenter, ownerRole, ownerUserId, ...customGameSettingsParams(data)]
    );
    const customGameId = result.rows[0].id;

    await assertDecisionContent(client, data.decision_tree, Array.isArray(questions) ? questions : []);
    const kept = await insertKeptQuestions(client, customGameId, questions);
    await writeSlideTheme(client, customGameId, data.slide_theme);
    await writeDecisionTree(client, customGameId, data.decision_tree);
    await writeDecisionEndTone(client, customGameId, data.decision_end_tone);
    return { ...hideLaunchPasswordHash(result.rows[0]), removedQuestions: kept.removed };
}

/**
 * Crea un juego personalizado
 * @param {Object} data - {name, pin, questions}
 * @returns {Promise<Object>}
 */
async function createCustomGame(data) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const created = await insertCustomGame(client, data);
        await client.query('COMMIT');
        return created;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Obtiene un juego personalizado con sus preguntas
 * @param {number} customGameId - ID del juego personalizado
 * @returns {Promise<{game: Object, questions: Array}|null>}
 */
async function getCustomGameWithQuestions(customGameId) {
    try {
        const game = await pool.query('SELECT * FROM custom_games WHERE id = $1', [customGameId]);
        if (game.rows.length === 0) return null;

        const questions = await pool.query(
            `
            SELECT cgq.position, cgq.node_key, cgq.slide_type, cgq.comment_text, cgq.slide_title, cgq.slide_body, cgq.slide_image, cgq.slide_image_position, cgq.slide_footer, cgq.slide_video, cgq.slide_canvas, cgq.slide_howto,
                q.id as question_id, q.question_text, q.bank_id,
                q.question_type,
                q.tipo_contenido, q.url_recurso, q.question_image_url,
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
                qb.name as bank_name,
                (SELECT json_agg(json_build_object('text', o.option_text, 'isCorrect', o.is_correct, 'justification', o.justification, 'order_index', o.order_index, 'match_value', o.match_value, 'option_image_url', o.option_image_url) ORDER BY COALESCE(o.order_index, o.id))
                 FROM options o WHERE o.question_id = q.id) as options
            FROM custom_game_questions cgq
            LEFT JOIN questions q ON cgq.question_id = q.id
            LEFT JOIN question_banks qb ON q.bank_id = qb.id
            WHERE cgq.custom_game_id = $1
            ORDER BY cgq.position ASC
        `,
            [customGameId]
        );

        logger.debug('Custom game loaded', { customGameId, questionCount: questions.rows.length });
        return { game: hideLaunchPasswordHash(game.rows[0]), questions: questions.rows || [] };
    } catch (err) {
        logger.error('Error en getCustomGameWithQuestions:', { customGameId, error: err.message });
        throw err;
    }
}

async function readPinChange(client, customGameId, upperPin) {
    const pinCheck = await client.query('SELECT id FROM custom_games WHERE pin = $1 AND id != $2', [
        upperPin,
        customGameId
    ]);
    const pinCheckRows = Array.isArray(pinCheck?.rows) ? pinCheck.rows : [];
    if (pinCheckRows.length > 0) return { taken: true, previousPin: null };

    // FOR UPDATE: otro guardado del mismo juego espera aquí y lee el árbol ya confirmado (si no, un editor
    // antiguo podría reinsertar los elementos sin clave de nodo bajo un árbol recién activado)
    const currentGameRes = await client.query(
        'SELECT pin, (decision_tree IS NOT NULL) AS has_decisions FROM custom_games WHERE id = $1 FOR UPDATE',
        [customGameId]
    );
    const currentRows = Array.isArray(currentGameRes?.rows) ? currentGameRes.rows : [];
    return { taken: false, previousPin: currentRows[0]?.pin || null, hasDecisions: currentRows[0]?.has_decisions };
}

function invalidateCustomGameCaches(customGameId, upperPin, previousPin) {
    questionBankCache.invalidate(customGameId, 'custom_game');
    questionBankCache.invalidate(upperPin, 'custom_game');
    if (typeof questionBankCache.invalidateGame === 'function') {
        questionBankCache.invalidateGame(customGameId, 'custom_game');
        questionBankCache.invalidateGame(upperPin, 'custom_game');
    }

    if (previousPin) {
        questionBankCache.invalidate(previousPin, 'custom_game');
        if (typeof questionBankCache.invalidateGame === 'function') {
            questionBankCache.invalidateGame(previousPin, 'custom_game');
        }

        pinCache.invalidate(previousPin);
        pinCache.invalidate(`presenter:${previousPin}`);
    }

    pinCache.invalidate(upperPin);
    pinCache.invalidate(`presenter:${upperPin}`);
}

/**
 * Actualiza un juego personalizado
 * @param {number} customGameId - ID del juego
 * @param {Object} data - {name, pin, questions}
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function updateCustomGame(customGameId, data, actorUserId = null) {
    const { name, pin, language, questions, visible_to_presenter = true } = data;
    const upperPin = pin.toUpperCase();
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        await assertEditorCanModifyResource('custom_game', customGameId, actorUserId, client);
        const { taken, previousPin, hasDecisions } = await readPinChange(client, customGameId, upperPin);
        if (taken) {
            await client.query('ROLLBACK');
            return {
                success: false,
                error: 'El PIN ya está en uso por otro juego personalizado',
                code: 'PIN_DUPLICATE'
            };
        }
        assertEditorSendsTree(hasDecisions, data);
        await assertDecisionContent(client, data.decision_tree, questions);

        await client.query(
            `UPDATE custom_games SET
                name = $1, pin = $2, language = $3, visible_to_presenter = $4,
                use_streaks = $5, streak_threshold = $6, streak_bonus_percentage = $7,
                use_double_streaks = $8, double_streak_threshold = $9, double_streak_bonus_percentage = $10,
                image_url = $11,
                use_random_points = $12, random_points_min = $13, random_points_max = $14
             WHERE id = $15`,
            [name, upperPin, language, visible_to_presenter, ...customGameSettingsParams(data), customGameId]
        );
        await client.query('DELETE FROM custom_game_questions WHERE custom_game_id = $1', [customGameId]);

        const kept = await insertKeptQuestions(client, customGameId, questions);
        await writeSlideTheme(client, customGameId, data.slide_theme);
        await writeDecisionTree(client, customGameId, data.decision_tree);
        await writeDecisionEndTone(client, customGameId, data.decision_end_tone);

        await client.query('COMMIT');

        invalidateCustomGameCaches(customGameId, upperPin, previousPin);

        return { success: true, removedQuestions: kept.removed };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Elimina un juego personalizado
 * @param {number} customGameId - ID del juego
 * @returns {Promise<void>}
 */
async function deleteCustomGame(customGameId, actorUserId = null) {
    await assertEditorCanModifyResource('custom_game', customGameId, actorUserId, pool);

    const gameData = await pool.query('SELECT pin FROM custom_games WHERE id = $1', [customGameId]);

    await pool.query('DELETE FROM custom_games WHERE id = $1', [customGameId]);

    questionBankCache.invalidate(customGameId, 'custom_game');
    if (typeof questionBankCache.invalidateGame === 'function') {
        questionBankCache.invalidateGame(customGameId, 'custom_game');
    }

    const gameRows = Array.isArray(gameData?.rows) ? gameData.rows : [];
    const pin = gameRows[0]?.pin;
    if (pin) {
        questionBankCache.invalidate(pin, 'custom_game');
        if (typeof questionBankCache.invalidateGame === 'function') {
            questionBankCache.invalidateGame(pin, 'custom_game');
        }
        pinCache.invalidate(pin);
        pinCache.invalidate(`presenter:${pin}`);
    }
}

const CUSTOM_GAME_QUESTIONS_SQL = `
            SELECT 
                cgq.position,
                cgq.node_key,
                cgq.slide_type, 
                cgq.comment_text,
                cgq.slide_title,
                cgq.slide_body,
                cgq.slide_image,
                cgq.slide_image_position,
                cgq.slide_footer,
                cgq.slide_video,
                cgq.slide_canvas,
                cgq.slide_howto,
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
                CASE
                    WHEN cgq.slide_type IN ('comment', 'info', 'text', 'image', 'text-image', 'video', 'canvas', 'howto') THEN NULL
                    ELSE (
                        SELECT json_agg(
                            json_build_object(
                                'id', o.id,
                                'optionText', o.option_text,
                                'text', o.option_text,
                                'isCorrect', o.is_correct,
                                'justification', o.justification,
                                'order_index', o.order_index,
                                'match_value', o.match_value,
                                'option_image_url', o.option_image_url
                            ) ORDER BY CASE WHEN q.question_type = 'order' THEN o.order_index ELSE o.id END
                        )
                        FROM options o
                        WHERE o.question_id = q.id
                    )
                END as options
            FROM custom_game_questions cgq
            LEFT JOIN questions q ON cgq.question_id = q.id
            WHERE cgq.custom_game_id = $1
            ORDER BY cgq.position ASC
        `;

/**
 * Obtiene preguntas de un juego personalizado (para iniciar partida)
 * @param {number} customGameId - ID del juego personalizado
 * @returns {Promise<Array>}
 */
async function getCustomGameQuestionsForPlay(customGameId) {
    const cached = questionBankCache.get(customGameId, 'custom_game');
    if (cached) {
        logger.info('Custom game questions from CACHE', { customGameId, questionCount: cached.length });
        return cached;
    }

    const startTime = Date.now();

    try {
        const questionsRes = await pool.query(CUSTOM_GAME_QUESTIONS_SQL, [customGameId]);

        const duration = Date.now() - startTime;
        metrics.recordDbQuery(duration);

        questionBankCache.set(customGameId, questionsRes.rows, 'custom_game');

        logger.debug('Custom game questions loaded from DB', {
            customGameId,
            questionCount: questionsRes.rows.length,
            duration: `${duration}ms`
        });

        return questionsRes.rows;
    } catch (err) {
        metrics.recordDbError();
        logger.error('Error loading custom game questions', { customGameId, error: err.message });
        throw err;
    }
}

module.exports = {
    getAllCustomGames,
    getAllCustomGamesPaginated,
    createCustomGame,
    insertCustomGame,
    getCustomGameWithQuestions,
    updateCustomGame,
    deleteCustomGame,
    getCustomGameQuestionsForPlay,
    getCustomGameDecisionTree,
    getCustomGameDecisionEnding
};
