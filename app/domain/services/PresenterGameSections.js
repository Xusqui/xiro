/**
 * @fileoverview Orden del selector de juegos del presentador y de standalone (reglas puras, sin I/O).
 *
 * 1. «Destacados»: hasta 4 juegos elegidos por el admin, en su orden.
 * 2. «Más jugados»: los 8 con más partidas, sin repetir destacados.
 * 3. «Catálogo»: el resto por tipo (Trivial, personalizados, mezclas, bancos), cada tipo en el orden
 *    recibido (del más nuevo al más antiguo).
 *
 * Un juego sale una sola vez. Destacados o partidas de juegos que no están en la lista (ocultos, sin PIN,
 * borrados o de un tipo excluido) se ignoran. Ver docs/FEATURED_GAMES.md.
 */

'use strict';

const MAX_FEATURED = 4;
const MAX_POPULAR = 8;
const CATALOG_TYPE_ORDER = ['Trivial', 'Juego Personalizado', 'Juego', 'Banco', 'Quiz'];

/**
 * @typedef {Object} PresenterPin - Entrada de la lista del presentador (pin.service)
 * @property {string} pin
 * @property {string} type - 'Trivial' | 'Juego Personalizado' | 'Juego' | 'Banco' | 'Quiz'
 * @property {string} [gameKind] - 'bank' | 'game' | 'custom' | 'trivial' (interno, no se envía)
 * @property {number} [gameId] - Id del juego en su tabla (interno, no se envía)
 */

function gameKey(gameKind, gameId) {
    return `${gameKind}:${gameId}`;
}

/** Copia sin los identificadores internos, con los campos de su sección. */
function publicEntry(entry, sectionFields) {
    const { gameKind: _gameKind, gameId: _gameId, ...visibleFields } = entry;
    return { ...visibleFields, ...sectionFields };
}

/** Juegos de la lista, por clave tipo:id; los quizzes antiguos no tienen clave. */
function indexPinsByGame(pins) {
    const pinsByGame = new Map();
    pins.forEach(entry => {
        if (entry.gameKind && entry.gameId) pinsByGame.set(gameKey(entry.gameKind, entry.gameId), entry);
    });
    return pinsByGame;
}

/** Primeros `limit` juegos de `refs` presentes en la lista y no usados aún; los marca como usados. */
function takeListedGames(refs, pinsByGame, usedKeys, limit) {
    const taken = [];
    for (const ref of refs) {
        if (taken.length === limit) break;
        const key = gameKey(ref.gameKind, ref.gameId);
        const entry = pinsByGame.get(key);
        if (!entry || usedKeys.has(key)) continue;
        usedKeys.add(key);
        taken.push({ entry, ref });
    }
    return taken;
}

function catalogTypeRank(type) {
    const rank = CATALOG_TYPE_ORDER.indexOf(type);
    return rank === -1 ? CATALOG_TYPE_ORDER.length : rank;
}

function catalogEntries(pins, usedKeys) {
    const remaining = pins.filter(entry => !usedKeys.has(gameKey(entry.gameKind, entry.gameId)));
    // sort estable: dentro de cada tipo se conserva el orden recibido
    return remaining
        .map((entry, index) => ({ entry, index }))
        .sort((a, b) => catalogTypeRank(a.entry.type) - catalogTypeRank(b.entry.type) || a.index - b.index)
        .map(({ entry }) => publicEntry(entry, { section: 'catalog' }));
}

/**
 * Ordena la lista del selector en sus tres secciones.
 * @param {Object} params
 * @param {PresenterPin[]} params.pins - Juegos visibles, cada tipo del más nuevo al más antiguo
 * @param {{gameKind: string, gameId: number}[]} params.featuredRefs - Destacados en el orden del admin
 * @param {{gameKind: string, gameId: number, playCount: number}[]} params.playCounts - De más a menos partidas
 * @param {string[]} [params.excludedTypes] - Tipos que no se muestran (standalone: ['Trivial'])
 * @returns {Object[]} Entradas con `section` ('featured' | 'popular' | 'catalog') y, según la sección,
 *   `featuredRank` o `popularRank` + `playCount`
 */
function composePresenterSections({ pins, featuredRefs, playCounts, excludedTypes = [] }) {
    const listedPins = pins.filter(entry => !excludedTypes.includes(entry.type));
    const pinsByGame = indexPinsByGame(listedPins);
    const usedKeys = new Set();
    const featured = takeListedGames(featuredRefs, pinsByGame, usedKeys, MAX_FEATURED).map(({ entry }, index) =>
        publicEntry(entry, { section: 'featured', featuredRank: index + 1 })
    );
    const popular = takeListedGames(playCounts, pinsByGame, usedKeys, MAX_POPULAR).map(({ entry, ref }, index) =>
        publicEntry(entry, { section: 'popular', popularRank: index + 1, playCount: ref.playCount })
    );
    return [...featured, ...popular, ...catalogEntries(listedPins, usedKeys)];
}

module.exports = { composePresenterSections, MAX_FEATURED, MAX_POPULAR, CATALOG_TYPE_ORDER };
