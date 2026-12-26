/**
 * @fileoverview Secciones del lobby standalone, como el selector del presentador: «Destacados» y «Más
 * jugados» arriba (en #games-ranked), sin depender del filtro, y «Catálogo» (#games-container) con los
 * filtros, que solo actúan ahí. El servidor ya ordena la lista y quita Trivial
 * (domain/services/PresenterGameSections.js). Estilos en css/game-sections.css.
 * standalone.html lo carga tras standalone-game-card.js y antes de standalone-lobby.js.
 */

'use strict';

globalThis.StandaloneGameSections = (() => {
    const { escapeHtml } = StandaloneQuestionCommon;

    const RANKED_SECTIONS = [
        { section: 'featured', icon: 'fa-star', key: 'standalone.lobby.section.featured', text: 'Destacados' },
        { section: 'popular', icon: 'fa-fire', key: 'standalone.lobby.section.popular', text: 'Más jugados' }
    ];

    function _t(key, fallback) {
        return window.XiroI18n?.t(key) || fallback;
    }

    function _isRanked(game) {
        return game.section === 'featured' || game.section === 'popular';
    }

    function _sectionHtml(spec, games) {
        const cards = games.map(game => StandaloneGameCard.html(game)).join('');
        return `
            <section class="game-section" data-game-section="${spec.section}">
                <h2 class="game-section-title"><i class="fas ${spec.icon}" aria-hidden="true"></i>${escapeHtml(_t(spec.key, spec.text))}</h2>
                <div class="games-grid">${cards}</div>
            </section>`;
    }

    /**
     * @param {Object[]} games - Lista (o resultados de la búsqueda) con `section`
     * @returns {string} HTML de «Destacados» y «Más jugados»; vacío si no hay ninguno
     */
    function rankedHtml(games) {
        return RANKED_SECTIONS.map(spec => {
            const sectionGames = games.filter(game => game.section === spec.section);
            return sectionGames.length ? _sectionHtml(spec, sectionGames) : '';
        }).join('');
    }

    /**
     * @param {Object[]} games - Lista con `section` y `type` normalizado (custom | bank)
     * @param {string} filter - 'all' | 'custom' | 'bank'
     * @returns {Object[]} Juegos del Catálogo con ese filtro
     */
    function catalogGames(games, filter) {
        return games.filter(game => !_isRanked(game) && (filter === 'all' || game.type === filter));
    }

    /**
     * Aviso del Catálogo vacío cuando los juegos de ese filtro ya están arriba; null si no es el caso.
     * @param {Object[]} games
     * @param {string} filter
     * @returns {string|null}
     */
    function allAboveText(games, filter) {
        const isAllAbove = games.some(_isRanked) && games.filter(game => filter === 'all' || game.type === filter).length > 0;
        if (!isAllAbove) return null;
        if (filter === 'all') return _t('standalone.lobby.catalog_all_above_any', 'Todos los juegos están en Destacados o Más jugados.');
        return _t('standalone.lobby.catalog_all_above', 'Todos los juegos de este tipo están en Destacados o Más jugados.');
    }

    return { rankedHtml, catalogGames, allAboveText };
})();
