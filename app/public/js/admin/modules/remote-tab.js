/**
 * @fileoverview Tab "Juegos en Curso" del panel de administración
 * Muestra las partidas activas y permite abrir el control remoto móvil.
 *
 * Dependencias globales (cargadas antes en admin.html):
 *   getAuthToken(), handleUnauthorized()  ← core/auth.js
 */

/* ── Estado del módulo ───────────────────────────────────────────────────── */

let _remoteRefreshTimer = null;

/* ── Punto de entrada ────────────────────────────────────────────────────── */

/**
 * URL del mando a distancia de una partida.
 * @param {string} sessionId
 * @returns {string}
 */
function remoteControlUrl(sessionId) {
    return `/presentador.html?session_id=${encodeURIComponent(sessionId)}&remote=true`;
}

/**
 * Número de jugadores con su palabra en singular o plural.
 * @param {{playerCount?: number}} session
 * @returns {string}
 */
function liveSessionPlayersText(session) {
    const playerCount = Number(session.playerCount) || 0;
    return playerCount === 1
        ? _t('admin.home.players_one', null, '1 jugador')
        : _t('admin.home.players_many', { n: playerCount }, '{n} jugadores');
}

/**
 * Por dónde va la partida: en el lobby sin empezar o en qué pregunta.
 * @param {{state: string, currentIndex?: number, totalQuestions?: number}} session
 * @returns {string}
 */
function liveSessionProgressText(session) {
    if (session.state === 'lobby') return _t('admin.home.lobby', null, 'En el lobby, sin empezar');
    const position = { n: (session.currentIndex || 0) + 1, total: session.totalQuestions || 0 };
    return _t('admin.home.question_of', position, 'Pregunta {n} de {total}');
}

/**
 * Modo de juego: con sala (presentador y móviles) o en modo solitario (standalone.html).
 * @param {{playMode?: string}} session
 * @returns {string}
 */
function liveSessionModeText(session) {
    return session.playMode === 'standalone'
        ? _t('admin.home.mode_standalone', null, 'Modo solitario')
        : _t('admin.home.mode_lobby', null, 'Con sala');
}

/**
 * Hora a la que empezó la partida, en el idioma de la página; vacío si aún no ha empezado.
 * @param {{startedAt?: number|null}} session
 * @returns {string}
 */
function liveSessionStartText(session) {
    const startedAtMs = Number(session.startedAt);
    if (!startedAtMs) return '';
    const time = new Date(startedAtMs).toLocaleTimeString(document.documentElement.lang || undefined, {
        hour: '2-digit',
        minute: '2-digit'
    });
    return _t('admin.home.started_at', { time }, 'Empezó a las {time}');
}

/**
 * Modo de juego y hora de inicio en una sola línea: «Modo solitario · Empezó a las 18:42».
 * @param {{playMode?: string, startedAt?: number|null}} session
 * @returns {string}
 */
function liveSessionMetaText(session) {
    return [liveSessionModeText(session), liveSessionStartText(session)].filter(Boolean).join(' · ');
}

async function renderVistaRemote() {
    const area = document.getElementById('editorArea');
    if (!area) return;

    stopRemoteRefresh();

    area.innerHTML = _tHtml(`
    <div class="p-6 max-w-3xl mx-auto">
        <div class="flex items-center justify-between gap-3 mb-6">
            <div>
                <h2 class="text-2xl font-bold text-slate-800 flex items-center gap-2">
                    <i class="fas fa-satellite-dish text-green-600"></i>
                    ${_t('admin.remote.title', null, 'Juegos en curso')}
                </h2>
                <p class="text-slate-500 text-sm mt-1">
                    ${_t('admin.remote.subtitle', null, 'Abre "Controlar" en tu móvil para usar el mando a distancia')}
                </p>
            </div>
            <button data-admin-action="reload-remote-sessions"
                class="bg-slate-200 hover:bg-slate-300 text-slate-700 px-4 py-2 rounded-lg
                       font-bold text-sm flex items-center gap-2 transition">
                <i class="fas fa-sync-alt"></i> ${_t('admin.common.refresh', null, 'Actualizar')}
            </button>
        </div>
        <div id="remote-sessions-list">
            <div class="text-slate-400 text-center py-12">
                <i class="fas fa-spinner fa-spin text-3xl mb-3 block"></i>
                <p>${_t('admin.remote.loading', null, 'Cargando sesiones activas...')}</p>
            </div>
        </div>
    </div>`);

    await cargarSesionesActivas();
    _remoteRefreshTimer = setInterval(cargarSesionesActivas, 8000);
}

/* ── Carga de datos ──────────────────────────────────────────────────────── */

async function cargarSesionesActivas() {
    const list = document.getElementById('remote-sessions-list');
    if (!list) {
        stopRemoteRefresh();
        return;
    }

    try {
        const token = getAuthToken();
        const res = await fetch('/api/admin/active-sessions', {
            headers: { Authorization: `Bearer ${token}` }
        });

        if (res.status === 401 || res.status === 403) {
            handleUnauthorized();
            return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        renderSessionsList(data.sessions || []);
    } catch (err) {
        const l2 = document.getElementById('remote-sessions-list');
        if (l2) {
            l2.innerHTML = _tHtml(`
            <div class="text-red-500 text-center py-8">
                <i class="fas fa-exclamation-triangle text-2xl mb-2 block"></i>
                <p>${_escHtml(_t('admin.remote.load_error', { error: err.message }, 'No se pudieron cargar las sesiones: {error}'))}</p>
            </div>`);
        }
    }
}

async function recargarSesionesActivas() {
    await cargarSesionesActivas();
}

function stopRemoteRefresh() {
    if (_remoteRefreshTimer) {
        clearInterval(_remoteRefreshTimer);
        _remoteRefreshTimer = null;
    }
}

/* ── Renderizado ─────────────────────────────────────────────────────────── */

function renderSessionsList(sessions) {
    const list = document.getElementById('remote-sessions-list');
    if (!list) return;

    if (!sessions.length) {
        list.innerHTML = _tHtml(`
        <div class="text-center py-16 text-slate-400">
            <i class="fas fa-tv text-5xl mb-4 opacity-40 block"></i>
            <p class="text-lg font-bold">${_t('admin.remote.empty_title', null, 'No hay partidas activas ahora mismo')}</p>
            <p class="text-sm mt-1">
                ${_t('admin.remote.empty_msg', null, 'Inicia una partida desde el presentador para controlarla aquí')}
            </p>
        </div>`);
        return;
    }

    list.innerHTML = sessions
        .map(s => {
            const stateCss = s.state === 'lobby' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700';
            const url = remoteControlUrl(s.sessionId);
            const sessionIdEsc = _escHtml(s.sessionId);

            return `
        <div class="admin-remote-card bg-white rounded-2xl shadow-sm border border-slate-200 p-5
                    flex items-center justify-between gap-4 mb-3">
            <div class="flex items-center gap-4">
                <div class="admin-remote-card__pin bg-green-100 text-green-700 font-black rounded-xl flex items-center
                            justify-center flex-shrink-0">
                    <span>${_escHtml(s.pin)}</span>
                </div>
                <div>
                    <p class="font-bold text-slate-800">PIN: ${_escHtml(s.pin)}</p>
                    <p class="text-slate-500 text-sm">${_escHtml(liveSessionPlayersText(s))}</p>
                    <p class="text-slate-500 text-sm">${_escHtml(liveSessionMetaText(s))}</p>
                    <span class="inline-block mt-1 px-2 py-0.5 rounded-full
                                 text-xs font-bold ${stateCss}">
                        ${_escHtml(liveSessionProgressText(s))}
                    </span>
                </div>
            </div>
            <div class="admin-remote-card__actions flex gap-2 flex-shrink-0">
                <a href="${url}"
                   class="bg-camaleon-600 hover:bg-camaleon-700 text-white font-bold px-5 py-3
                          rounded-xl flex items-center gap-2 transition whitespace-nowrap">
                    <i class="fas fa-mobile-alt"></i> ${_t('admin.remote.control', null, 'Controlar')}
                </a>
                <button data-admin-action="terminate-remote-session" data-session-id="${sessionIdEsc}"
                   class="bg-red-100 hover:bg-red-200 text-red-700 font-bold px-4 py-3
                          rounded-xl flex items-center gap-2 transition whitespace-nowrap">
                    <i class="fas fa-times-circle"></i> ${_t('admin.remote.end', null, 'Terminar')}
                </button>
            </div>
        </div>`;
        })
        .join('');
}

/* ── Terminar sesión ─────────────────────────────────────────────────────── */

function terminarSesionAdmin(sessionId) {
    mostrarModalConfirmacion(
        `⚠️ ${_t('admin.remote.end_title', null, 'Terminar sesión')}`,
        _escHtml(
            _t(
                'admin.remote.end_confirm',
                { id: sessionId },
                '¿Terminar la sesión {id}? Se expulsará a todos los jugadores.'
            )
        ),
        async () => {
            try {
                const token = getAuthToken();
                const res = await fetch('/api/admin/terminate-session', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ sessionId })
                });

                if (res.status === 401 || res.status === 403) {
                    handleUnauthorized();
                    return;
                }

                const data = await res.json();
                if (data.success) {
                    await cargarSesionesActivas();
                } else {
                    const error = data.error || _t('admin.tools.error_unknown', null, 'Error desconocido');
                    mostrarModalError(
                        _t('admin.common.error_title', null, '❌ Error'),
                        _escHtml(_t('admin.remote.end_error', { error }, 'No se pudo terminar la sesión: {error}')),
                        'error'
                    );
                }
            } catch (err) {
                mostrarModalError(_t('admin.common.error_title', null, '❌ Error'), _escHtml(err.message), 'error');
            }
        }
    );
}

/* ── Utilidades ──────────────────────────────────────────────────────────── */

function _escHtml(str) {
    return String(str).replace(
        /[&<>"']/g,
        c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
}
