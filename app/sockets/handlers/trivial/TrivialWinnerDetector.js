'use strict';

/**
 * @fileoverview Trivial — winner detection helper
 *
 * Checks whether any player/team has all tokens filled and, if so,
 * emits `trivial-winner` with ranking and sets state.phase = 'game_over'.
 *
 * Returns true if a winner was found (caller should stop turn logic).
 *
 * Public API:
 *   checkAndEmitWinner({ io, roomId, state, activeGames })
 */

const trivialState = require('../../services/TrivialGameState');
const { buildTrivialRanking } = require('../../services/TrivialEndGameService');
const { finalizeTrivialGame } = require('./TrivialFinalize');
const { activeGames } = require('../../../state/globalState');
const { randomUUID } = require('node:crypto');
const { claimWinner, confirmWinnerClaim, releaseWinnerClaim } = require('./TrivialWinnerClaim');
const logger = require('../../../config/logger');

/** Anuncia al ganador y lanza el cierre en segundo plano. */
async function announceWinner({ io, roomId, state }) {
    const game = activeGames.get(roomId);
    const ranking = buildTrivialRanking(state, game?.scores || {});

    state.phase = 'game_over';
    await trivialState.setTrivialState(roomId, state);

    io.to(roomId + ':presenter').emit('trivial-winner', { ranking });
    io.to(roomId + ':players').emit('trivial-winner', { ranking });

    logger.info('Trivial winner detected', { roomId, teamMode: !!state.teamMode });

    // Finalize in background: send player-final-position + cleanup.
    // Passes teamConfig so sendFinalPositions uses team-mode path for team games.
    const teamConfig = state.teamMode && state.teamConfig ? { ...state.teamConfig, isTeamMode: true } : null;
    finalizeTrivialGame({ io, roomId, ranking, teamConfig }).catch(err =>
        logger.error('TrivialFinalize error', { roomId, error: err.message })
    );
}

/**
 * Detects a winner and emits trivial-winner if found.
 * Mutates state.phase to 'game_over' and persists it to Redis.
 *
 * @param {{ io: Object, roomId: string, state: Object }} params
 * @returns {Promise<boolean>} true if a winner was detected
 */
async function checkAndEmitWinner({ io, roomId, state }) {
    for (const playerData of Object.values(state.players)) {
        const token = state.teamMode ? state.teamTokens[playerData.teamName] : playerData.token;

        if (!trivialState.isAllTokensFilled(token)) continue;
        // Otra ruta ya lo declaró (o lo está anunciando): hay ganador, pero no se anuncia ni se cierra dos veces
        const claimToken = randomUUID();
        if (!(await claimWinner(roomId, claimToken))) return true;

        try {
            await announceWinner({ io, roomId, state });
        } catch (err) {
            await releaseWinnerClaim(roomId, claimToken);
            throw err;
        }
        await confirmWinnerClaim(roomId, claimToken);

        return true;
    }
    return false;
}

module.exports = { checkAndEmitWinner };
