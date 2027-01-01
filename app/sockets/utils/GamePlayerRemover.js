/**
 * @fileoverview Utility para remover jugadores del juego activo cuando se desconectan
 */

const logger = require('../../config/logger');
const { checkAllPlayersAnswered } = require('./IndividualModeHelper');
const { clearTimer } = require('./TimerManager');
const { revealAnswer, endGameIfLastQuestion } = require('./GameEndManager');
const { removeExpectedPlayer, acquireRevealLock } = require('./AtomicAnswerCounter');
const { isOnlyWaitingForAbsent } = require('./PendingAnswers');
const { checkAllTrivialPlayersAnswered } = require('../handlers/trivial/TrivialAnswerGuard');

/**
 * Trivial: si al irse el jugador ya han respondido todos los que quedan, revelar
 * (mismo criterio que handleTrivialAutoReveal al recibir una respuesta).
 */
async function revealTrivialIfAllAnswered({ roomId, game, players, io }) {
    const allAnswered = await checkAllTrivialPlayersAnswered(game, io, players);
    if (!allAnswered) return;

    logger.info('Trivial: todos los jugadores restantes respondieron - revelando', {
        roomId,
        questionIndex: game.currentIndex
    });
    clearTimer(roomId);
    await revealAnswer({ roomId, game, io, timeExpired: false });
}

async function updateProgressAfterRemoval({ roomId, nickname, game, players, io }) {
    try {
        const progress = await removeExpectedPlayer({ roomId, nickname });
        logger.debug('Expected counter updated after player removal', {
            roomId,
            nickname,
            expectedCount: progress.expectedCount,
            answeredCount: progress.answeredCount,
            allAnswered: progress.allAnswered
        });
        return progress.allAnswered;
    } catch (err) {
        logger.warn('Failed to update expected counter after player removal', {
            roomId,
            nickname,
            error: err.message
        });
        return checkAllPlayersAnswered(game, players, io, game.currentIndex);
    }
}

async function revealAfterRemoval({ roomId, game, io }) {
    logger.info('Todos los jugadores restantes respondieron - revelando resultados', {
        roomId,
        questionIndex: game.currentIndex
    });

    // Cancelar timer actual si existe
    clearTimer(roomId);

    const revealLockAcquired = await acquireRevealLock({ roomId, questionIndex: game.currentIndex });
    if (!revealLockAcquired) {
        logger.debug('Reveal lock not acquired after player removal', { roomId, questionIndex: game.currentIndex });
        return;
    }

    await revealAnswer({ roomId, game, io, timeExpired: false });
    await endGameIfLastQuestion({ game, roomId, io });
}

/**
 * Revela la pregunta en curso si solo faltan por responder jugadores ausentes. El ausente sigue en la partida:
 * si vuelve, se le espera otra vez.
 * @param {Object} params
 * @param {string} params.roomId - ID de la sala
 * @param {Object} params.game - Partida en memoria
 * @param {Map} params.players - Map global de players
 * @param {Object} params.io - Socket.IO server instance
 * @returns {Promise<void>}
 */
async function revealIfOnlyAbsentPending({ roomId, game, players, io }) {
    if (game.isTrivial) {
        await revealTrivialIfAllAnswered({ roomId, game, players, io });
        return;
    }
    if (await isOnlyWaitingForAbsent({ roomId, game, players })) {
        await revealAfterRemoval({ roomId, game, io });
    }
}

/**
 * Remueve un jugador del juego activo y verifica si corresponde revelar
 * @param {Object} params
 * @param {string} params.roomId - ID de la sala
 * @param {string} params.nickname - Nickname del jugador
 * @param {Map} params.activeGames - Map de juegos activos
 * @param {Map} params.players - Map global de players
 * @param {Object} params.io - Socket.IO server instance
 * @returns {boolean} true si se removió el jugador del juego
 */
async function removePlayerFromActiveGame({ roomId, nickname, activeGames, players, io }) {
    const game = activeGames.get(roomId);

    if (!game || !game.players) {
        return false;
    }

    // Remover jugador del array de jugadores del juego
    const playerIndex = game.players.indexOf(nickname);
    if (playerIndex === -1) {
        return false;
    }

    game.players.splice(playerIndex, 1);
    logger.debug(`Jugador removido del juego activo. Jugadores restantes: ${game.players.length}`);

    // Si el juego está en progreso (canAnswer = true), verificar si los demás ya respondieron.
    // Trivial usa su propio registro de respuestas por epoch (TrivialAnswerGuard).
    if (game.canAnswer && game.isTrivial) {
        await revealTrivialIfAllAnswered({ roomId, game, players, io });
        return true;
    }

    if (game.canAnswer && game.currentIndex !== undefined && !game.isTrivial) {
        const allAnswered = await updateProgressAfterRemoval({ roomId, nickname, game, players, io });
        if (allAnswered) {
            await revealAfterRemoval({ roomId, game, io });
        }
    }

    return true;
}

module.exports = {
    removePlayerFromActiveGame,
    revealIfOnlyAbsentPending
};
