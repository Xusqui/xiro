'use strict';

/**
 * @fileoverview POST /api/ai-generator/decision-paths: botón «Crear con IA» del mapa de caminos.
 * Body: { prompt: string (1-1000), steps?: 4-20 (8), language?: idioma de XiRo ('es') }
 * Respuesta: { items, decision_tree, bank, title, provider, attempts }. Las encuestas ya quedan en un banco
 * nuevo del usuario; el juego no se toca hasta que el editor lo guarda.
 * Como en las otras rutas de IA, se envían espacios cada 15 s para que el proxy no corte la espera, por
 * eso un error a mitad llega con estado 200 y { error, code } en el cuerpo.
 */

const express = require('express');
const Joi = require('joi');
const { authenticateAdmin } = require('../../middlewares/auth');
const { generateDecisionGame } = require('./generator');
const { SUPPORTED_LANGUAGES } = require('../../config/languages');
const logger = require('../../config/logger');

const router = express.Router();
const KEEP_ALIVE_MS = 15000;

const requestSchema = Joi.object({
    prompt: Joi.string().trim().min(1).max(1000).required(),
    steps: Joi.number().integer().min(4).max(20).default(8),
    language: Joi.string().valid(...SUPPORTED_LANGUAGES).default('es')
});

/** Escribe espacios mientras la IA trabaja; devuelve cómo pararlo y si el cliente se fue. */
function keepConnectionAlive(req, res) {
    req.socket.setTimeout(0);
    res.setTimeout(0);
    res.setHeader('Content-Type', 'application/json');
    const timer = setInterval(() => res.write(' '), KEEP_ALIVE_MS);
    const state = { gone: false, stop: () => clearInterval(timer) };
    res.on('close', () => {
        clearInterval(timer);
        state.gone = !res.writableEnded;
    });
    return state;
}

router.post('/api/ai-generator/decision-paths', authenticateAdmin, async (req, res) => {
    const { value, error } = requestSchema.validate(req.body || {}, { stripUnknown: true });
    if (error) return res.status(400).json({ error: error.message, code: 'AI_DECISION_REQUEST_INVALID' });
    const connection = keepConnectionAlive(req, res);
    try {
        const owner = { userId: req.user?.userId, role: req.user?.role };
        const result = await generateDecisionGame({ ...value, owner });
        logger.info('[ai-generator] Caminos generados con IA', { provider: result.provider, attempts: result.attempts, steps: result.items.length, userId: owner.userId });
        if (!connection.gone) res.end(JSON.stringify(result));
    } catch (err) {
        const fail = { error: err.message, code: err.code || 'AI_DECISION_FAILED' };
        logger.warn('[ai-generator] Caminos con IA sin resultado', fail);
        if (!res.headersSent) res.status(err.status || 500).json(fail);
        else if (!connection.gone) res.end(JSON.stringify(fail));
    } finally {
        connection.stop();
    }
});

module.exports = router;
