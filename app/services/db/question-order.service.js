/**
 * @fileoverview Orden de las preguntas al arrancar una partida: barajadas o en su sitio.
 */

'use strict';

const { pool } = require('../../config/database');
const logger = require('../../config/logger');

/**
 * Lee el ajuste de orden de un banco. Ante un fallo baraja (el valor por defecto): la partida arranca igual.
 * @param {number} bankId - ID del banco
 * @returns {Promise<boolean>} true si sus preguntas se barajan
 */
async function isBankShuffled(bankId) {
    try {
        const { rows } = await pool.query('SELECT shuffle_questions FROM question_banks WHERE id = $1', [bankId]);
        return rows[0]?.shuffle_questions !== false;
    } catch (err) {
        logger.warn('isBankShuffled: error de BD, se barajan las preguntas', { bankId, error: err.message });
        return true;
    }
}

/**
 * Indica si las preguntas de una partida se barajan.
 * @param {string} type - Tipo de juego: 'bank' | 'game' | 'quiz' | 'custom_game'
 * @param {number} id - ID del registro en su tabla
 * @returns {Promise<boolean>} false en los personalizados (su orden es fijo) y en los bancos secuenciales
 */
async function shouldShuffleQuestions(type, id) {
    if (type === 'custom_game') return false;
    return type === 'bank' ? await isBankShuffled(id) : true;
}

module.exports = { shouldShuffleQuestions };
