import { clearSavedSessionData } from './player-session-storage.js?v=20270101120000';

const CONCLUDED_KEY = 'xiro_game_concluded';
const CONCLUDED_PAGE = '/juego-concluido.html';
const PRESENTER_FINISHED_PAGE = '/juego-finalizado-presentador.html';
const CLOSE_TAB_DELAY_MS = 6000;

export function markGameConcluded() {
    localStorage.setItem(CONCLUDED_KEY, String(Date.now()));
}

function clearGameConcluded() {
    localStorage.removeItem(CONCLUDED_KEY);
}

/**
 * Sale de la partida sin dejarla en el historial: «Atrás» no vuelve a ella y el navegador puede cerrar la pestaña
 * (en general solo lo permite si no hay más páginas en su historial).
 */
export function goToConcludedPage() {
    window.location.replace(CONCLUDED_PAGE);
}

/** Como goToConcludedPage, cuando el presentador cierra la partida antes de terminarla. */
export function goToPresenterFinishedPage() {
    window.location.replace(PRESENTER_FINISHED_PAGE);
}

export function redirectIfConcluded() {
    if (!localStorage.getItem(CONCLUDED_KEY)) return false;
    goToConcludedPage();
    return true;
}

/**
 * Páginas finales: olvida la partida e intenta cerrar la pestaña a los pocos segundos. Si el navegador no lo permite,
 * la página se queda como está; no tiene conexión con el servidor, así que no puede reconectar.
 */
export function initConcludedPage() {
    clearSavedSessionData();
    clearGameConcluded();
    setTimeout(() => window.close(), CLOSE_TAB_DELAY_MS);
}
