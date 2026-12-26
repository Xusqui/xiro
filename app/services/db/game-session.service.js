/**
 * @fileoverview Game Session Service - Persiste resultados de partidas finalizadas
 * @module services/db/game-session.service
 *
 * Cada partida que termina (completed o abandoned) se guarda aquí.
 * Sirve de base para la exportación CSV y el futuro historial de partidas.
 */

const { persistOnce } = require('./session-row-id');
const { pool } = require('../../config/database');
const logger = require('../../config/logger');
const { resolveSessionLogsForSave, expireFinishedSessionLogs } = require('../game-logs.service');
const { validatePinInDatabase } = require('./pin.service');

function isMissingSessionLogsColumnError(error) {
    if (!error) return false;
    const message = String(error.message || '');
    return error.code === '42703' && /session_logs/i.test(message);
}

/**
 * Determina si una partida es de test (no debe contar como real).
 * Formatos de session ID: 6 dígitos numéricos, TRIVIA-NNNN (trivial),
 * o GAMENAME-NNNN (custom/mix). Para GAMENAME-NNNN, el PIN base (antes del
 * guion) debe existir en alguna tabla de juego real.
 * @param {string} pin
 * @returns {Promise<boolean>}
 */
async function detectIsTestSession(pin) {
    const pinStr = String(pin).toUpperCase();
    if (/^\d{6}$/.test(pinStr) || /^TRIVIA-\d+$/i.test(pinStr)) {
        return false;
    }
    // Si la BD falla, validatePinInDatabase devuelve valid=false y la partida cuenta como test.
    const { valid } = await validatePinInDatabase(pinStr.split('-')[0]);
    return !valid;
}

/** Si el autoguardado no tocó la fila (ya estaba cerrada), la sesión sigue siendo la misma: su id. */
function keepIdWhenAutoSaveSkipped(result, insertParams, dbId) {
    const isAutoSave = insertParams[6] === 'auto-saved';
    if (!isAutoSave || result.rows.length > 0) return result;
    return pool.query(
        `SELECT id FROM game_sessions WHERE id = $1 AND reason <> 'auto-saved'`,
        [dbId]
    );
}

/** Id del tablero de un Trivial (su ID de sesión, TRIVIA-NNNN, no lo lleva); null si no es válido. */
function toTrivialGameId(value) {
    const trivialGameId = Number(value);
    return Number.isInteger(trivialGameId) && trivialGameId > 0 ? trivialGameId : null;
}

/**
 * Fila nueva con el juego jugado (game_kind/game_id), para el ránking «Más jugados»: sobrevive a un
 * cambio de PIN. El PIN guardado es el ID de sesión (KYOTO-8017): session_game_ref le quita el sufijo y
 * busca el juego. Un Trivial llega con el id de su tablero ($13).
 * @param {Array} insertParams - Los 12 valores de la fila, el PIN primero
 * @param {number|null} trivialGameId
 * @returns {Promise<Object>} resultado de pool.query
 */
function insertGameSessionRow(insertParams, trivialGameId) {
    return pool.query(
        `INSERT INTO game_sessions
            (pin, game_type, duration_ms, started_at, player_count, question_count, reason, final_ranking, questions_snapshot, player_answers, session_logs, is_test, game_kind, game_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
            CASE WHEN $13::int IS NULL THEN (SELECT game_kind FROM session_game_ref($1::varchar)) ELSE 'trivial' END,
            COALESCE($13::int, (SELECT game_id FROM session_game_ref($1::varchar))))
         RETURNING id`,
        [...insertParams, trivialGameId]
    );
}

/**
 * Inserta o actualiza la fila de game_sessions, con fallback si la columna session_logs
 * no existe todavía (migración pendiente).
 * @param {Array} insertParams
 * @param {string} pin
 * @param {number} [dbId] - Si se proporciona, realiza un UPDATE en lugar de INSERT
 * @param {number|null} [trivialGameId] - Tablero de un Trivial (ver insertGameSessionRow)
 * @returns {Promise<Object>} resultado de pool.query
 */
async function persistGameSessionRow(insertParams, pin, dbId = null, trivialGameId = null) {
    try {
        if (dbId) {
            // Es un update. insertParams tiene 12 elementos.
            // (pin, game_type, duration_ms, started_at, player_count, question_count, reason, final_ranking, questions_snapshot, player_answers, session_logs, is_test)
            const result = await pool.query(
                `UPDATE game_sessions
                 SET pin = $1, game_type = $2, duration_ms = $3, started_at = $4, player_count = $5, question_count = $6, reason = $7, final_ranking = $8, questions_snapshot = $9, player_answers = $10, session_logs = $11, is_test = $12, played_at = NOW(),
                     -- Filas autoguardadas antes de la migración 20261226000002: el juego, si aún falta
                     game_kind = COALESCE(game_kind, (SELECT game_kind FROM session_game_ref($1::varchar))),
                     game_id = COALESCE(game_id, (SELECT game_id FROM session_game_ref($1::varchar)))
                 WHERE id = $13
                   -- Un autoguardado tardío ($7 = reason) no pisa una fila ya cerrada
                   AND ($7 <> 'auto-saved' OR reason = 'auto-saved')
                 RETURNING id`,
                [...insertParams, dbId]
            );
            return keepIdWhenAutoSaveSkipped(result, insertParams, dbId);
        }

        return await insertGameSessionRow(insertParams, trivialGameId);
    } catch (insertError) {
        if (!isMissingSessionLogsColumnError(insertError)) {
            throw insertError;
        }

        logger.warn('game_sessions.session_logs column missing; saving session without persisted logs', {
            pin,
            recommendation: 'Run pending migrations to enable session log persistence'
        });

        const fallbackParams = insertParams.slice(0, 10).concat(insertParams[11]); // quita session_logs

        if (dbId) {
            const result = await pool.query(
                `UPDATE game_sessions
                 SET pin = $1, game_type = $2, duration_ms = $3, started_at = $4, player_count = $5, question_count = $6, reason = $7, final_ranking = $8, questions_snapshot = $9, player_answers = $10, is_test = $11, played_at = NOW()
                 WHERE id = $12
                   AND ($7 <> 'auto-saved' OR reason = 'auto-saved')
                 RETURNING id`,
                [...fallbackParams, dbId]
            );
            return keepIdWhenAutoSaveSkipped(result, insertParams, dbId);
        }

        return pool.query(
            `INSERT INTO game_sessions
                (pin, game_type, duration_ms, started_at, player_count, question_count, reason, final_ranking, questions_snapshot, player_answers, is_test)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             RETURNING id`,
            fallbackParams
        );
    }
}

function buildSessionInsertParams(session) {
    return [
        String(session.pin).toUpperCase(),
        session.gameType || null,
        session.durationMs || null,
        session.startedAt ? new Date(session.startedAt).toISOString() : null,
        session.playerCount || 0,
        session.questionCount || 0,
        session.reason,
        JSON.stringify(session.finalRanking || []),
        JSON.stringify(session.questionsSnapshot || []),
        JSON.stringify(session.playerAnswers || {}),
        JSON.stringify(session.persistedSessionLogs || []),
        session.isTest
    ];
}

/**
 * Guarda o actualiza el resultado de una partida.
 * Llamado desde EndGameUseCase o procesos de autoguardado.
 * No lanza — los errores se loguean pero no interrumpen el flujo.
 *
 * @param {Object} params
 * @param {string}  params.pin
 * @param {string}  [params.sessionId]
 * @param {number}  [params.dbId]           - ID interno de postgres (para hacer UPDATE)
 * @param {string}  [params.gameType]
 * @param {number}  [params.durationMs]
 * @param {number}  [params.startedAt]      - epoch ms when the game started (Date.now() at start-game)
 * @param {number}  params.playerCount
 * @param {number}  params.questionCount
 * @param {string}  [params.reason='completed']
 * @param {Array}   params.finalRanking     - [{name, pts, ...}]
 * @param {Array}   params.questionsSnapshot - [{question_text, correct_answer, question_type}]
 * @param {number}  [params.trivialGameId]  - Id del tablero en una partida de Trivial (ránking)
 * @returns {Promise<number|null>} ID insertado/actualizado, o null si falló
 */
async function saveGameSession(params) {
    const { pin, sessionId, playerCount, sessionLogs, reason = 'completed' } = params;
    const isTest = await detectIsTestSession(pin);
    try {
        const logSessionId = sessionId || String(pin).toUpperCase();
        const persistedSessionLogs = await resolveSessionLogsForSave({ sessionId: logSessionId, sessionLogs });
        const insertParams = buildSessionInsertParams({ ...params, reason, persistedSessionLogs, isTest });

        const trivialGameId = toTrivialGameId(params.trivialGameId);
        const result = await persistOnce(params, id => persistGameSessionRow(insertParams, pin, id, trivialGameId));

        const id = result.rows[0].id;
        if (reason === 'auto-saved') return id;
        // Only now, with the final row stored: if the write had failed, the log keeps its 6 h for a retry
        const isLogReadFromRedis = !(Array.isArray(sessionLogs) && sessionLogs.length > 0);
        if (isLogReadFromRedis) await expireFinishedSessionLogs(logSessionId);
        logger.info('Game session saved', {
            id,
            pin,
            reason,
            playerCount,
            isTest,
            sessionLogCount: persistedSessionLogs.length
        });
        return id;
    } catch (error) {
        logger.error('Failed to save game session', { pin, error: error.message });
        return null;
    }
}

/**
 * Devuelve la sesión más reciente para un PIN dado.
 * @param {string} pin
 * @returns {Promise<Object|null>}
 */
async function getLastGameSessionByPin(pin) {
    try {
        const result = await pool.query(
            `SELECT * FROM game_sessions
             WHERE pin = $1
             ORDER BY played_at DESC
             LIMIT 1`,
            [String(pin).toUpperCase()]
        );
        return result.rows[0] || null;
    } catch (error) {
        logger.error('Failed to get game session', { pin, error: error.message });
        return null;
    }
}

/**
 * Devuelve una sesión por ID.
 * @param {number} id
 * @returns {Promise<Object|null>}
 */
async function getGameSessionById(id) {
    try {
        const result = await pool.query('SELECT * FROM game_sessions WHERE id = $1', [id]);
        return result.rows[0] || null;
    } catch (error) {
        logger.error('Failed to get game session by id', { id, error: error.message });
        return null;
    }
}

/**
 * Lista las N sesiones más recientes (para futura vista de historial).
 * @param {number} [limit=50]
 * @param {boolean} [includeTests=false]
 * @returns {Promise<Array>}
 */
async function listRecentGameSessions(limit = 50, includeTests = false) {
    try {
        const result = await pool.query(
            `SELECT id, pin, share_token, game_type, played_at, started_at,
                    COALESCE(
                        duration_ms,
                        CASE WHEN started_at IS NOT NULL
                             THEN EXTRACT(EPOCH FROM (played_at - started_at))::BIGINT * 1000
                        END
                    ) AS duration_ms,
                    player_count, question_count, reason, is_test
             FROM game_sessions
             WHERE ($1 OR is_test = FALSE)
             ORDER BY played_at DESC
             LIMIT $2`,
            [includeTests, limit]
        );
        return result.rows;
    } catch (error) {
        logger.error('Failed to list game sessions', { error: error.message });
        return [];
    }
}

/**
 * Borra todas las sesiones jugadas.
 * @returns {Promise<number>} Filas borradas
 * @throws {Error} Si falla la consulta
 */
async function deleteAllGameSessions() {
    const result = await pool.query('DELETE FROM game_sessions');
    logger.info('All game sessions deleted', { count: result.rowCount });
    return result.rowCount;
}

/**
 * Borra una sesión jugada.
 * @param {number} id - ID de la sesión
 * @returns {Promise<boolean>} true si existía
 * @throws {Error} Si falla la consulta
 */
async function deleteGameSessionById(id) {
    const result = await pool.query('DELETE FROM game_sessions WHERE id = $1', [id]);
    logger.info('Game session deleted', { id, found: result.rowCount > 0 });
    return result.rowCount > 0;
}

/**
 * Borra múltiples sesiones por array de IDs.
 * @param {number[]} ids
 * @returns {Promise<number>} número de filas borradas
 */
async function deleteGameSessionsByIds(ids) {
    if (!ids || ids.length === 0) return 0;
    const result = await pool.query('DELETE FROM game_sessions WHERE id = ANY($1::int[])', [ids]);
    logger.info('Game sessions batch deleted', { count: result.rowCount, ids });
    return result.rowCount;
}

/**
 * Devuelve una sesión por share_token (UUID público).
 * @param {string} shareToken
 * @returns {Promise<Object|null>}
 */
async function getGameSessionByShareToken(shareToken) {
    try {
        const result = await pool.query('SELECT * FROM game_sessions WHERE share_token = $1', [shareToken]);
        return result.rows[0] || null;
    } catch (error) {
        logger.error('Failed to get game session by share_token', { shareToken, error: error.message });
        return null;
    }
}

module.exports = {
    saveGameSession,
    getLastGameSessionByPin,
    getGameSessionById,
    getGameSessionByShareToken,
    listRecentGameSessions,
    deleteAllGameSessions,
    deleteGameSessionById,
    deleteGameSessionsByIds
};
