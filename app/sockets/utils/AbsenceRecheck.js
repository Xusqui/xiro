/**
 * @fileoverview Cuando un jugador se desconecta a mitad de pregunta y todos los demás ya han respondido (o
 * responden antes de que se le dé por ausente), nadie más enviará nada que dispare el revelado. Esta
 * comprobación lo hace al acabar el margen de gracia.
 */

'use strict';

const logger = require('../../config/logger');
const { ABSENCE_GRACE_MS, areAllAbsent } = require('./AbsentPlayers');

// Un poco después del margen: a esa hora el jugador ya cuenta como ausente
const RECHECK_DELAY_MS = ABSENCE_GRACE_MS + 250;

/** La nube de palabras y el modo equipos (fuera de Trivial) tienen su propio criterio de cierre. */
function hasOwnClosingRule(game) {
    if (game.isTrivial) return false;
    return Boolean(game.teamMode) || game.questions?.[game.currentIndex]?.question_type === 'word_cloud';
}

async function recheckRoom({ roomId, nickname, activeGames, players, io }) {
    const game = activeGames.get(roomId);
    if (!game?.canAnswer || hasOwnClosingRule(game)) return;
    // Volvió a tiempo: se le sigue esperando
    if (!areAllAbsent([nickname], players, roomId)) return;

    const { revealIfOnlyAbsentPending } = require('./GamePlayerRemover');
    await revealIfOnlyAbsentPending({ roomId, game, players, io });
}

/**
 * Programa la comprobación para cuando acabe el margen de gracia del jugador desconectado.
 * @param {Object} params
 * @param {string} params.roomId - ID de sesión
 * @param {string} params.nickname - Jugador que se ha desconectado
 * @param {Map} params.activeGames - Partidas en memoria
 * @param {Map} params.players - Map global de jugadores
 * @param {Object} params.io - Socket.IO
 * @returns {void}
 */
function scheduleAbsenceRecheck(params) {
    const game = params.activeGames?.get(params.roomId);
    if (!game) return;

    const timer = setTimeout(() => {
        recheckRoom(params).catch(error => {
            logger.warn('No se pudo comprobar el revelado tras una desconexión', {
                roomId: params.roomId,
                error: error.message
            });
        });
    }, RECHECK_DELAY_MS);
    // No retiene el proceso en un apagado ordenado
    timer.unref?.();
}

module.exports = { RECHECK_DELAY_MS, scheduleAbsenceRecheck };
