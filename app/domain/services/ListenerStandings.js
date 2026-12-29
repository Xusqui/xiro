/**
 * @fileoverview Equipos «Oyente» en los resultados guardados.
 *
 * Los oyentes no compiten: el ránking (podio, posiciones de los móviles) no los lleva. Los
 * resultados guardados sí, aparte: van al final de final_ranking marcados con isListener y sin
 * posición, para que el visor y el CSV los muestren separados sin migrar la tabla.
 */

const { calculateTeamScore } = require('./GameUtils');
const { roundScore } = require('./ScoringService');
const { listenerTeams } = require('../../public/js/core/listener-teams');

/**
 * Jugadores de un equipo con sus puntos, de más a menos (desglose del equipo en el visor).
 * @param {{players?: string[]}} team
 * @param {Object<string, number>} scores - Puntuación individual por nickname
 * @returns {Array<{name: string, pts: number}>}
 */
function teamMembersWithPoints(team, scores) {
    return (team.players || [])
        .map(nickname => ({ name: nickname, pts: roundScore(scores[nickname] || 0) }))
        .sort((a, b) => b.pts - a.pts);
}

/**
 * Fila guardada de un equipo oyente. Sus puntos son la media de sus jugadores (λ = 0): no se
 * comparan con los de los equipos que compiten, así que no llevan el ajuste por tamaño.
 * @param {{name: string, color?: string, players?: string[]}} team
 * @param {Object<string, number>} scores
 * @returns {Object}
 */
function listenerStandingRow(team, scores) {
    return {
        name: team.name,
        pts: calculateTeamScore(team, scores, 0, 0),
        color: team.color,
        isTeam: true,
        isListener: true,
        position: null,
        members: teamMembersWithPoints(team, scores)
    };
}

/**
 * Ránking para guardar: el de los equipos que compiten, intacto, y después los oyentes por puntos.
 * @param {Array<Object>} ranking - Ránking final (sin oyentes)
 * @param {{teams?: Array<Object>}|null} teamConfig - Configuración de equipos; null en individual
 * @param {Object<string, number>} scores - Puntuación individual por nickname
 * @returns {Array<Object>} Una lista nueva; no cambia la recibida
 */
function appendListenerStandings(ranking, teamConfig, scores) {
    const listenerRows = listenerTeams(teamConfig?.teams || [])
        .map(team => listenerStandingRow(team, scores || {}))
        .sort((a, b) => b.pts - a.pts);
    return [...(ranking || []), ...listenerRows];
}

module.exports = { appendListenerStandings, teamMembersWithPoints };
