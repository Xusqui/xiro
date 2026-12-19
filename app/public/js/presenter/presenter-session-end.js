// Presentador: olvidar la sesión al terminar una partida (juegos normales y Trivial).

/** Al terminar: sin datos de sesión ni ?session= en la URL, para que al reabrir no intente reconectar. */
export function forgetFinishedSession() {
    localStorage.removeItem('xiro_presenter_sessionId');
    localStorage.removeItem('xiro_presenter_pin');
    sessionStorage.removeItem('xiro_presenter_sessionId');
    sessionStorage.removeItem('xiro_presenter_pin');
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('session');
    window.history.replaceState({}, '', cleanUrl);
    console.log('🧹 Sesión limpiada tras fin de juego');
}
