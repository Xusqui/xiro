/**
 * @fileoverview Caso de uso de 'choose-path': cuando la votación no decide, elige el presentador.
 * @module application/use-cases/ChoosePathUseCase
 *
 * Solo entre las opciones de la votación que acaba de cerrarse, solo una vez por paso (reclamo en
 * Redis, aunque pulsen dos mandos a la vez) y después avanza como 'next-question'. Elegir es idempotente:
 * la misma opción ya guardada reanuda el avance pendiente, otra devuelve la ya elegida (para mostrarla sin
 * botones) y, si la partida ya avanzó con esa misma opción, responde que todo fue bien.
 */

'use strict';

const AdvanceQuestionUseCase = require('./AdvanceQuestionUseCase');
const defaultDecisionStore = require('../../sockets/utils/DecisionStore');
const { validateSocket, schemas } = require('../../validation');
const { decisionAt, decisionRevealInfo } = require('../../sockets/utils/DecisionStepInfo');
const { isGameFinishing, GAME_ENDED_REFUSAL } = require('../../domain/services/GameLifecyclePolicy');

class ChoosePathUseCase {
    /**
     * @param {Object} [deps]
     * @param {Object} [deps.advanceUseCase] - Avance tras elegir
     * @param {Object} [deps.decisionStore] - loadDecision, claimChoice y loadChoice
     */
    constructor({ advanceUseCase = new AdvanceQuestionUseCase(), decisionStore = defaultDecisionStore } = {}) {
        this.advanceUseCase = advanceUseCase;
        this.decisionStore = decisionStore;
    }

    /** Motivo por el que la partida no admite elegir ahora, o null. */
    _gameProblem(game, fromIndex) {
        if (!game) return { reason: 'game-not-found' };
        if (isGameFinishing(game)) return { reason: GAME_ENDED_REFUSAL.reason };
        if (!game.decisionTree || !Array.isArray(game.decisionPath)) return { reason: 'not-a-decision-game' };
        if (fromIndex !== game.currentIndex) return { reason: 'stale-question', currentIndex: game.currentIndex };
        return null;
    }

    /** Si la partida ya pasó de ese paso con esa misma opción (la petición es un reintento tardío). */
    _alreadyAdvancedWith(game, fromIndex, option) {
        if (!Array.isArray(game?.decisionPath) || !(fromIndex < game.currentIndex)) return false;
        return game.decisionPath[fromIndex]?.chosen === option;
    }

    /** Decisión manual del paso (local o la que guardó otro worker), o null. */
    async _manualDecision(game, roomId, index) {
        const step = game.decisionPath[index];
        const decision = step.decision || (await this.decisionStore.loadDecision(roomId, index, game.gameStartTime));
        return decision?.kind === 'manual' ? decision : null;
    }

    /**
     * Reclama la elección en Redis. Si ya estaba tomada compara con la guardada: la misma opción (otro worker,
     * o este con la respuesta de Redis perdida) vale y se reintenta el avance; otra, no.
     * @param {Object} game - Partida en memoria
     * @param {string} roomId - ID de sesión
     * @param {number} index - Paso
     * @param {number} option - Opción pedida
     * @returns {Promise<{chosen: number, reason?: 'choice-taken'}|{reason: 'redis-unavailable'}>} sin reason si
     *   la elección vale
     */
    async _claim(game, roomId, index, option) {
        const claim = await this.decisionStore.claimChoice(roomId, index, option, game.gameStartTime);
        if (claim === 'claimed') return { chosen: option };
        if (claim !== 'taken') return { reason: 'redis-unavailable' };
        const storedChoice = await this.decisionStore.loadChoice(roomId, index, game.gameStartTime);
        if (!Number.isInteger(storedChoice)) return { reason: 'redis-unavailable' };
        return storedChoice === option ? { chosen: option } : { reason: 'choice-taken', chosen: storedChoice };
    }

    /** Rechazo de una opción distinta de la ya elegida: lleva la elegida para mostrarla sin botones. */
    _choiceTaken(game, index) {
        return {
            success: false,
            reason: 'choice-taken',
            decision: decisionAt(game, index),
            ...decisionRevealInfo(game, index)
        };
    }

    /**
     * @param {Object} context
     * @param {Object} context.socket - Socket del presentador
     * @param {Object} context.data - { roomIdOrPin, fromIndex, option }
     * @param {Object} context.dependencies - { activeGames, ... } (las mismas del avance)
     * @returns {Promise<Object>} Resultado del avance, o { success: false, reason }
     */
    async execute({ socket, data, dependencies }) {
        const validation = validateSocket(schemas.choosePath, data || {});
        if (!validation.valid) return { success: false, reason: 'validation-error', errors: validation.errors };

        const { roomIdOrPin, fromIndex, option } = validation.value;
        const roomId = String(roomIdOrPin);
        const game = dependencies.activeGames.get(roomId);
        if (this._alreadyAdvancedWith(game, fromIndex, option)) return { success: true, alreadyAdvanced: true };
        const problem = this._gameProblem(game, fromIndex);
        if (problem) return { success: false, ...problem };
        const advance = () => this.advanceUseCase.execute({ socket, data: { roomIdOrPin, fromIndex }, dependencies });
        // Ya elegida en este worker: la misma opción reintenta el avance (pudo fallar); otra, se rechaza
        const alreadyChosen = game.decisionPath[fromIndex]?.chosen;
        if (Number.isInteger(alreadyChosen)) {
            return alreadyChosen === option ? advance() : this._choiceTaken(game, fromIndex);
        }

        const decision = await this._manualDecision(game, roomId, fromIndex);
        if (!decision) return { success: false, reason: 'no-choice-pending' };
        if (!decision.options.includes(option)) return { success: false, reason: 'option-not-allowed' };
        if (isGameFinishing(game)) return { ...GAME_ENDED_REFUSAL };
        const claimed = await this._claim(game, roomId, fromIndex, option);
        if (claimed.reason === 'redis-unavailable') return { success: false, reason: claimed.reason };
        // El final pudo llegar mientras se reclamaba: el camino ya no cambia
        if (isGameFinishing(game)) return { ...GAME_ENDED_REFUSAL };

        Object.assign(game.decisionPath[fromIndex], { decision, chosen: claimed.chosen });
        return claimed.reason ? this._choiceTaken(game, fromIndex) : advance();
    }
}

module.exports = ChoosePathUseCase;
