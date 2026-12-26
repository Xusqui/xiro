/**
 * @fileoverview Lista de juegos del selector del presentador y de standalone, ya ordenada en
 * «Destacados», «Más jugados» y «Catálogo» (reglas en domain/services/PresenterGameSections.js).
 */

'use strict';

const dbService = require('./db.service');
const featuredGamesService = require('./db/featured-games.service');
const { composePresenterSections } = require('../domain/services/PresenterGameSections');
const logger = require('../config/logger');

/**
 * Destacados o recuento que no se pueden leer no dejan el selector sin juegos: se registran y la
 * lista sale entera en el catálogo.
 */
async function readOrEmpty(readList, what) {
    try {
        return await readList();
    } catch (error) {
        logger.warn('Presenter game list: using empty list', { what, error: error.message });
        return [];
    }
}

/**
 * @param {Object} [options]
 * @param {string[]} [options.excludedTypes] - Tipos que no se muestran (standalone: ['Trivial'])
 * @returns {Promise<Object[]>} Entradas con section, featuredRank / popularRank y playCount
 * @throws {Error} Si no se pueden leer los juegos
 */
async function getPresenterGameList({ excludedTypes = [] } = {}) {
    const [pins, featuredRefs, playCounts] = await Promise.all([
        dbService.getPinsForPresenter(),
        readOrEmpty(() => featuredGamesService.listFeaturedRefs(), 'featured'),
        readOrEmpty(() => featuredGamesService.listPlayCounts(), 'play-counts')
    ]);
    return composePresenterSections({ pins: pins || [], featuredRefs, playCounts, excludedTypes });
}

module.exports = { getPresenterGameList };
