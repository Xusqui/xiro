/**
 * @fileoverview Juegos destacados del selector del presentador (panel de administración).
 *
 * GET /api/admin/featured-games  → cualquier usuario del panel: destacados, tope y correo de contacto
 *                                   (el editor ve si su juego está destacado y a quién pedirlo)
 * PUT /api/admin/featured-games  → solo admin: sustituye la lista entera, en orden (añadir, quitar y
 *                                   reordenar son la misma operación)
 *
 * Ver docs/FEATURED_GAMES.md.
 */

'use strict';

const express = require('express');
const Joi = require('joi');
const { authenticateAdmin, authorizeAdmin } = require('../middlewares/auth');
const featuredGamesService = require('../services/db/featured-games.service');
const runtimeConfig = require('../config/runtime-config');
const { MAX_FEATURED } = require('../domain/services/PresenterGameSections');
const { handleRouteError } = require('./helpers/RouteErrorHandler');

const router = express.Router();

const FEATURABLE_GAME_KINDS = ['bank', 'game', 'custom', 'trivial'];

const featuredGamesBodySchema = Joi.object({
    items: Joi.array()
        .items(
            Joi.object({
                gameKind: Joi.string()
                    .valid(...FEATURABLE_GAME_KINDS)
                    .required(),
                gameId: Joi.number().integer().min(1).required()
            })
        )
        .max(MAX_FEATURED)
        .unique((first, second) => first.gameKind === second.gameKind && first.gameId === second.gameId)
        .required()
});

/** @returns {Promise<{items: Object[], maxFeatured: number, contactEmail: string}>} */
async function featuredGamesPayload() {
    return {
        items: await featuredGamesService.listFeaturedGamesWithNames(),
        maxFeatured: MAX_FEATURED,
        contactEmail: String(runtimeConfig.get('CONTACT_EMAIL') || '')
    };
}

router.get('/api/admin/featured-games', authenticateAdmin, async (req, res) => {
    try {
        res.json(await featuredGamesPayload());
    } catch (error) {
        handleRouteError(error, res);
    }
});

router.put('/api/admin/featured-games', authenticateAdmin, authorizeAdmin, async (req, res) => {
    const { error: validationError, value } = featuredGamesBodySchema.validate(req.body || {}, { stripUnknown: true });
    if (validationError) {
        return res.status(400).json({ error: validationError.message, code: 'FEATURED_GAMES_INVALID' });
    }
    try {
        await featuredGamesService.replaceFeaturedGames(value.items);
        return res.json(await featuredGamesPayload());
    } catch (error) {
        return handleRouteError(error, res);
    }
});

module.exports = router;
