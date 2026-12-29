/**
 * @fileoverview Guardado de una partida que se corta antes de terminar: el presentador la abandona o no vuelve
 * a conectarse. Hace lo mismo que el fin de partida (respuestas y puntuaciones de todos los workers, preguntas,
 * ranking) para que el visor de resultados muestre lo jugado. Antes se guardaba solo lo que había en la memoria
 * del worker del presentador, y encima de la fila del autoguardado: en Standalone, donde el jugador va por otro
 * socket (a menudo otro worker), la partida quedaba sin ninguna respuesta.
 */

const { getRedisClient } = require('../../config/redis');
const SessionStore = require('../../services/SessionStore');
const { saveGameSession } = require('../../services/db/game-session.service');
const trivialGameState = require('../services/TrivialGameState');
const { buildTrivialSavedRanking, buildTrivialQuestionsSnapshot } = require('../services/TrivialEndGameService');
const { calculateFinalRanking } = require('./RankingCalculator');
const { appendListenerStandings } = require('../../domain/services/ListenerStandings');
const { buildQuestionsSnapshot, mergeRedisPlayerAnswers, mergeCanonicalScores } = require('./SessionSnapshot');
const logger = require('../../config/logger');

/** Lee de Redis lo que otros workers saben de la partida. Si Redis falla, devuelve vacío. */
async function loadSharedState(roomId) {
    try {
        const redis = await getRedisClient();
        const [answers, scores, startedAt, stored] = await Promise.all([
            redis.hGetAll(`game:playeranswers:${roomId}`),
            redis.hGetAll(`game:scores:${roomId}`),
            redis.get(`game:started:${roomId}`),
            SessionStore.load(roomId)
        ]);
        return { answers, scores, startedAt: startedAt ? Number(startedAt) : null, dbId: stored?.dbSessionId };
    } catch (err) {
        logger.warn('AbortedSessionSave: no se pudo leer Redis; se guarda lo que hay en memoria', {
            roomId,
            error: err.message
        });
        return {};
    }
}

/** Ranking para guardar y resumen de preguntas: Trivial ordena por cuñas y resume categorías en vez de preguntas. */
async function buildRankingAndQuestions(roomId, game, scores, teamConfig) {
    if (!game.isTrivial) {
        return {
            // Los equipos «Oyente» se guardan aparte, después del ránking y sin posición
            ranking: appendListenerStandings(calculateFinalRanking({ ...game, scores }, teamConfig), teamConfig, scores),
            questionsSnapshot: buildQuestionsSnapshot(game)
        };
    }
    const state = await trivialGameState.getTrivialState(roomId);
    if (!state) return { ranking: [], questionsSnapshot: [] };
    return { ranking: buildTrivialSavedRanking(state, scores), questionsSnapshot: buildTrivialQuestionsSnapshot(state) };
}

function countPlayers(game, scores) {
    return Array.isArray(game.players) && game.players.length > 0
        ? game.players.length
        : Object.keys(scores).length;
}

/**
 * Guarda como 'aborted' una partida empezada que no llegó al final. Actualiza la fila del autoguardado si existe.
 * No lanza: saveGameSession registra sus propios fallos.
 * @param {Object} params
 * @param {string} params.roomId - ID de sesión (PIN-XXXX)
 * @param {Object} [params.game] - Partida activa; sin ella, o ya terminada, no se guarda nada
 * @param {Object} [params.teamConfig] - Configuración de equipos de la sala
 * @returns {Promise<number|null>} id de game_sessions, o null si no se guardó
 */
async function saveAbortedSession({ roomId, game, teamConfig }) {
    if (!game || game.ended) return null;

    const shared = await loadSharedState(roomId);
    const playerAnswers = { ...(game.playerAnswers || {}) };
    mergeRedisPlayerAnswers(playerAnswers, shared.answers, roomId);
    const scores = mergeCanonicalScores(game.scores, shared.scores);
    const { ranking, questionsSnapshot } = await buildRankingAndQuestions(roomId, game, scores, teamConfig);
    const startedAt = shared.startedAt || game.gameStartTime || null;

    return saveGameSession({
        pin: game.roomId || game.pin || roomId,
        sessionId: roomId,
        dbId: game.dbSessionId || shared.dbId || null,
        gameType: game.isTrivial ? 'trivial' : game.gameType || null,
        startedAt,
        durationMs: startedAt ? Date.now() - startedAt : null,
        playerCount: countPlayers(game, scores),
        questionCount: game.isTrivial ? Object.keys(playerAnswers).length : game.questions?.length || 0,
        reason: 'aborted',
        finalRanking: ranking,
        questionsSnapshot,
        playerAnswers
    });
}

module.exports = { saveAbortedSession };
