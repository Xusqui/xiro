/**
 * @fileoverview Router principal que orquesta todos los sub-routers de la API
 * Estructura modular por dominios: uploads, banks, games, custom-games, pins, quizzes
 */

const express = require('express');
const { authenticateAdmin } = require('../middlewares/auth');
const { validateParams, schemas } = require('../validation');
const dbService = require('../services/db.service');
const { handleRouteError } = require('./helpers/RouteErrorHandler');
const router = express.Router();

// Importar sub-routers por dominio
router.use(require('./uploads.routes'));
router.use(require('./bank-media.routes'));
router.use(require('./media-ref.routes'));
router.use(require('./canvas-slides.routes'));
router.use(require('./canvas-slide-library.routes'));
router.use(require('./canvas-slide-theme.routes'));
router.use(require('./banks.routes'));
router.use(require('./games.routes'));
router.use(require('./custom-games.routes'));
router.use(require('./custom-game-package.routes'));
router.use(require('./launch-protection.routes'));
router.use(require('./launch-unlock.routes'));
router.use(require('./bank-package-cipher.routes'));
router.use(require('./pins.routes'));
router.use(require('./quizzes.routes'));

/**
 * GET /api/all-games
 * Devuelve los tres tipos de juego en una sola llamada (uso del add-in PowerPoint).
 * Requiere JWT de admin o editor.
 */
router.get('/api/all-games', authenticateAdmin, async (req, res) => {
    try {
        const [banks, custom, trivial] = await Promise.all([
            dbService.getAllGames(),
            dbService.getAllCustomGames(),
            dbService.getAllTrivialGames()
        ]);
        res.json({ banks, custom, trivial });
    } catch (err) {
        handleRouteError(err, res);
    }
});

/**
 * GET /api/presenter-game-info/:pin
 * @deprecated Se hizo para el complemento de PowerPoint (obsoleto); hoy no lo llama nadie.
 * Endpoint PÚBLICO.
 * Devuelve nombre, tipo y número de preguntas de un juego visible al presentador.
 */
const { pool } = require('../config/database');
// Por orden de prioridad si un PIN coincidiera en varios tipos
const PRESENTER_GAME_QUERIES = [
    {
        type: 'custom',
        sql: `SELECT cg.id, cg.name, 'custom' AS type,
                    COUNT(cgq.id) AS question_count
             FROM custom_games cg
             LEFT JOIN custom_game_questions cgq ON cgq.custom_game_id = cg.id
             WHERE cg.pin = $1 AND cg.visible_to_presenter = true
             GROUP BY cg.id`
    },
    {
        type: 'bank',
        sql: `SELECT qb.id, qb.name, 'bank' AS type,
                    COUNT(q.id) AS question_count
             FROM question_banks qb
             LEFT JOIN questions q ON q.bank_id = qb.id
             WHERE qb.pin = $1 AND qb.visible_to_presenter = true
             GROUP BY qb.id`
    },
    {
        type: 'trivial',
        // Un Trivial no tiene preguntas propias: salen de los orígenes de sus categorías, que pueden
        // compartirlas. Mismo criterio que getTrivialCategoryQuestion (trivial.service.js).
        sql: `SELECT tg.id, tg.name, 'trivial' AS type,
                    COUNT(DISTINCT q.id) AS question_count
             FROM trivial_games tg
             LEFT JOIN trivial_categories tc ON tc.trivial_id = tg.id
             LEFT JOIN game_banks gb ON tc.source_type = 'game' AND gb.game_id = tc.source_id
             LEFT JOIN custom_game_questions cgq ON tc.source_type = 'custom_game'
                    AND cgq.custom_game_id = tc.source_id AND cgq.slide_type = 'question'
             LEFT JOIN questions q ON (
                        q.id = cgq.question_id
                        OR q.bank_id = CASE
                            WHEN tc.source_type = 'game' THEN gb.bank_id
                            WHEN tc.source_type = 'custom_game' THEN NULL
                            ELSE COALESCE(tc.source_id, tc.bank_id)
                        END
                    )
                    AND q.question_type <> 'survey_multiple' AND q.question_type <> 'word_cloud'
             WHERE tg.pin = $1 AND tg.visible_to_presenter = true
             GROUP BY tg.id`
    }
];

router.get('/api/presenter-game-info/:pin', validateParams(schemas.presenterPinParams), async (req, res) => {
    const pin = req.params.pin.toUpperCase();
    try {
        for (const { type, sql } of PRESENTER_GAME_QUERIES) {
            const { rows } = await pool.query(sql, [pin]);
            if (rows.length) {
                return res.json({ pin, name: rows[0].name, type, questionCount: parseInt(rows[0].question_count, 10) });
            }
        }
        return res
            .status(404)
            .json({ error: 'PIN no encontrado o no visible al presentador', code: 'PRESENTER_PIN_NOT_VISIBLE' });
    } catch (err) {
        handleRouteError(err, res);
    }
});

/**
 * GET /api/presenter-game-questions/:pin
 * @deprecated Se hizo para el complemento de PowerPoint (obsoleto); hoy no lo llama nadie.
 * Endpoint PÚBLICO.
 * Devuelve las preguntas (sin respuestas correctas) para pre-popular las diapositivas
 * en modo edición antes de iniciar la presentación.
 */
router.get('/api/presenter-game-questions/:pin', validateParams(schemas.presenterPinParams), async (req, res) => {
    const pin = req.params.pin.toUpperCase();
    try {
        // Juego personalizado — preguntas ordenadas por posición
        const cg = await pool.query(`SELECT id FROM custom_games WHERE pin = $1 AND visible_to_presenter = true`, [
            pin
        ]);
        if (cg.rows.length) {
            const qr = await pool.query(
                `SELECT q.question_text, q.question_type, q.time_limit,
                    json_agg(
                        json_build_object('text', o.option_text, 'optionText', o.option_text)
                        ORDER BY COALESCE(o.order_index, o.id)
                    ) FILTER (WHERE o.id IS NOT NULL) AS options
                 FROM custom_game_questions cgq
                 JOIN questions q ON cgq.question_id = q.id
                 LEFT JOIN options o ON o.question_id = q.id
                 WHERE cgq.custom_game_id = $1
                 GROUP BY cgq.position, q.id, q.question_text, q.question_type, q.time_limit
                 ORDER BY cgq.position`,
                [cg.rows[0].id]
            );
            return res.json({ questions: qr.rows });
        }
        // Banco de preguntas — preguntas ordenadas por id (el orden real se define al iniciar)
        const bk = await pool.query(`SELECT id FROM question_banks WHERE pin = $1 AND visible_to_presenter = true`, [
            pin
        ]);
        if (bk.rows.length) {
            const qr = await pool.query(
                `SELECT q.question_text, q.question_type, q.time_limit,
                    json_agg(
                        json_build_object('text', o.option_text, 'optionText', o.option_text)
                        ORDER BY COALESCE(o.order_index, o.id)
                    ) FILTER (WHERE o.id IS NOT NULL) AS options
                 FROM questions q
                 LEFT JOIN options o ON o.question_id = q.id
                 WHERE q.bank_id = $1
                 GROUP BY q.id, q.question_text, q.question_type, q.time_limit
                 ORDER BY q.id`,
                [bk.rows[0].id]
            );
            return res.json({ questions: qr.rows });
        }
        return res
            .status(404)
            .json({ error: 'PIN no encontrado o no visible al presentador', code: 'PRESENTER_PIN_NOT_VISIBLE' });
    } catch (err) {
        handleRouteError(err, res);
    }
});

module.exports = router;
