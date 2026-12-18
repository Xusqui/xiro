/**
 * @fileoverview Decisión de una encuesta de un juego con decisiones. Sale siempre del recuento de Redis con la
 * pregunta ya cerrada (los votos ya no cambian, ver DecisionVoteStore) y solo vale si Redis la guarda: nunca
 * se publica una decisión solo local, que podría no coincidir con la de otro worker. Si algo falla no hay
 * decisión y el siguiente avance la vuelve a calcular (recoverDecision).
 */

'use strict';

const logger = require('../../config/logger');
const { getRedisClient } = require('../../config/redis');
const answerStatsStore = require('../../services/AnswerStatsStore');
const { resolveBallot } = require('../../domain/services/DecisionPathPolicy');
const { ballotFor } = require('../../domain/services/DecisionPathEngine');
const { questionClosedKey } = require('./QuestionClosure');
const decisionStore = require('./DecisionStore');

/**
 * Votos por opción mostrada de la pregunta, leídos de Redis.
 * @param {string} roomId - ID de sesión
 * @param {number} index - Posición en el camino
 * @param {Object} question - Pregunta del paso (sus opciones)
 * @returns {Promise<number[]>}
 * @throws {Error} Si falla Redis
 */
async function loadClosedCounts(roomId, index, question) {
    const statsSlot = question?.question_type === 'survey_multiple' ? `${index}:sm` : index;
    const stats = await answerStatsStore.getStatsOrThrow(roomId, statsSlot);
    return (question?.options || []).map((_, option) => Number(stats[option]) || 0);
}

/**
 * Decisión de un paso con su pregunta ya cerrada: la calcula con el recuento de Redis y la guarda (manda la
 * primera que se guardó).
 * @param {{game: Object, roomId: string, index: number}} params
 * @param {{storeDecision: Function}} [deps] - Almacén de decisiones (Redis por defecto)
 * @returns {Promise<Object|null>} null si el paso no vota o si Redis no da recuento o no la guarda
 */
async function resolveClosedDecision({ game, roomId, index }, deps = decisionStore) {
    const step = game.decisionPath[index];
    if (!ballotFor(game.decisionTree, step, [])) return null;
    let counts;
    try {
        counts = await loadClosedCounts(roomId, index, game.questions[index]);
    } catch (error) {
        logger.warn('Decisión sin recuento de Redis', { roomId, index, error: error.message });
        return null;
    }
    const ballot = ballotFor(game.decisionTree, step, counts);
    // Los votos de cada opción (índice original) viajan con la decisión: el informe saca de ellos el porcentaje
    const votes = ballot.map(entry => ({ option: entry.option, votes: entry.votes }));
    const decision = { ...resolveBallot({ round: step.round, ballot }), votes };
    return deps.storeDecision(roomId, index, decision, game.gameStartTime);
}

/**
 * Recalcula la decisión que falta (el revelado no la pudo guardar), solo si la pregunta ya está cerrada en
 * Redis: con ella abierta los votos aún pueden cambiar.
 * @param {Object} game - Partida
 * @param {string} roomId - ID de sesión
 * @param {number} index - Posición en el camino
 * @param {{storeDecision: Function}} [deps]
 * @returns {Promise<Object|null>}
 */
async function recoverDecision(game, roomId, index, deps = decisionStore) {
    try {
        const redis = await getRedisClient();
        if (Number(await redis.exists(questionClosedKey(roomId, index))) !== 1) return null;
    } catch (error) {
        logger.warn('Decisión sin recalcular: Redis no responde', { roomId, index, error: error.message });
        return null;
    }
    return resolveClosedDecision({ game, roomId, index }, deps);
}

module.exports = { loadClosedCounts, resolveClosedDecision, recoverDecision };
