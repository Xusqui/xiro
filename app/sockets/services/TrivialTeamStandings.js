'use strict';

/**
 * @fileoverview Filas de equipo del Trivial: insignias, media de puntos y miembros.
 *
 * Las usan el ránking final (equipos que compiten, TrivialEndGameService) y las filas de los
 * equipos «Oyente» que se guardan aparte en los resultados (sin posición, con sus insignias).
 */

const { listenerTeams } = require('../../public/js/core/listener-teams');

/**
 * Insignias (casillas rellenas) de una ficha.
 * @param {Array<boolean>} token
 * @returns {number}
 */
function countWedges(token) {
    if (!Array.isArray(token)) return 0;
    return token.filter(Boolean).length;
}

/**
 * @param {number} wedges
 * @returns {string} «1 Categoría», «3 Categorías»
 */
function wedgesLabel(wedges) {
    return `${wedges} ${wedges !== 1 ? 'Categorías' : 'Categoría'}`;
}

/**
 * Datos de un equipo para el ránking: insignias, media de sus jugadores (1 decimal) y miembros.
 * @param {Object} state - TrivialGameState (teamTokens)
 * @param {{name: string, color?: string, players?: string[]}} team
 * @param {Object<string, number>} scores - Puntuación individual por nickname
 * @returns {{name: string, wedges: number, pts: number, isTeam: true, color: string, members: Array}}
 */
function trivialTeamEntry(state, team, scores) {
    const token = state.teamTokens?.[team.name] || [];
    const memberPts = (team.players || []).map(nick => scores[nick] || 0);
    const avgPts =
        memberPts.length > 0 ? Math.round((memberPts.reduce((a, b) => a + b, 0) / memberPts.length) * 10) / 10 : 0;
    // Miembros con sus puntos: el visor de resultados los usa para el desglose del equipo.
    const members = (team.players || [])
        .map(nick => ({ name: nick, pts: scores[nick] || 0 }))
        .sort((a, b) => b.pts - a.pts);
    return { name: team.name, wedges: countWedges(token), pts: avgPts, isTeam: true, color: team.color, members };
}

/**
 * Filas de los equipos oyentes para los resultados guardados: insignias primero, luego puntos.
 * @param {Object|null} state - TrivialGameState
 * @param {Object<string, number>} scores
 * @returns {Array<Object>} Vacía en partidas individuales o sin oyentes
 */
function trivialListenerRows(state, scores) {
    if (!state?.teamMode || !state.teamConfig?.teams) return [];
    return listenerTeams(state.teamConfig.teams)
        .map(team => trivialTeamEntry(state, team, scores || {}))
        .sort((a, b) => b.wedges - a.wedges || b.pts - a.pts)
        .map(entry => ({
            name: entry.name,
            pts: entry.pts,
            position: null,
            isTeam: true,
            isListener: true,
            scoreLabel: wedgesLabel(entry.wedges),
            color: entry.color,
            members: entry.members
        }));
}

module.exports = { countWedges, wedgesLabel, trivialTeamEntry, trivialListenerRows };
