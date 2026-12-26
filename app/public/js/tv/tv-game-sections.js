window.TVApp = window.TVApp || {};
/**
 * Selector de juegos de la TV en tres secciones, igual que el presentador: «Destacados» y «Más jugados»
 * arriba, sin depender del filtro, y «Catálogo» con los filtros (Trivial, Personalizados, Juegos,
 * Bancos, Todos), que solo actúan ahí. /api/presenter-pins ya manda la lista ordenada y con `section`
 * (domain/services/PresenterGameSections.js). Estilos en css/tv.css. Ver docs/FEATURED_GAMES.md.
 * ES5 para webOS 3.5: sin let/const, flechas, plantillas ni .find/.includes.
 */
window.TVApp.GameSections = (function () {
    'use strict';

    var RANKED_SECTIONS = [
        { section: 'featured', icon: '★', key: 'tv.lobby.section.featured', text: 'Destacados' },
        { section: 'popular', icon: '▲', key: 'tv.lobby.section.popular', text: 'Más jugados' }
    ];
    // Sin icono: los glifos menos comunes pueden faltar en las fuentes de las TV antiguas
    var CATALOG_SECTION = { section: 'catalog', icon: '', key: 'tv.lobby.section.catalog', text: 'Catálogo' };
    var FILTERS = [
        { filter: 'Trivial', key: 'tv.lobby.filter.trivial', text: 'Trivial' },
        { filter: 'Juego Personalizado', key: 'tv.lobby.filter.custom', text: 'Personalizados' },
        { filter: 'Juego', key: 'tv.lobby.filter.games', text: 'Juegos' },
        { filter: 'Banco', key: 'tv.lobby.filter.banks', text: 'Bancos' },
        { filter: 'todos', key: 'tv.lobby.filter.all', text: 'Todos' }
    ];

    function escapeHtml(text) {
        return window.TVApp.Utils.escapeHtml(text);
    }

    function isRanked(game) {
        return game.section === 'featured' || game.section === 'popular';
    }

    function gamesOfSection(games, section) {
        var sectionGames = [];
        for (var i = 0; i < games.length; i++) {
            if (games[i].section === section) sectionGames.push(games[i]);
        }
        return sectionGames;
    }

    function iconHtml(spec) {
        if (!spec.icon) return '';
        return (
            '<span class="tv-game-section-icon tv-game-section-icon-' +
            spec.section +
            '" aria-hidden="true">' +
            spec.icon +
            '</span>'
        );
    }

    /**
     * @param {{section: string, icon: string, key: string, text: string}} spec
     * @param {string} bodyHtml - Contenido ya escapado
     * @returns {string}
     */
    function sectionHtml(spec, bodyHtml) {
        return (
            '<div class="tv-game-section" data-game-section="' +
            spec.section +
            '"><h2 class="tv-game-section-title">' +
            iconHtml(spec) +
            escapeHtml(_t(spec.key, null, spec.text)) +
            '</h2>' +
            bodyHtml +
            '</div>'
        );
    }

    /**
     * @param {Object[]} games - Entradas de /api/presenter-pins
     * @param {Object<string, string>} typeLabels - Tipo interno → tipo traducido
     * @returns {string} Rejilla de tarjetas
     */
    function cardsHtml(games, typeLabels) {
        var html = '<div class="pins-grid">';
        for (var i = 0; i < games.length; i++) {
            html += window.TVApp.PinCard.html(games[i], typeLabels[games[i].type] || games[i].type);
        }
        return html + '</div>';
    }

    /** «Destacados» y «Más jugados»; vacío si no hay ninguno. */
    function rankedHtml(games, typeLabels) {
        var html = '';
        for (var i = 0; i < RANKED_SECTIONS.length; i++) {
            var sectionGames = gamesOfSection(games, RANKED_SECTIONS[i].section);
            if (sectionGames.length) html += sectionHtml(RANKED_SECTIONS[i], cardsHtml(sectionGames, typeLabels));
        }
        return html;
    }

    /** Juegos del Catálogo con el filtro activo ('todos' o un tipo interno). */
    function catalogGames(games, filter) {
        var catalog = [];
        for (var i = 0; i < games.length; i++) {
            if (!isRanked(games[i]) && (filter === 'todos' || games[i].type === filter)) catalog.push(games[i]);
        }
        return catalog;
    }

    /**
     * Aviso del Catálogo vacío cuando los juegos de ese filtro ya están arriba; null si no es el caso.
     * @returns {string|null} Texto ya escapado
     */
    function allAboveText(games, filter, typeLabels) {
        var hasGamesAbove = false;
        for (var i = 0; i < games.length; i++) {
            if (isRanked(games[i]) && (filter === 'todos' || games[i].type === filter)) hasGamesAbove = true;
        }
        if (!hasGamesAbove) return null;
        if (filter === 'todos') {
            return escapeHtml(
                _t('tv.lobby.catalog.all_above_any', null, 'Todos los juegos están en Destacados o Más jugados.')
            );
        }
        var typeLabel = escapeHtml(typeLabels[filter] || filter);
        var template = _t(
            'tv.lobby.catalog.all_above',
            { type: typeLabel },
            '{type}: todos están en Destacados o Más jugados.'
        );
        return template.replace('{type}', typeLabel);
    }

    /** Botones de filtro del Catálogo, en el orden del presentador. */
    function filterTabsHtml(activeFilter) {
        var html = '<div class="pin-tabs">';
        for (var i = 0; i < FILTERS.length; i++) {
            html +=
                '<button data-tv-action="change-filter" data-filter="' +
                FILTERS[i].filter +
                '" class="pin-tab ' +
                (activeFilter === FILTERS[i].filter ? 'pin-tab-active' : '') +
                '">' +
                escapeHtml(_t(FILTERS[i].key, null, FILTERS[i].text)) +
                '</button>';
        }
        return html + '</div>';
    }

    /** Sección «Catálogo» con sus filtros y su contenido (tarjetas o aviso, ya escapado). */
    function catalogHtml(activeFilter, bodyHtml) {
        return sectionHtml(CATALOG_SECTION, filterTabsHtml(activeFilter) + bodyHtml);
    }

    return {
        rankedHtml: rankedHtml,
        catalogGames: catalogGames,
        allAboveText: allAboveText,
        cardsHtml: cardsHtml,
        catalogHtml: catalogHtml
    };
})();
