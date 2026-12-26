/**
 * @fileoverview Fila «Destacar» de la sección Presentador de la cabecera de los editores
 * (editor-header-settings.js). Admin: casilla que destaca el juego al instante (con 4 ya destacados
 * pregunta cuál sale, featured-games-dialog.js). Editor: correo al que pedirlo (mailto con el juego en el
 * asunto) o aviso de que ya está destacado. La fila se pinta vacía y se rellena al leer la lista.
 * Depende de: featured-games-api.js (XiroFeaturedGames), checkbox.js, helpers.js (mostrarModalError),
 * core/auth.js (isAdmin). Estilos en css/admin-featured-games.css.
 */

'use strict';

const FEATURED_ROW_SELECTOR = '[data-featured-row]';
let _isFeaturedRowRefreshQueued = false;
let _areFeaturedRowListenersInstalled = false;

function _fgRowGame(rowElement) {
    return {
        gameKind: rowElement.dataset.gameKind,
        gameId: rowElement.dataset.gameId ? Number(rowElement.dataset.gameId) : null,
        name: rowElement.dataset.gameName || '',
        pin: rowElement.dataset.gamePin || ''
    };
}

function _fgAdminRowHtml(game, isGameFeatured) {
    const isSaved = Boolean(game.gameId);
    const label = _t('admin.featured.toggle_label', null, 'Destacar en el presentador');
    const saveFirstText = _t('admin.featured.save_first', null, 'Guarda el juego para destacarlo.');
    const hint = isSaved ? '' : `<p class="xeh-featured__hint">${saveFirstText}</p>`;
    const checkbox = renderCheckbox({
        id: `xeh-featured-${game.gameKind}`,
        checked: isGameFeatured,
        action: null,
        attrs: `data-featured-action="toggle"${isSaved ? '' : ' disabled'}`
    });
    return `<label class="xeh-row__label" for="xeh-featured-${game.gameKind}"><i class="fas fa-star" aria-hidden="true"></i>${label}</label>${checkbox}${hint}`;
}

function _fgEditorRowHtml(game, isGameFeatured, contactEmail) {
    if (isGameFeatured) {
        const featuredText = _t('admin.featured.editor_featured', null, 'Este juego está destacado por el administrador.');
        return `<p class="xeh-featured__note"><i class="fas fa-star" aria-hidden="true"></i>${featuredText}</p>`;
    }
    const subject = _t('admin.featured.mail_subject', null, 'Destacar juego: {game}');
    const href = XiroFeaturedGames.requestMailtoHref(contactEmail, game.name, game.pin, subject);
    if (!href) {
        return `<p class="xeh-featured__note">${_t('admin.featured.editor_ask_admin', null, 'Si quieres destacar este juego, contacta con el administrador.')}</p>`;
    }
    const link = `<a href="${escapeHtml(href)}">${escapeHtml(contactEmail)}</a>`;
    return `<p class="xeh-featured__note">${_t('admin.featured.editor_ask_email', { email: link }, 'Si quieres destacar este juego contacta con {email}')}</p>`;
}

function _fgFillRow(rowElement, payload) {
    const game = _fgRowGame(rowElement);
    const isGameFeatured =
        Boolean(game.gameId) && XiroFeaturedGames.isFeatured(payload.items, game.gameKind, game.gameId);
    rowElement.innerHTML = isAdmin()
        ? _fgAdminRowHtml(game, isGameFeatured)
        : _fgEditorRowHtml(game, isGameFeatured, payload.contactEmail);
}

/** Lee la lista y rellena todas las filas «Destacar» que haya en la página. */
async function refreshFeaturedGameRows() {
    _isFeaturedRowRefreshQueued = false;
    const rows = document.querySelectorAll(FEATURED_ROW_SELECTOR);
    if (rows.length === 0) return;
    try {
        const payload = await XiroFeaturedGames.load();
        rows.forEach(rowElement => _fgFillRow(rowElement, payload));
    } catch (error) {
        console.error('Featured games: could not load the list', error);
        rows.forEach(rowElement => {
            const loadErrorText = _t('admin.featured.load_error', null, 'No se ha podido cargar si el juego está destacado.');
            rowElement.innerHTML = `<p class="xeh-featured__hint">${loadErrorText}</p>`;
        });
    }
}

async function _fgNextList(payload, game) {
    if (payload.items.length < payload.maxFeatured) return XiroFeaturedGames.withAdded(payload.items, game);
    const replaced = await XiroFeaturedGamesDialog.chooseGameToReplace(payload.items, game.name);
    return replaced ? XiroFeaturedGames.withAdded(payload.items, game, replaced) : null;
}

async function _fgApplyToggle(checkbox) {
    const game = _fgRowGame(checkbox.closest(FEATURED_ROW_SELECTOR));
    const payload = await XiroFeaturedGames.load();
    const nextList = checkbox.checked
        ? await _fgNextList(payload, game)
        : XiroFeaturedGames.withRemoved(payload.items, game);
    if (nextList) await XiroFeaturedGames.save(nextList);
}

async function _fgHandleToggle(checkbox) {
    checkbox.disabled = true;
    try {
        await _fgApplyToggle(checkbox);
    } catch (error) {
        console.error('Featured games: save failed', error);
        mostrarModalError(
            _t('admin.featured.save_error_title', null, 'No se ha podido destacar'),
            _t(
                'admin.featured.save_error',
                null,
                'Solo se pueden destacar juegos guardados, con PIN y visibles para el presentador.'
            )
        );
    }
    await refreshFeaturedGameRows();
}

function _fgInstallListeners() {
    if (_areFeaturedRowListenersInstalled) return;
    _areFeaturedRowListenersInstalled = true;
    document.addEventListener('change', event => {
        const checkbox = event.target.closest?.('[data-featured-action="toggle"]');
        if (checkbox) _fgHandleToggle(checkbox);
    });
}

/**
 * Fila «Destacar» (vacía hasta leer la lista) para la sección Presentador de la cabecera.
 * @param {{coverKind: string}} cfg - Configuración de la cabecera del editor
 * @param {{id?: number, name?: string, pin?: string}} entity - Juego cargado (sin id si es nuevo)
 * @returns {string} HTML
 */
function renderFeaturedGameRow(cfg, entity) {
    const gameKind = XiroFeaturedGames.gameKindOfEditor(cfg.coverKind);
    if (!gameKind) return '';
    _fgInstallListeners();
    if (!_isFeaturedRowRefreshQueued) {
        _isFeaturedRowRefreshQueued = true;
        setTimeout(refreshFeaturedGameRows, 0);
    }
    return `<div class="xeh-row xeh-featured" data-featured-row data-game-kind="${gameKind}"
        data-game-id="${escapeHtml(entity.id ?? '')}" data-game-name="${escapeHtml(entity.name ?? '')}" data-game-pin="${escapeHtml(entity.pin ?? '')}"></div>`;
}
