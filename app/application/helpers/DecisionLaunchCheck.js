/**
 * @fileoverview ¿Se puede lanzar este juego? Solo afecta a los juegos personalizados con árbol de
 * decisiones: hace falta el árbol completo y que cada encuesta del banco siga igual que en el árbol
 * (decisión 14). Se comprueba al abrir la sala y otra vez al empezar, porque el banco puede cambiar
 * entre medias. En solitario valen las mismas reglas: el voto del jugador decide (fase 6).
 */
'use strict';

const { validateDecisionTree } = require('../../public/js/core/decision-tree');

const LAUNCH_ALLOWED = Object.freeze({ allowed: true });
// El presentador oculta el modo equipos en estos juegos (decisión 18)
const DECISION_GAME_ALLOWED = Object.freeze({ allowed: true, hasDecisions: true });

/** Dependencias reales; se cargan al usarse para que las pruebas pasen las suyas. */
function loadDefaultDependencies() {
    const { validatePinInDatabase } = require('../../services/db/pin.service');
    const { getCustomGameQuestionsForPlay } = require('../../services/db/custom-game.service');
    const { getCustomGameDecisionTree } = require('../../services/db/custom-game-decision-tree');
    return { validatePinInDatabase, getCustomGameQuestionsForPlay, getCustomGameDecisionTree };
}

/**
 * Motivo por el que no se puede lanzar, o null si se puede.
 * @param {Object} params
 * @param {Object|null} params.tree - Árbol del juego (null = lineal)
 * @param {Array<Object>} params.items - Filas del juego para jugar (con node_key, tipos y opciones)
 * @returns {{message: string, reason: string, code: string, errors?: Array<Object>}|null}
 */
function decisionLaunchProblem({ tree, items }) {
    if (tree === null || tree === undefined) return null;
    const errors = validateDecisionTree(tree, items);
    if (errors.length === 0) return null;
    return {
        message: 'Revisa los caminos del juego en el editor antes de lanzarlo',
        reason: 'decision-tree-invalid',
        code: 'DECISION_TREE_INVALID',
        errors
    };
}

/**
 * Comprueba un PIN antes de abrir su sala.
 * @param {Object} request
 * @param {string} request.pin - PIN del juego
 * @param {Object} [deps] - Dependencias (pruebas); por defecto, las reales
 * @returns {Promise<{allowed: true, hasDecisions?: true}|{allowed: false, error: Object}>}
 * @throws {Error} Si falla la base de datos (el handler responde error del servidor)
 */
async function checkDecisionLaunch({ pin }, deps = loadDefaultDependencies()) {
    const pinInfo = await deps.validatePinInDatabase(String(pin).toUpperCase());
    if (!pinInfo.valid || pinInfo.type !== 'custom_game') return LAUNCH_ALLOWED;
    const tree = await deps.getCustomGameDecisionTree(pinInfo.id);
    if (tree === null) return LAUNCH_ALLOWED;
    const items = await deps.getCustomGameQuestionsForPlay(pinInfo.id);
    const problem = decisionLaunchProblem({ tree, items });
    return problem === null ? DECISION_GAME_ALLOWED : { allowed: false, error: problem };
}

module.exports = { checkDecisionLaunch, decisionLaunchProblem };
