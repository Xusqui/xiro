const EndGameUseCase = require('../../application/use-cases/EndGameUseCase');
const { RedisSyncBus } = require('../sync/RedisSyncBus');
const logger = require('../../config/logger');

const syncBus = RedisSyncBus.getInstance();
/**
 * Check if game should end after current question
 * @param {Object} game - Game state
 * @returns {boolean} True if this was the last question
 */
function isLastQuestion(game) {
    if (!game || !game.questions) return false;
    return game.currentIndex >= game.questions.length - 1;
}

/**
 * End game automatically using EndGameUseCase
 * @param {Object} params - End game parameters
 * @returns {Promise<boolean>} Success status
 */
async function endGameAutomatically({
    game,
    roomId,
    io,
    teamConfigs,
    activeGames,
    players,
    socketToPlayer,
    lobbyPlayers,
    clearGameTimer
}) {
    if (!game) return false;

    logger.info(`Finalizando juego automáticamente: ${roomId}`);

    // Usar EndGameUseCase para finalizar
    const useCase = new EndGameUseCase({
        activeGames,
        teamConfigs,
        io,
        players,
        socketToPlayer,
        lobbyPlayers,
        clearGameTimer,
        syncBus
    });

    const result = await useCase.execute({
        roomId,
        reason: 'completed'
    });

    if (result.success) {
        logger.info(`Juego ${roomId} finalizado exitosamente`);
    } else {
        logger.error(`Error finalizando juego ${roomId}:`, result.error);
    }

    return result.success;
}

/**
 * Finaliza la partida automáticamente si la pregunta recién revelada era la
 * última, evitando que partidas (no-trivial) que terminan porque todos
 * respondieron queden colgadas en activeGames a la espera de un clic manual
 * del presentador en "Ver Ránking".
 * @param {Object} params
 * @param {Object} params.game - Estado de la partida
 * @param {string} params.roomId - ID de la sala
 * @param {Object} params.io - Instancia de Socket.IO
 * @returns {Promise<boolean>} true si se finalizó la partida
 */
function endGameIfLastQuestion({ game: _game, roomId: _roomId, io: _io } = {}) {
    // DESACTIVADO intencionalmente (Fix):
    // No finalizar la partida automáticamente tras revelar la última pregunta.
    // El presentador debe tener tiempo de ver los resultados de la última pregunta,
    // explicarlos y pulsar manualmente el botón "Ver Ránking" para desencadenar EndGameUseCase.
    return Promise.resolve(false);
}


module.exports = { isLastQuestion, endGameAutomatically, endGameIfLastQuestion };
