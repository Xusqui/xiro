/**
 * @fileoverview Juegos destacados por el admin (tabla featured_games, hasta 4 en orden) y recuento de
 * partidas para el ránking «Más jugados». Un juego borrado, oculto o sin PIN pierde el destacado solo
 * (triggers de la migración 20261226000001). Ver docs/FEATURED_GAMES.md.
 */

'use strict';

const { pool } = require('../../config/database');

/**
 * Destacados en el orden del admin.
 * @returns {Promise<{gameKind: string, gameId: number}[]>}
 */
async function listFeaturedRefs() {
    const result = await pool.query('SELECT game_kind, game_id FROM featured_games ORDER BY position');
    return result.rows.map(row => ({ gameKind: row.game_kind, gameId: row.game_id }));
}

/**
 * Partidas por juego, de más a menos (empate: la jugada más recientemente primero). Cuentan las
 * terminadas y los Trivial cerrados con «Terminar» (manual: el Trivial no tiene final fijo). En un
 * banco, mezcla o personalizado, «Terminar» lo corta a medias y no cuenta. Nunca las de prueba.
 * @returns {Promise<{gameKind: string, gameId: number, playCount: number}[]>}
 */
async function listPlayCounts() {
    const result = await pool.query(
        `SELECT game_kind, game_id, COUNT(*)::int AS play_count, MAX(played_at) AS last_played_at
         FROM game_sessions
         WHERE game_id IS NOT NULL AND is_test = FALSE AND reason IN ('completed', 'manual')
           AND (reason = 'completed' OR game_kind = 'trivial')
         GROUP BY game_kind, game_id
         ORDER BY play_count DESC, last_played_at DESC`
    );
    return result.rows.map(row => ({ gameKind: row.game_kind, gameId: row.game_id, playCount: row.play_count }));
}

/**
 * Destacados con nombre y PIN, para el panel de administración.
 * @returns {Promise<{position: number, gameKind: string, gameId: number, name: string, pin: string}[]>}
 */
async function listFeaturedGamesWithNames() {
    const result = await pool.query(
        `SELECT f.position, f.game_kind, f.game_id, listed.name, listed.pin
         FROM featured_games f
         JOIN presenter_listed_games listed ON listed.game_kind = f.game_kind AND listed.game_id = f.game_id
         ORDER BY f.position`
    );
    return result.rows.map(row => ({
        position: row.position,
        gameKind: row.game_kind,
        gameId: row.game_id,
        name: row.name,
        pin: row.pin
    }));
}

function notEligibleError() {
    const error = new Error('Solo se pueden destacar juegos con PIN y visibles para el presentador');
    error.status = 400;
    error.code = 'FEATURED_GAME_NOT_ELIGIBLE';
    return error;
}

async function countListedGames(client, gameKinds, gameIds) {
    const result = await client.query(
        `SELECT COUNT(*)::int AS eligible_count
         FROM unnest($1::text[], $2::int[]) AS wanted(game_kind, game_id)
         WHERE EXISTS (SELECT 1 FROM presenter_listed_games listed
                       WHERE listed.game_kind = wanted.game_kind AND listed.game_id = wanted.game_id)`,
        [gameKinds, gameIds]
    );
    return result.rows[0].eligible_count;
}

async function writeFeaturedRows(client, refs) {
    // SHARE ROW EXCLUSIVE: dos guardados a la vez se ponen en fila en vez de chocar en la posición
    await client.query('LOCK TABLE featured_games IN SHARE ROW EXCLUSIVE MODE');
    await client.query('DELETE FROM featured_games');
    if (refs.length === 0) return;
    const gameKinds = refs.map(ref => ref.gameKind);
    const gameIds = refs.map(ref => ref.gameId);
    if ((await countListedGames(client, gameKinds, gameIds)) !== refs.length) throw notEligibleError();
    await client.query(
        `INSERT INTO featured_games (position, game_kind, game_id)
         SELECT * FROM unnest($1::smallint[], $2::text[], $3::int[])`,
        [refs.map((ref, index) => index + 1), gameKinds, gameIds]
    );
}

/**
 * Sustituye la lista entera de destacados (añadir, quitar y reordenar son la misma operación).
 * @param {{gameKind: string, gameId: number}[]} refs - Hasta 4, sin repetidos (validado en la ruta)
 * @returns {Promise<void>}
 * @throws {Error} 400 FEATURED_GAME_NOT_ELIGIBLE si algún juego no existe, está oculto o no tiene PIN
 */
async function replaceFeaturedGames(refs) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await writeFeaturedRows(client, refs);
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

module.exports = { listFeaturedRefs, listPlayCounts, listFeaturedGamesWithNames, replaceFeaturedGames };
