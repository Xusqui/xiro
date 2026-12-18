'use strict';

/**
 * @fileoverview Mapa de caminos con IA: pide la historia (prompt.js), la valida (spec.js) y, si no vale,
 * reintenta pasándole el motivo; si el proveedor falla, prueba el de respaldo. Después la monta
 * (build.js): lienzos para las diapositivas y un banco nuevo con las encuestas.
 */

const { callLLMOptions, getProviderPlan } = require('../ai-client');
const { SYSTEM_PROMPT, buildDecisionPrompt, buildRetryPrompt } = require('./prompt');
const { parseDecisionReply } = require('./spec');
const { buildDecisionGame } = require('./build');
const logger = require('../../config/logger');

const ATTEMPTS = 3;
const TIMEOUT = 180000;
const TOKENS_PER_STEP = 220;

function codedError(code, message, status) {
    return Object.assign(new Error(message), { code, status });
}

/** Hasta ATTEMPTS respuestas de un proveedor; solo se reintenta si la respuesta no vale. */
async function askProvider(provider, input) {
    let userPrompt = buildDecisionPrompt({ request: input.prompt, steps: input.steps, language: input.language });
    let lastInvalid = null;
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const maxTokens = input.steps * TOKENS_PER_STEP + 400;
        const reply = await callLLMOptions({ provider, userPrompt, systemPrompt: SYSTEM_PROMPT, timeout: TIMEOUT, maxTokens, json: true });
        try {
            return { story: parseDecisionReply(reply, { maxSteps: input.steps }), attempts: attempt };
        } catch (error) {
            if (error.code !== 'AI_DECISION_INVALID') throw error;
            lastInvalid = error;
            userPrompt = buildRetryPrompt({ request: input.prompt, steps: input.steps, language: input.language }, error.message);
        }
    }
    throw lastInvalid;
}

async function askAI(input) {
    const { primary, fallback } = getProviderPlan();
    const providers = [primary, fallback].filter(Boolean);
    if (providers.length === 0) throw codedError('AI_DECISION_NO_PROVIDER', 'Proveedor de IA no configurado. Ve a Panel > IA para configurarlo.', 503);
    let lastError = null;
    for (const provider of providers) {
        try {
            return { ...(await askProvider(provider, input)), provider };
        } catch (error) {
            lastError = error;
            logger.warn('[ai-generator] Caminos con IA: proveedor sin resultado', { provider, code: error.code, error: error.message });
        }
    }
    throw codedError(lastError.code || 'AI_DECISION_FAILED', `La IA no ha devuelto caminos válidos: ${lastError.message}`, 502);
}

/**
 * @param {Object} input
 * @param {string} input.prompt - Lo que pide el usuario
 * @param {number} input.steps - Pasos como mucho
 * @param {string} input.language - Idioma de los textos y del banco
 * @param {{role: string, userId: number}} input.owner - Usuario de la sesión (dueño del banco)
 * @returns {Promise<{items: Array, decision_tree: Object, bank: Object|null, title: string, provider: string, attempts: number}>}
 * @throws {Error} con `code` (AI_DECISION_NO_PROVIDER, AI_DECISION_INVALID…) y `status`
 */
async function generateDecisionGame(input) {
    const { story, provider, attempts } = await askAI(input);
    const built = await buildDecisionGame(story, { owner: input.owner, language: input.language });
    return { ...built, title: story.title, provider, attempts };
}

module.exports = { generateDecisionGame };
