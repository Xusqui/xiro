/**
 * @fileoverview Answer Stats Store - Conteo de respuestas por pregunta en Redis
 * @module services/AnswerStatsStore
 */

const { getRedisClient } = require('../config/redis');
const logger = require('../config/logger');

/**
 * Recuento de respuestas por opción de cada pregunta en Redis (`answerstats:<sesión>:<pregunta>`, TTL 6 h), compartido
 * entre workers.
 */
class AnswerStatsStore {
    constructor() {
        this.keyPrefix = 'answerstats:';
        this.defaultTTL = 6 * 60 * 60; // 6 horas en segundos
    }

    _getKey(sessionId, questionIndex) {
        return `${this.keyPrefix}${sessionId}:${questionIndex}`;
    }

    async increment(sessionId, questionIndex, answerIndex, ttl = this.defaultTTL) {
        try {
            const client = await getRedisClient();
            const key = this._getKey(sessionId, questionIndex);
            // Pipeline increment and TTL using MULTI/EXEC
            await client.multi().hIncrBy(key, String(answerIndex), 1).expire(key, ttl).exec();
            return true;
        } catch (error) {
            logger.warn('Failed to increment answer stats', {
                sessionId,
                questionIndex,
                answerIndex,
                error: error.message
            });
            return false;
        }
    }

    /**
     * Recuento de una pregunta, sin respaldo: lanza si Redis falla (lo usa quien no puede decidir con un
     * recuento vacío, como los juegos con decisiones).
     * @param {string} sessionId - ID de sesión
     * @param {string|number} questionIndex - Pregunta (o `<pregunta>:sm`)
     * @returns {Promise<Object<string, number>>} Votos por campo
     * @throws {Error} Si falla Redis
     */
    async getStatsOrThrow(sessionId, questionIndex) {
        const client = await getRedisClient();
        const raw = await client.hGetAll(this._getKey(sessionId, questionIndex));
        const stats = {};
        Object.keys(raw || {}).forEach(k => {
            const count = Number(raw[k]);
            if (Number.isFinite(count)) {
                stats[k] = count;
            }
        });
        return stats;
    }

    async getStats(sessionId, questionIndex) {
        try {
            return await this.getStatsOrThrow(sessionId, questionIndex);
        } catch (error) {
            logger.warn('Failed to get answer stats', {
                sessionId,
                questionIndex,
                error: error.message
            });
            return {};
        }
    }

    /**
     * Lectura que separa «sin votos» de «sin recuento»: getStats devuelve {} en los dos casos. Un juego con
     * decisiones no puede tomar un fallo de Redis por una votación sin votos (fijaría el camino).
     * @param {string} sessionId - ID de sesión
     * @param {number|string} questionIndex - Posición o clave de la pregunta (QuestionSlot, `<índice>:sm`…)
     * @returns {Promise<{status: 'votes'|'empty'|'unavailable', stats: Object|null}>}
     */
    async readStats(sessionId, questionIndex) {
        try {
            const stats = await this.getStatsOrThrow(sessionId, questionIndex);
            return { status: Object.keys(stats).length > 0 ? 'votes' : 'empty', stats };
        } catch (error) {
            logger.warn('Answer stats unavailable', { sessionId, questionIndex, error: error.message });
            return { status: 'unavailable', stats: null };
        }
    }

    async clearQuestion(sessionId, questionIndex) {
        try {
            const client = await getRedisClient();
            const key = this._getKey(sessionId, questionIndex);
            await client.del(key);
            return true;
        } catch (error) {
            logger.warn('Failed to clear answer stats', {
                sessionId,
                questionIndex,
                error: error.message
            });
            return false;
        }
    }
}

module.exports = new AnswerStatsStore();
module.exports.AnswerStatsStore = AnswerStatsStore;
