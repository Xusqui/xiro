/**
 * @fileoverview Lectura de un juego personalizado para exportarlo como .xirogame: los ajustes del
 * juego y una fila por elemento, en orden, con las columnas de la pregunta (y sus opciones en JSON)
 * o las de la diapositiva. Dos consultas en total, sin N+1.
 * @module services/game-package/export-query
 */
'use strict';

const { pool } = require('../../config/database');

const GAME_SQL = `
    SELECT name, language, image_url, visible_to_presenter,
           use_streaks, streak_threshold, streak_bonus_percentage,
           use_double_streaks, double_streak_threshold, double_streak_bonus_percentage,
           use_random_points, random_points_min, random_points_max, slide_theme, decision_tree,
           decision_end_tone
    FROM custom_games WHERE id = $1`;

const ITEMS_SQL = `
    SELECT cgq.position, cgq.node_key, cgq.slide_type, cgq.question_id, cgq.comment_text, cgq.slide_title, cgq.slide_body,
           cgq.slide_image, cgq.slide_image_position, cgq.slide_footer, cgq.slide_video, cgq.slide_canvas,
           cgq.slide_howto,
           q.question_text, q.question_type, q.tipo_contenido, q.url_recurso, q.question_image_url, q.time_limit,
           q.correct_answer, q.max_points, q.hint_text, q.tolerance_mode, q.tolerance_value, q.tolerance_cap,
           q.correct_word, q.hotspot_area, q.hotspot_tolerance, q.image_credit, q.max_words,
           q.triangle_recipe, q.triangle_tolerance,
           q.mc_points_per_correct, q.mc_penalty_per_incorrect, q.mc_perfect_bonus,
           (SELECT json_agg(json_build_object(
                       'option_text', o.option_text, 'is_correct', o.is_correct, 'justification', o.justification,
                       'order_index', o.order_index, 'match_value', o.match_value,
                       'option_image_url', o.option_image_url)
                   ORDER BY COALESCE(o.order_index, o.id))
            FROM options o WHERE o.question_id = q.id) AS options
    FROM custom_game_questions cgq
    LEFT JOIN questions q ON cgq.question_id = q.id
    WHERE cgq.custom_game_id = $1
    ORDER BY cgq.position ASC`;

/**
 * @param {number} customGameId - ID del juego
 * @param {Object} [queryable=pool] - Pool o cliente pg
 * @returns {Promise<{game: Object, rows: Array<Object>}|null>} null si el juego no existe
 * @throws {Error} Si falla la consulta
 */
async function loadGameForExport(customGameId, queryable = pool) {
    const game = await queryable.query(GAME_SQL, [customGameId]);
    if (game.rows.length === 0) return null;
    const items = await queryable.query(ITEMS_SQL, [customGameId]);
    return { game: game.rows[0], rows: items.rows };
}

module.exports = { loadGameForExport };
