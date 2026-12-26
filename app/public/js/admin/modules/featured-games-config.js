/**
 * @fileoverview Bloque «Juegos destacados» de Configuración → Interfaz (config-panel-ui.js): los hasta 4
 * juegos que el presentador ve siempre arriba, en su orden. Subir, bajar y quitar se guarda al momento
 * (como la casilla «Destacar» de cada juego), no con la barra de guardar de la pestaña.
 * Depende de: featured-games-api.js (XiroFeaturedGames), helpers.js (mostrarModalError).
 * Estilos en css/admin-featured-games.css.
 */

'use strict';

const FEATURED_CONFIG_SELECTOR = '[data-featured-config]';
const FEATURED_KIND_LABELS = {
    trivial: ['admin.featured.kind_trivial', 'Trivial'],
    custom: ['admin.featured.kind_custom', 'Personalizado'],
    game: ['admin.featured.kind_game', 'Juego de mezcla'],
    bank: ['admin.featured.kind_bank', 'Banco']
};

let _featuredConfigItems = [];
// Cada cambio manda la lista entera: uno que salga antes de que vuelva el anterior lo desharía
let _isFeaturedConfigSaving = false;

function _fcKindLabel(gameKind) {
    const [key, fallback] = FEATURED_KIND_LABELS[gameKind] || [gameKind, gameKind];
    return _t(key, null, fallback);
}

function _fcButtonHtml(action, icon, labelKey, labelText, isDisabled) {
    const label = _t(labelKey, null, labelText);
    return `<button type="button" class="featured-config__button" data-featured-config-action="${action}"
        title="${label}" aria-label="${label}"${isDisabled ? ' disabled' : ''}><i class="fas ${icon}" aria-hidden="true"></i></button>`;
}

function _fcItemHtml(item, index, items) {
    return `<li class="featured-config__item" data-featured-item="${index}">
        <span class="featured-config__position">${index + 1}</span>
        <span class="featured-config__game">
            <span class="featured-config__name" data-featured-name>${escapeHtml(item.name)}</span>
            <span class="featured-config__meta">${escapeHtml(_fcKindLabel(item.gameKind))} · ${escapeHtml(item.pin)}</span>
        </span>
        ${_fcButtonHtml('up', 'fa-arrow-up', 'admin.featured.move_up', 'Subir', index === 0)}
        ${_fcButtonHtml('down', 'fa-arrow-down', 'admin.featured.move_down', 'Bajar', index === items.length - 1)}
        ${_fcButtonHtml('remove', 'fa-times', 'admin.featured.remove', 'Quitar de destacados', false)}
    </li>`;
}

function _fcListHtml(items) {
    if (items.length === 0) {
        return `<p class="featured-config__empty">${_t(
            'admin.featured.config_empty',
            null,
            'Todavía no hay juegos destacados. Márcalos con «Destacar en el presentador» en los ajustes de cada juego.'
        )}</p>`;
    }
    return `<ol class="featured-config__list">${items.map(_fcItemHtml).join('')}</ol>`;
}

function _fcPaint(container, items) {
    _featuredConfigItems = items;
    container.innerHTML = _fcListHtml(items);
}

function _fcNextItems(action, index) {
    if (action === 'up') return XiroFeaturedGames.moved(_featuredConfigItems, index, -1);
    if (action === 'down') return XiroFeaturedGames.moved(_featuredConfigItems, index, 1);
    return XiroFeaturedGames.withRemoved(_featuredConfigItems, _featuredConfigItems[index]);
}

function _fcSetButtonsDisabled(container, isDisabled) {
    container.querySelectorAll('[data-featured-config-action]').forEach(button => {
        button.disabled = isDisabled;
    });
}

async function _fcApply(container, action, index) {
    _isFeaturedConfigSaving = true;
    _fcSetButtonsDisabled(container, true);
    try {
        const payload = await XiroFeaturedGames.save(_fcNextItems(action, index));
        _fcPaint(container, payload.items);
    } catch (error) {
        console.error('Featured games: could not save the order', error);
        mostrarModalError(
            _t('admin.featured.save_error_title', null, 'No se ha podido destacar'),
            _t(
                'admin.featured.config_save_error',
                null,
                'No se ha podido guardar la lista de destacados. Inténtalo de nuevo.'
            )
        );
        await _fcLoad(container);
    } finally {
        _isFeaturedConfigSaving = false;
    }
}

function _fcHandleClick(event) {
    const button = event.target.closest('[data-featured-config-action]');
    const itemElement = button?.closest('[data-featured-item]');
    if (!itemElement || button.disabled || _isFeaturedConfigSaving) return;
    _fcApply(event.currentTarget, button.dataset.featuredConfigAction, Number(itemElement.dataset.featuredItem));
}

async function _fcLoad(container) {
    try {
        _fcPaint(container, (await XiroFeaturedGames.load()).items);
    } catch (error) {
        console.error('Featured games: could not load the list', error);
        const loadErrorText = _t('admin.featured.config_load_error', null, 'No se ha podido cargar la lista de destacados.');
        container.innerHTML = `<p class="featured-config__empty">${loadErrorText}</p>`;
    }
}

function _fcMount() {
    const container = document.querySelector(FEATURED_CONFIG_SELECTOR);
    if (!container) return;
    // Propiedad, no addEventListener: repintar la pestaña no acumula escuchadores
    container.onclick = _fcHandleClick;
    _fcLoad(container);
}

/**
 * Tarjeta «Juegos destacados» para la pestaña Interfaz; la lista se rellena al leerla del servidor.
 * @returns {string} HTML
 */
function renderFeaturedGamesConfigSection() {
    setTimeout(_fcMount, 0);
    return `<div class="bg-white rounded-2xl border-2 border-slate-200 p-5">
        <div class="flex items-center gap-4 mb-4">
            <div class="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <i class="fas fa-star text-amber-600 text-base"></i>
            </div>
            <div>
                <p class="font-bold text-slate-800 text-sm">${_t('admin.featured.config_label', null, 'Juegos destacados')}</p>
                <p class="text-xs text-slate-500 mt-0.5">${_t(
                    'admin.featured.config_desc',
                    null,
                    'Hasta 4 juegos que el presentador ve siempre arriba, en este orden. Los cambios se guardan al momento.'
                )}</p>
            </div>
        </div>
        <div data-featured-config></div>
    </div>`;
}
