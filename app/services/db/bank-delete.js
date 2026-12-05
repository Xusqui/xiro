/**
 * @fileoverview Piezas del borrado de un banco de preguntas. El borrado se niega si alguna mezcla
 * (game_banks) o algún juego personalizado (custom_game_questions, cuya FK es ON DELETE CASCADE)
 * usa el banco: borrarlo vaciaría esos juegos sin aviso.
 * @module services/db/bank-delete
 */

const logger = require('../../config/logger');

/** Juegos que se nombran en el error; el resto solo se cuenta («y N más»). */
const MAX_LISTED_GAMES = 5;

const GAME_TYPE_LABELS = Object.freeze({ mix: 'Mezcla de preguntas', custom: 'Juego personalizado' });

/**
 * Mezclas y juegos personalizados que usan el banco, mezclas primero.
 * @param {Object} client - Cliente pg dentro de la transacción
 * @param {number|string} bankId - ID del banco
 * @returns {Promise<Array<{ type: 'mix'|'custom', id: number, name: string }>>}
 */
async function findBankDeleteDependencies(client, bankId) {
    const { rows } = await client.query(
        `SELECT 'mix' AS type, g.id, g.name
         FROM game_banks gb
         JOIN games g ON g.id = gb.game_id
         WHERE gb.bank_id = $1
         UNION ALL
         SELECT DISTINCT 'custom' AS type, cg.id, cg.name
         FROM questions q
         JOIN custom_game_questions cgq ON cgq.question_id = q.id
         JOIN custom_games cg ON cg.id = cgq.custom_game_id
         WHERE q.bank_id = $1
         ORDER BY type DESC, name, id`,
        [bankId]
    );
    return rows;
}

/**
 * Resultado de negocio «banco en uso». `error` va en español para clientes sin traducción;
 * `params` lleva los primeros juegos y el total para que el admin traduzca la lista.
 * @param {Array<{ type: string, name: string }>} dependencies - Juegos que usan el banco (al menos uno)
 * @returns {{ success: false, error: string, code: string, params: { games: Array<{ type: string, name: string }>, total: number } }}
 */
function bankInUseError(dependencies) {
    const games = dependencies.slice(0, MAX_LISTED_GAMES).map(({ type, name }) => ({ type, name }));
    const labels = games.map(({ type, name }) => `${GAME_TYPE_LABELS[type]} «${name}»`).join(', ');
    const hidden = dependencies.length - games.length;
    const more = hidden > 0 ? ` y ${hidden} más` : '';
    return {
        success: false,
        error: `No se puede eliminar un banco que está siendo usado en un juego. Juegos afectados: ${labels}${more}.`,
        code: 'BANK_IN_USE',
        params: { games, total: dependencies.length }
    };
}

/**
 * Deshace la transacción sin tapar el error que la abortó: si el ROLLBACK también falla
 * (p. ej. conexión perdida), solo se registra y el llamante relanza el error original.
 * @param {Object} client - Cliente pg
 * @returns {Promise<void>}
 */
async function rollbackKeepingError(client) {
    try {
        await client.query('ROLLBACK');
    } catch (rollbackError) {
        logger.warn('bank-delete: falló el rollback del borrado del banco', { error: rollbackError.message });
    }
}

module.exports = { findBankDeleteDependencies, bankInUseError, rollbackKeepingError };
