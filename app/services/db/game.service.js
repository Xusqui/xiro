/**
 * @fileoverview Games database operations
 * @module services/db/game.service
 */

const { pool } = require('../../config/database');
const { hideLaunchPasswordHash, hideLaunchPasswordHashInRows } = require('./launch-protection-fields');
const metrics = require('../../state/metrics');
const logger = require('../../config/logger');
const { questionBankCache } = require('../cache.service');
const pinCache = require('../pin-cache.service');
const { assertEditorCanModifyResource, normalizeCreatorRole } = require('./resource-ownership.service');
const { DEFAULTS: RANDOM_POINTS_DEFAULTS } = require('./random-points-config.service');

/**
 * Obtiene todos los juegos con sus bancos
 * @returns {Promise<Array>}
 */
async function getAllGames() {
    const result = await pool.query(`
        SELECT g.*, au.username AS created_by_username,
            json_agg(json_build_object('bank_id', gb.bank_id, 'bank_name', qb.name, 'question_count', gb.question_count)) as banks
        FROM games g
        LEFT JOIN admin_users au ON au.id = g.created_by_user_id
        LEFT JOIN game_banks gb ON g.id = gb.game_id
        LEFT JOIN question_banks qb ON gb.bank_id = qb.id
        GROUP BY g.id, au.username
        ORDER BY g.created_at DESC
    `);
    return hideLaunchPasswordHashInRows(result.rows);
}

/**
 * Obtiene todos los juegos con paginación
 * @param {Object} opts - { page, limit }
 * @returns {Promise<{games: Array, total: number, page: number, limit: number}>}
 */
async function getAllGamesPaginated({ page = 1, limit = 50 } = {}) {
    const offset = (page - 1) * limit;
    const startTime = Date.now();
    const [result, countResult] = await Promise.all([
        pool.query(
            `
            SELECT g.*, au.username AS created_by_username,
                json_agg(json_build_object('bank_id', gb.bank_id, 'bank_name', qb.name, 'question_count', gb.question_count)) as banks
            FROM games g
            LEFT JOIN admin_users au ON au.id = g.created_by_user_id
            LEFT JOIN game_banks gb ON g.id = gb.game_id
            LEFT JOIN question_banks qb ON gb.bank_id = qb.id
            GROUP BY g.id, au.username
            ORDER BY g.created_at DESC
            LIMIT $1 OFFSET $2
        `,
            [limit, offset]
        ),
        pool.query('SELECT COUNT(*) FROM games')
    ]);
    const total = parseInt(countResult.rows[0].count, 10);
    logger.debug('getAllGamesPaginated', {
        page,
        limit,
        offset,
        returned: result.rows.length,
        total,
        duration: `${Date.now() - startTime}ms`
    });
    return { games: hideLaunchPasswordHashInRows(result.rows), total, page, limit };
}

/**
 * Obtiene un juego con sus bancos
 * @param {number} gameId - ID del juego
 * @returns {Promise<{game: Object, banks: Array}|null>}
 */
async function getGameWithBanks(gameId) {
    /* Both queries depend only on gameId — run in parallel */
    const startTime = Date.now();
    const [game, banks] = await Promise.all([
        pool.query('SELECT * FROM games WHERE id = $1', [gameId]),
        pool.query(
            `
            SELECT gb.*, qb.name as bank_name,
                (SELECT COUNT(*) FROM questions WHERE bank_id = gb.bank_id) as total_questions
            FROM game_banks gb
            JOIN question_banks qb ON gb.bank_id = qb.id
            WHERE gb.game_id = $1
        `,
            [gameId]
        )
    ]);

    const gameRows = Array.isArray(game?.rows) ? game.rows : [];
    const bankRows = Array.isArray(banks?.rows) ? banks.rows : [];

    logger.debug('getGameWithBanks parallel queries', {
        gameId,
        found: gameRows.length > 0,
        banks: bankRows.length,
        duration: `${Date.now() - startTime}ms`
    });
    if (gameRows.length === 0) return null;
    return { game: hideLaunchPasswordHash(gameRows[0]), banks: bankRows };
}

/**
 * Ajustes de juego con sus valores por defecto (los que faltan, o vienen undefined, toman el defecto).
 * @param {Object} data - Cuerpo validado de crear o actualizar juego
 * @returns {Object} Ajustes listos para INSERT/UPDATE
 */
function readGameSettings({
    visible_to_presenter = true,
    use_streaks = false,
    streak_threshold = 3,
    streak_bonus_percentage = 0.5,
    use_double_streaks = false,
    double_streak_threshold = 5,
    double_streak_bonus_percentage = 1.0,
    pool_question_count = null,
    image_url = null,
    use_random_points = false,
    random_points_min = RANDOM_POINTS_DEFAULTS.random_points_min,
    random_points_max = RANDOM_POINTS_DEFAULTS.random_points_max
}) {
    return {
        visible_to_presenter,
        use_streaks,
        streak_threshold,
        streak_bonus_percentage,
        use_double_streaks,
        double_streak_threshold,
        double_streak_bonus_percentage,
        pool_question_count,
        image_url,
        use_random_points,
        random_points_min,
        random_points_max
    };
}

/**
 * Parámetros SQL de rachas, pool, imagen y puntuación aleatoria, en el orden en que los usan el INSERT
 * y el UPDATE de games (justo después de visible_to_presenter y, en el INSERT, del creador).
 * @param {Object} settings - Resultado de readGameSettings
 * @returns {Array} Los 11 valores en orden
 */
function settingsParams(settings) {
    return [
        settings.use_streaks,
        settings.streak_threshold,
        settings.streak_bonus_percentage,
        settings.use_double_streaks,
        settings.double_streak_threshold,
        settings.double_streak_bonus_percentage,
        settings.pool_question_count,
        settings.image_url,
        settings.use_random_points,
        settings.random_points_min,
        settings.random_points_max
    ];
}

/**
 * Inserta los bancos de un juego dentro de la transacción abierta en `client`.
 * @param {import('pg').PoolClient} client - Cliente con la transacción en curso
 * @param {number} gameId - ID del juego
 * @param {Array<{bank_id: number, question_count: number|null}>} banks - Bancos y su cantidad (null = pool)
 * @returns {Promise<void>}
 */
async function insertGameBanks(client, gameId, banks) {
    for (const bank of banks) {
        await client.query('INSERT INTO game_banks (game_id, bank_id, question_count) VALUES ($1, $2, $3)', [
            gameId,
            bank.bank_id,
            bank.question_count
        ]);
    }
}

/**
 * Crea un nuevo juego
 * @param {Object} data - {name, pin, banks}
 * @returns {Promise<Object>}
 */
async function createGame(data) {
    const { name, pin, language, banks, created_by_role = 'admin', created_by_user_id = null } = data;
    const settings = readGameSettings(data);
    const finalPin = (pin || Math.floor(100000 + Math.random() * 900000).toString()).toUpperCase();
    const ownerRole = normalizeCreatorRole(created_by_role);
    const ownerUserId =
        Number.isInteger(Number(created_by_user_id)) && Number(created_by_user_id) > 0
            ? Number(created_by_user_id)
            : null;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const gameRes = await client.query(
            `INSERT INTO games
                (name, pin, language, visible_to_presenter, created_by_role, created_by_user_id,
                 use_streaks, streak_threshold, streak_bonus_percentage,
                 use_double_streaks, double_streak_threshold, double_streak_bonus_percentage,
                 pool_question_count, image_url,
                 use_random_points, random_points_min, random_points_max)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) RETURNING *`,
            [
                name,
                finalPin,
                language,
                settings.visible_to_presenter,
                ownerRole,
                ownerUserId,
                ...settingsParams(settings)
            ]
        );
        await insertGameBanks(client, gameRes.rows[0].id, banks);

        await client.query('COMMIT');
        return hideLaunchPasswordHash(gameRes.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Invalida las cachés de un juego tras actualizarlo: por id y PIN nuevo, y por el PIN anterior si cambió.
 * @param {number} gameId - ID del juego
 * @param {string} pin - PIN actual (en mayúsculas)
 * @param {string|null} previousPin - PIN antes de la actualización
 */
function invalidateGameCaches(gameId, pin, previousPin) {
    questionBankCache.invalidate(gameId, 'game');
    questionBankCache.invalidate(pin, 'game');
    if (typeof questionBankCache.invalidateGame === 'function') {
        questionBankCache.invalidateGame(gameId, 'game');
        questionBankCache.invalidateGame(pin, 'game');
    }

    if (previousPin) {
        questionBankCache.invalidate(previousPin, 'game');
        if (typeof questionBankCache.invalidateGame === 'function') {
            questionBankCache.invalidateGame(previousPin, 'game');
        }

        pinCache.invalidate(previousPin);
        pinCache.invalidate(`presenter:${previousPin}`);
    }

    pinCache.invalidate(pin);
    pinCache.invalidate(`presenter:${pin}`);
}

/**
 * Comprueba si el PIN nuevo lo usa otro juego y, si no, lee el PIN actual (para invalidar sus cachés).
 * @param {import('pg').PoolClient} client - Cliente con la transacción en curso
 * @param {number} gameId - ID del juego
 * @param {string} upperPin - PIN nuevo en mayúsculas
 * @returns {Promise<{taken: boolean, previousPin: string|null}>}
 */
async function readPinChange(client, gameId, upperPin) {
    const pinCheck = await client.query('SELECT id FROM games WHERE pin = $1 AND id != $2', [upperPin, gameId]);
    const pinCheckRows = Array.isArray(pinCheck?.rows) ? pinCheck.rows : [];
    if (pinCheckRows.length > 0) {
        return { taken: true, previousPin: null };
    }

    const currentGameRes = await client.query('SELECT pin FROM games WHERE id = $1', [gameId]);
    const currentRows = Array.isArray(currentGameRes?.rows) ? currentGameRes.rows : [];
    return { taken: false, previousPin: currentRows[0]?.pin || null };
}

/**
 * Actualiza un juego existente
 * @param {number} gameId - ID del juego
 * @param {Object} data - {name, pin, banks}
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function updateGame(gameId, data, actorUserId = null) {
    const { name, pin, language, banks } = data;
    const settings = readGameSettings(data);
    const upperPin = pin.toUpperCase();
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        await assertEditorCanModifyResource('game', gameId, actorUserId, client);

        const { taken, previousPin } = await readPinChange(client, gameId, upperPin);
        if (taken) {
            await client.query('ROLLBACK');
            return { success: false, error: 'El PIN ya está en uso por otro juego', code: 'PIN_DUPLICATE' };
        }

        await client.query(
            `UPDATE games SET
                name = $1, pin = $2, language = $3, visible_to_presenter = $4,
                use_streaks = $5, streak_threshold = $6, streak_bonus_percentage = $7,
                use_double_streaks = $8, double_streak_threshold = $9, double_streak_bonus_percentage = $10,
                pool_question_count = $11, image_url = $12,
                use_random_points = $13, random_points_min = $14, random_points_max = $15
             WHERE id = $16`,
            [name, upperPin, language, settings.visible_to_presenter, ...settingsParams(settings), gameId]
        );
        await client.query('DELETE FROM game_banks WHERE game_id = $1', [gameId]);
        await insertGameBanks(client, gameId, banks);

        await client.query('COMMIT');

        invalidateGameCaches(gameId, upperPin, previousPin);
        return { success: true };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

/**
 * Elimina un juego
 * @param {number} gameId - ID del juego
 * @returns {Promise<void>}
 */
async function deleteGame(gameId, actorUserId = null) {
    await assertEditorCanModifyResource('game', gameId, actorUserId, pool);

    const gameData = await pool.query('SELECT pin FROM games WHERE id = $1', [gameId]);

    await pool.query('DELETE FROM games WHERE id = $1', [gameId]);

    questionBankCache.invalidate(gameId, 'game');
    if (typeof questionBankCache.invalidateGame === 'function') {
        questionBankCache.invalidateGame(gameId, 'game');
    }

    const gameRows = Array.isArray(gameData?.rows) ? gameData.rows : [];
    const pin = gameRows[0]?.pin;
    if (pin) {
        questionBankCache.invalidate(pin, 'game');
        if (typeof questionBankCache.invalidateGame === 'function') {
            questionBankCache.invalidateGame(pin, 'game');
        }
        pinCache.invalidate(pin);
        pinCache.invalidate(`presenter:${pin}`);
    }
}

// Consulta de getGameQuestions (ver su JSDoc). Único parámetro: $1 = id del juego.
const GAME_QUESTIONS_SQL = `
            WITH pool_config AS (
                SELECT COALESCE(pool_question_count, 0) AS pool_question_count
                FROM games WHERE id = $1
            ),
            fixed_banks AS (
                SELECT bank_id, question_count
                FROM game_banks
                WHERE game_id = $1 AND question_count IS NOT NULL
            ),
            pool_banks AS (
                SELECT bank_id
                FROM game_banks
                WHERE game_id = $1 AND question_count IS NULL
            ),
            fixed_questions AS (
                SELECT
                    q.id, q.question_text, q.question_type, q.tipo_contenido, q.url_recurso,
                    q.question_image_url, q.time_limit, q.correct_answer, q.max_points, q.hint_text,
                    q.tolerance_mode, q.tolerance_value, q.tolerance_cap, q.correct_word,
                    q.hotspot_area, q.hotspot_tolerance, q.image_credit, q.max_words, q.triangle_recipe, q.triangle_tolerance,
                    ROW_NUMBER() OVER (PARTITION BY q.bank_id ORDER BY RANDOM()) as rn,
                    fb.question_count as take_count
                FROM questions q
                INNER JOIN fixed_banks fb ON q.bank_id = fb.bank_id
            ),
            pool_questions AS (
                SELECT
                    q.id, q.question_text, q.question_type, q.tipo_contenido, q.url_recurso,
                    q.question_image_url, q.time_limit, q.correct_answer, q.max_points, q.hint_text,
                    q.tolerance_mode, q.tolerance_value, q.tolerance_cap, q.correct_word,
                    q.hotspot_area, q.hotspot_tolerance, q.image_credit, q.max_words, q.triangle_recipe, q.triangle_tolerance,
                    ROW_NUMBER() OVER (ORDER BY RANDOM()) as rn,
                    (SELECT pool_question_count FROM pool_config) as take_count
                FROM questions q
                INNER JOIN pool_banks pb ON q.bank_id = pb.bank_id
            ),
            selected_questions AS (
                SELECT id, question_text, question_type, tipo_contenido, url_recurso,
                    question_image_url, time_limit, correct_answer, max_points, hint_text,
                    tolerance_mode, tolerance_value, tolerance_cap, correct_word,
                    hotspot_area, hotspot_tolerance, image_credit, max_words, triangle_recipe, triangle_tolerance
                FROM fixed_questions WHERE rn <= take_count
                UNION ALL
                SELECT id, question_text, question_type, tipo_contenido, url_recurso,
                    question_image_url, time_limit, correct_answer, max_points, hint_text,
                    tolerance_mode, tolerance_value, tolerance_cap, correct_word,
                    hotspot_area, hotspot_tolerance, image_credit, max_words, triangle_recipe, triangle_tolerance
                FROM pool_questions WHERE rn <= take_count
            )
            SELECT
                sq.id,
                sq.question_text,
                sq.question_type,
                sq.tipo_contenido,
                sq.url_recurso,
                sq.question_image_url,
                sq.time_limit,
                sq.correct_answer,
                sq.max_points,
                sq.hint_text,
                sq.tolerance_mode,
                sq.tolerance_value,
                sq.tolerance_cap,
                sq.correct_word,
                sq.hotspot_area,
                sq.hotspot_tolerance,
                sq.image_credit,
                sq.max_words, sq.triangle_recipe, sq.triangle_tolerance,
                json_agg(
                    json_build_object(
                        'text', o.option_text,
                        'optionText', o.option_text,
                        'isCorrect', o.is_correct,
                        'justification', o.justification,
                        'order_index', o.order_index,
                        'match_value', o.match_value,
                        'option_image_url', o.option_image_url
                    ) ORDER BY CASE WHEN sq.question_type IN ('order', 'matching') THEN o.order_index ELSE o.id END
                ) as options
            FROM selected_questions sq
            LEFT JOIN options o ON o.question_id = sq.id
            GROUP BY sq.id, sq.question_text, sq.question_type,
                     sq.tipo_contenido, sq.url_recurso, sq.question_image_url, sq.time_limit, sq.correct_answer, sq.max_points, sq.hint_text,
                     sq.tolerance_mode, sq.tolerance_value, sq.tolerance_cap, sq.correct_word,
                     sq.hotspot_area, sq.hotspot_tolerance, sq.image_credit, sq.max_words, sq.triangle_recipe, sq.triangle_tolerance
            ORDER BY RANDOM()
        `;

/**
 * Obtiene preguntas para iniciar un juego (desde games con múltiples bancos)
 * Usa window functions para un solo query en lugar de loop.
 * Bancos con question_count fijo se reparten por partición; los bancos
 * marcados como pool (question_count IS NULL) se combinan en un único
 * conjunto del que se extraen games.pool_question_count preguntas al azar,
 * sin importar de qué banco del pool proceden.
 * @param {number} gameId - ID del juego
 * @returns {Promise<Array>}
 */
async function getGameQuestions(gameId) {
    const startTime = Date.now();

    try {
        const result = await pool.query(GAME_QUESTIONS_SQL, [gameId]);

        const duration = Date.now() - startTime;
        metrics.recordDbQuery(duration);

        logger.debug('Game questions loaded', {
            gameId,
            questionCount: result.rows.length,
            duration: `${duration}ms`
        });

        return result.rows;
    } catch (err) {
        metrics.recordDbError();
        logger.error('Error loading game questions', { gameId, error: err.message });
        throw err;
    }
}

module.exports = {
    getAllGames,
    getAllGamesPaginated,
    getGameWithBanks,
    createGame,
    updateGame,
    deleteGame,
    getGameQuestions
};
