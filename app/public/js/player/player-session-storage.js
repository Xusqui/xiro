/**
 * @fileoverview Utilidades de storage para sesión de jugador.
 *
 * Cada pestaña guarda su partida en sessionStorage. La copia de localStorage la comparten todas las pestañas y solo
 * sirve para que una pestaña nueva reclame el apodo. Antes solo existía la compartida: una pestaña olvidada de otra
 * partida la borraba al fallar su reconexión y dejaba sin poder reconectar a la pestaña que estaba jugando.
 */

const TAB_SESSION_KEY = 'xiro_tabSession';
const SESSION_SECRET_KEY = 'xiro_sessionSecret';
const SHARED_KEYS = Object.freeze({
    pin: 'xiro_lastPin',
    nickname: 'xiro_lastNickname',
    sessionId: 'xiro_lastSessionId'
});
const SHARED_TEAM_KEYS = Object.freeze(['xiro_lastTeamIndex', 'xiro_lastTeamName']);

function getSharedSessionData() {
    return {
        pin: localStorage.getItem(SHARED_KEYS.pin),
        nickname: localStorage.getItem(SHARED_KEYS.nickname),
        sessionId: localStorage.getItem(SHARED_KEYS.sessionId)
    };
}

/**
 * Partida que se está jugando en esta pestaña.
 * @returns {{pin: string, nickname: string, sessionId: string|null}|null} null si la pestaña no está en ninguna
 */
export function getTabSessionData() {
    const stored = sessionStorage.getItem(TAB_SESSION_KEY);
    if (!stored) return null;
    try {
        const { pin, nickname, sessionId } = JSON.parse(stored);
        return pin && nickname ? { pin, nickname, sessionId: sessionId || null } : null;
    } catch (error) {
        console.warn('[player-session-storage] sesión de la pestaña ilegible, se descarta:', error.name);
        sessionStorage.removeItem(TAB_SESSION_KEY);
        return null;
    }
}

/** Partida de esta pestaña o, si no tiene ninguna, la última de este navegador. */
export function getSavedSessionData() {
    return getTabSessionData() || getSharedSessionData();
}

/**
 * Guarda la partida de esta pestaña, y la copia compartida.
 * @param {{pin: string, nickname: string, sessionId?: string}} session
 */
export function saveSessionData({ pin, nickname, sessionId }) {
    sessionStorage.setItem(TAB_SESSION_KEY, JSON.stringify({ pin, nickname, sessionId: sessionId || null }));
    localStorage.setItem(SHARED_KEYS.pin, pin);
    localStorage.setItem(SHARED_KEYS.nickname, nickname);
    if (sessionId) localStorage.setItem(SHARED_KEYS.sessionId, sessionId);
    else localStorage.removeItem(SHARED_KEYS.sessionId);
}

/** La copia compartida es de otra pestaña si esta tiene partida propia y no coinciden. */
function sharedBelongsToAnotherTab() {
    const own = getTabSessionData();
    if (!own) return false;
    const shared = getSharedSessionData();
    return shared.nickname !== own.nickname || (shared.sessionId || shared.pin) !== (own.sessionId || own.pin);
}

/** Olvida la partida de esta pestaña. La copia compartida solo se borra si no es de otra pestaña. */
export function clearSavedSessionData() {
    if (!sharedBelongsToAnotherTab()) {
        Object.values(SHARED_KEYS).concat(SHARED_TEAM_KEYS).forEach(key => localStorage.removeItem(key));
    }
    // Limpiar marcador per-ventana PERO preservar pid=<uuid> (identidad
    // per-ventana del jugador — ver player-socket-config.js). Si limpiásemos
    // window.name entero, la siguiente carga generaría un nuevo playerId y
    // el servidor trataría al jugador como uno distinto.
    try {
        const cur = window.name || '';
        const pidMatch = /(?:^|\|)pid=([0-9a-f-]{36})/i.exec(cur);
        window.name = pidMatch ? 'pid=' + pidMatch[1] : '';
    } catch (_) {}
    try {
        sessionStorage.removeItem(TAB_SESSION_KEY);
        sessionStorage.removeItem(SESSION_SECRET_KEY);
    } catch (_) {}
}

export function isSameSession(savedSessionId, sessionIdFromUrl) {
    if (!savedSessionId || !sessionIdFromUrl) return false;
    return String(savedSessionId).toUpperCase() === String(sessionIdFromUrl).toUpperCase();
}

/**
 * Marcadores de "esta ventana es la dueña de la sesión": window.name (única
 * forma de storage per-ventana incluso en Chrome incognito, ver comentarios
 * en player-session.js) + el secreto de sesión en sessionStorage.
 */
export function getWindowSessionMarkers() {
    let windowOwnsSession = false;
    try {
        windowOwnsSession = !!(window.name && window.name.startsWith('xiro:'));
    } catch (_) {
        windowOwnsSession = false;
    }
    const tabSessionSecret = sessionStorage.getItem(SESSION_SECRET_KEY);
    return { windowOwnsSession, tabSessionSecret };
}
