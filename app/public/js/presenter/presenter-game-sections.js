/**
 * @fileoverview Selector de juegos del presentador en tres secciones (orden que llega del servidor,
 * domain/services/PresenterGameSections.js): «Destacados» (hasta 4, del admin) y «Más jugados» (top 8)
 * siempre arriba, sin depender del filtro; «Catálogo» con los botones de filtro, que solo actúan ahí.
 * Una sección sin juegos no se pinta. Estilos en css/game-sections.css. Ver docs/FEATURED_GAMES.md.
 */

import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import { t } from '../core/translate.js?v=20261105120000';
import { pinCardHtml } from './presenter-pin-card.js?v=20261206180000';
import { filterButtonsHtml } from './presenter-filter-buttons.js?v=20261215120000';

const ALL_TYPES_FILTER = 'todos';

const SECTION_HEADINGS = {
    featured: { icon: 'fa-star', key: 'presenter.selector.section.featured', text: 'Destacados' },
    popular: { icon: 'fa-fire', key: 'presenter.selector.section.popular', text: 'Más jugados' },
    catalog: { icon: 'fa-th', key: 'presenter.selector.section.catalog', text: 'Catálogo' }
};

function messageHtml(text) {
    return `<p class="game-section-message">${text}</p>`;
}

function headingHtml(section) {
    const heading = SECTION_HEADINGS[section];
    return `<h2 class="game-section-title"><i class="fas ${heading.icon}" aria-hidden="true"></i>${escapeHtml(t(heading.key, heading.text))}</h2>`;
}

function cardsHtml(games, typeLabels) {
    const cards = games.map(game => pinCardHtml(game, typeLabels[game.type] || game.type)).join('');
    return `<div class="game-section-grid">${cards}</div>`;
}

function sectionHtml(section, innerHtml) {
    return `<section class="game-section" data-game-section="${section}">${headingHtml(section)}${innerHtml}</section>`;
}

/** Aviso del Catálogo sin juegos: distingue «no hay ninguno», «no hay de este tipo» y «ya están arriba». */
function emptyCatalogMessage(games, activeFilter, typeLabels) {
    const noGamesText = t('presenter.selector.empty.custom', 'No hay PINs disponibles. Crea un juego o banco primero.');
    if (games.length === 0) return noGamesText;
    if (activeFilter === ALL_TYPES_FILTER) {
        return t('presenter.selector.catalog.all_above_any', 'Todos los juegos están en Destacados o Más jugados.');
    }
    const typeLabel = escapeHtml(typeLabels[activeFilter] || activeFilter);
    if (games.some(game => game.type === activeFilter)) {
        return t('presenter.selector.catalog.all_above', '{type}: todos están en Destacados o Más jugados.', { type: typeLabel });
    }
    if (activeFilter === 'Juego Personalizado') return noGamesText;
    return t('presenter.selector.empty.by_type', 'No hay {type} disponibles.', { type: typeLabel });
}

function catalogHtml(games, activeFilter, typeLabels) {
    const catalogGames = games.filter(
        game => game.section !== 'featured' && game.section !== 'popular' && (activeFilter === ALL_TYPES_FILTER || game.type === activeFilter)
    );
    const body = catalogGames.length
        ? cardsHtml(catalogGames, typeLabels)
        : messageHtml(emptyCatalogMessage(games, activeFilter, typeLabels));
    return sectionHtml('catalog', filterButtonsHtml(activeFilter) + body);
}

function rankedSectionHtml(games, section, typeLabels) {
    const sectionGames = games.filter(game => game.section === section);
    return sectionGames.length ? sectionHtml(section, cardsHtml(sectionGames, typeLabels)) : '';
}

/**
 * @param {Object} params
 * @param {Object[]} params.games - Lista del servidor (con `section`), o los resultados de la búsqueda
 * @param {string} params.activeFilter - Filtro del Catálogo ('todos' o un tipo)
 * @param {Object<string, string>} params.typeLabels - Tipo → texto traducido
 * @param {string} [params.searchTerm] - Búsqueda activa (para el aviso sin resultados)
 * @returns {string} HTML de las secciones
 */
export function gameSectionsHtml({ games, activeFilter, typeLabels, searchTerm = '' }) {
    if (games.length === 0 && searchTerm.trim()) {
        return messageHtml(
            t('presenter.selector.search.no_results', 'No se han encontrado juegos para "{term}".', {
                term: escapeHtml(searchTerm.trim())
            })
        );
    }
    return (
        rankedSectionHtml(games, 'featured', typeLabels) +
        rankedSectionHtml(games, 'popular', typeLabels) +
        catalogHtml(games, activeFilter, typeLabels)
    );
}
