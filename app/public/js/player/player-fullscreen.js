/**
 * @fileoverview Pantalla completa del jugador al entrar a la partida.
 *
 * Solo funciona donde el navegador la permite (Chrome de Android, iPad). Safari de iPhone no
 * tiene la API: allí la página solo se ve sin barra si se abre desde la pantalla de inicio.
 * Debe llamarse dentro del gesto del usuario (clic o Enter); fuera de él el navegador la rechaza.
 */

const TOUCH_QUERY = '(pointer: coarse)';
const STANDALONE_QUERY = '(display-mode: standalone)';

function isTouchDevice(win) {
    return Boolean(win.matchMedia && win.matchMedia(TOUCH_QUERY).matches);
}

function isInstalledWebApp(win) {
    const isStandaloneDisplay = Boolean(win.matchMedia && win.matchMedia(STANDALONE_QUERY).matches);
    return isStandaloneDisplay || Boolean(win.navigator && win.navigator.standalone);
}

function warnRejected(error) {
    console.warn('[player-fullscreen] el navegador rechazó la pantalla completa:', error && error.name);
}

/**
 * Pide pantalla completa sin barra de navegación si el dispositivo es táctil, la API existe y
 * la página no está ya a pantalla completa ni instalada en inicio. Un rechazo solo se registra.
 * @param {Document} [doc] - Documento (inyectable para tests)
 * @param {Window} [win] - Ventana (inyectable para tests)
 * @returns {boolean} true si se hizo la petición
 */
export function requestPlayerFullscreen(doc = document, win = window) {
    if (!isTouchDevice(win) || isInstalledWebApp(win) || doc.fullscreenElement) {
        return false;
    }
    const root = doc.documentElement;
    if (typeof root.requestFullscreen === 'function') {
        const request = root.requestFullscreen({ navigationUI: 'hide' });
        if (request && typeof request.catch === 'function') request.catch(warnRejected);
        return true;
    }
    if (typeof root.webkitRequestFullscreen === 'function') {
        root.webkitRequestFullscreen();
        return true;
    }
    return false;
}
