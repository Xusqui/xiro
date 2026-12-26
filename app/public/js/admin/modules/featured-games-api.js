/**
 * @fileoverview Juegos destacados del selector del presentador, en el panel: llamadas a
 * GET/PUT /api/admin/featured-games y reglas puras de la lista (hasta 4, en orden; un destacado nuevo
 * entra al final). Lo usan la casilla «Destacar» de la cabecera de los editores
 * (featured-games-editor-row.js) y el bloque de Configuración → Interfaz (featured-games-config.js).
 * Ver docs/FEATURED_GAMES.md.
 */

'use strict';

globalThis.XiroFeaturedGames = (() => {
    const API_URL = '/api/admin/featured-games';
    const GAME_KIND_BY_EDITOR = { bank: 'bank', game: 'game', customGame: 'custom', trivial: 'trivial' };
    // Una sola dirección: nada que pueda añadir destinatarios o cabeceras al mailto
    const SINGLE_EMAIL_PATTERN = /^[^\s@,;?&=]+@[^\s@,;?&=]+\.[^\s@,;?&=]+$/;

    /** @param {string} coverKind - cfg.coverKind de la cabecera del editor */
    function gameKindOfEditor(coverKind) {
        return GAME_KIND_BY_EDITOR[coverKind] || null;
    }

    function _sameGame(item, ref) {
        return item.gameKind === ref.gameKind && String(item.gameId) === String(ref.gameId);
    }

    function isFeatured(items, gameKind, gameId) {
        return items.some(item => _sameGame(item, { gameKind, gameId }));
    }

    function toRefs(items) {
        return items.map(item => ({ gameKind: item.gameKind, gameId: Number(item.gameId) }));
    }

    function withRemoved(items, ref) {
        return items.filter(item => !_sameGame(item, ref));
    }

    /**
     * @param {Object[]} items - Destacados actuales, en orden
     * @param {{gameKind: string, gameId: number}} ref - Juego que entra (al final)
     * @param {{gameKind: string, gameId: number}} [replacedRef] - Juego que sale cuando ya hay 4
     */
    function withAdded(items, ref, replacedRef) {
        const kept = replacedRef ? withRemoved(items, replacedRef) : items;
        return [...toRefs(kept), { gameKind: ref.gameKind, gameId: Number(ref.gameId) }];
    }

    function moved(items, index, delta) {
        const target = index + delta;
        if (target < 0 || target >= items.length) return items.slice();
        const reordered = items.slice();
        [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
        return reordered;
    }

    /**
     * Enlace para que un editor pida destacar su juego; vacío si el correo no es una sola dirección.
     * @param {string} email - Correo de contacto (Configuración → Correo / Contacto)
     * @param {string} gameName
     * @param {string} pin
     * @param {string} [subjectTemplate] - Asunto con {game}
     * @returns {string}
     */
    function requestMailtoHref(email, gameName, pin, subjectTemplate = 'Destacar juego: {game}') {
        const address = String(email || '').trim();
        if (!SINGLE_EMAIL_PATTERN.test(address)) return '';
        const game = pin ? `${gameName} (${pin})` : String(gameName || '');
        return `mailto:${address}?subject=${encodeURIComponent(subjectTemplate.replace('{game}', game))}`;
    }

    async function _readJson(response) {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(body.error || `HTTP ${response.status}`);
            error.code = body.code;
            throw error;
        }
        return body;
    }

    /** @returns {Promise<{items: Object[], maxFeatured: number, contactEmail: string}>} */
    async function load() {
        return _readJson(await fetchWithAuth(API_URL, { cache: 'no-store' }));
    }

    /**
     * @param {{gameKind: string, gameId: number}[]} refs - Lista completa, en orden
     * @returns {Promise<{items: Object[], maxFeatured: number, contactEmail: string}>}
     */
    async function save(refs) {
        const response = await fetchWithAuth(API_URL, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: toRefs(refs) })
        });
        const payload = await _readJson(response);
        document.dispatchEvent(new CustomEvent('xiro:featured-games-changed', { detail: payload }));
        return payload;
    }

    return { gameKindOfEditor, isFeatured, toRefs, withAdded, withRemoved, moved, requestMailtoHref, load, save };
})();
