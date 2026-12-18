/**
 * @fileoverview Payload 'reveal-answer' del presentador al revisar una pregunta ya
 * revelada de un juego personalizado: votos, solución y justificación de cuando se
 * reveló, con el ranking (y las puntuaciones de equipo) de ahora.
 */

'use strict';

const { findRevealPayload } = require('./RevealPayloadStore');
const { loadCanonicalScores, buildRankings, buildRankingFormatted } = require('./RevealRanking');
const { addTeamScoresToPayload } = require('./TeamManager');
const { canGoBack } = require('../../domain/services/SlideNavigationPolicy');
const { loadChoice } = require('./DecisionStore');
const logger = require('../../config/logger');

/**
 * Opción de un paso ya superado que lleva al paso que vino después (último recurso si no hay elección
 * guardada en ningún sitio). null en el paso de la frontera: ahí aún se puede elegir.
 */
function chosenFromPath(decision, game, index) {
    const nextStep = game.decisionPath?.[index + 1];
    const options = game.decisionTree.tree?.nodes?.[game.decisionPath[index]?.nodeKey]?.options;
    if (!nextStep || !Array.isArray(options)) return null;
    const match = (decision.options || []).find(option => options[option]?.to === nextStep.nodeKey);
    return match === undefined ? null : match;
}

/**
 * Empate que resolvió el presentador: la decisión guardada no lleva la opción elegida (se eligió
 * después del revelado); se añade para mostrarla sin botones. La elección pudo hacerse en otro worker.
 * Sin opción elegida (empate de la frontera aún pendiente), las pantallas siguen ofreciendo elegir.
 */
async function withChosenOption(decision, { roomId, game, index }) {
    if (decision?.kind !== 'manual' || !game.decisionTree) return decision;
    const localChoice = game.decisionPath?.[index]?.chosen;
    let chosen = Number.isInteger(localChoice) ? localChoice : await loadChoice(roomId, index, game.gameStartTime);
    if (!Number.isInteger(chosen)) chosen = chosenFromPath(decision, game, index);
    return Number.isInteger(chosen) ? { ...decision, chosen } : decision;
}

/**
 * @param {Object} params
 * @param {string} params.roomId
 * @param {Object} params.game - Partida en memoria (activeGames)
 * @param {number} params.index - Pregunta revisada
 * @param {Object} [params.teamConfig]
 * @returns {Promise<Object|null>} null si no hay reveal guardado de esa pregunta
 */
async function buildReviewRevealPayload({ roomId, game, index, teamConfig }) {
    const stored = await findRevealPayload(roomId, game, index);
    if (!stored) return null;

    const canonicalScores = await loadCanonicalScores(roomId);
    if (canonicalScores) {
        game.scores = { ...(game.scores || {}), ...canonicalScores };
    }

    const payload = {
        ...stored,
        ranking: buildRankingFormatted(buildRankings(game)),
        review: true,
        // Diapositiva revisada: las pantallas descartan los resultados que lleguen tarde de otra
        reviewIndex: index,
        canGoBack: canGoBack(game)
    };
    if (stored.decision) payload.decision = await withChosenOption(stored.decision, { roomId, game, index });

    if (teamConfig?.isTeamMode) {
        try {
            addTeamScoresToPayload(payload, teamConfig, game.scores || {});
        } catch (err) {
            logger.error('Error en addTeamScoresToPayload (revisión):', err.message);
        }
    }

    return payload;
}

module.exports = { buildReviewRevealPayload };
