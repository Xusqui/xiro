/**
 * @fileoverview «Salud del servidor» en Configuración → Servidor (bloque Sistema): versión del panel
 * de salud (health.html) dentro del admin, con su sesión (sin volver a pedir credenciales).
 *
 * El refresco solo corre con la sección abierta y la pestaña del navegador visible: se encadena con
 * setTimeout (nunca dos lecturas a la vez) y se para solo al cambiar de sección. Dispositivos no
 * entra en el refresco (se pide al abrirla). Pestañas y filtros: server-health-tabs.js.
 * Requiere server-health-format/-summary/-trends/-overview(-more)/-logs.js, escapeHtml, _t, _tHtml,
 * getAuthToken y _PARAM_SECTIONS.
 */

(function registerHealthSection() {
    if (typeof _PARAM_SECTIONS === 'undefined' || _PARAM_SECTIONS.some(section => section.id === 'salud')) return;
    _PARAM_SECTIONS.push({ id: 'salud', titleKey: 'admin.config.tab.health', icon: 'fa-heart-pulse', color: 'bg-camaleon-600', isHealth: true, keys: [] });
})();

const _XSH_INTERVALS = [0, 10000, 30000, 60000];
const _XSH_DEFAULT_INTERVAL = 10000;
const _XSH_INTERVAL_KEY = 'xiro_admin_health_interval';
const _XSH_FETCH_TIMEOUT_MS = 8000;
const _XSH_ENDPOINTS = { live: '/live', ready: '/ready', health: '/api/health', metrics: '/api/metrics', perf: '/api/health/performance' };

const _xsh = { timer: null, busy: false, raw: {}, trends: null, tab: 'overview', logs: { level: 'all', search: '' }, verdictHtml: '' };

function _xshRoot() {
    return document.getElementById('xsh-root');
}

function _xshInterval() {
    const stored = localStorage.getItem(_XSH_INTERVAL_KEY);
    // Ojo: Number(null) es 0 («en pausa»); sin valor guardado va el de por defecto
    const saved = stored === null ? NaN : Number(stored);
    return _XSH_INTERVALS.includes(saved) ? saved : _XSH_DEFAULT_INTERVAL;
}

async function _xshFetchJson(url) {
    const response = await fetch(url, {
        cache: 'no-cache',
        headers: { Authorization: 'Bearer ' + getAuthToken() },
        signal: AbortSignal.timeout(_XSH_FETCH_TIMEOUT_MS)
    });
    // /ready responde 503 con su JSON cuando el servidor no está listo: también es un dato
    if (!response.ok && response.status !== 503) throw new Error(`HTTP ${response.status}`);
    return response.json();
}

/** Lee todas las respuestas; las que fallan quedan sin dato y su panel lo dice. */
async function _xshFetchAll() {
    const names = Object.keys(_XSH_ENDPOINTS);
    const results = await Promise.allSettled(names.map(name => _xshFetchJson(_XSH_ENDPOINTS[name])));
    return Object.fromEntries(names.map((name, i) => [name, results[i].status === 'fulfilled' ? results[i].value : null]).filter(([, value]) => value));
}

function _xshSlot(name) {
    const root = _xshRoot();
    return root && root.querySelector(`[data-xsh-slot="${name}"]`);
}

function _xshPaint() {
    const verdictHtml = _xshVerdictHtml(_xshVerdict(_xsh.raw));
    // Solo se repinta si cambia: role="status" lo anunciaría en cada lectura
    if (verdictHtml !== _xsh.verdictHtml) {
        _xsh.verdictHtml = verdictHtml;
        _xshSlot('verdict').innerHTML = verdictHtml;
    }
    _xshSlot('figures').innerHTML = _xshFiguresHtml(_xsh.raw);
    const lang = document.documentElement.lang || undefined;
    _xshSlot('updated').textContent = _t('admin.health.updated', { time: new Date().toLocaleTimeString(lang) });
    _xshPaintErrorBadge();
    if (_xsh.tab === 'overview') _xshSlot('overview').innerHTML = _xshOverviewHtml(_xsh.raw, _xsh.trends.html());
    if (_xsh.tab === 'logs') void _xshPaintLogs();
}

/** Una lectura completa. Si ya hay otra en curso, no se solapa. */
async function _xshRefresh() {
    if (_xsh.busy || !_xshRoot()) return;
    _xsh.busy = true;
    try {
        _xsh.raw = await _xshFetchAll();
        _xsh.trends.push(_xsh.raw);
        if (_xshRoot()) _xshPaint();
    } finally {
        _xsh.busy = false;
        _xshSchedule();
    }
}

function _xshStop() {
    clearTimeout(_xsh.timer);
    _xsh.timer = null;
}

/** Programa la siguiente lectura. Fuera de la sección se para; con la pestaña oculta espera. */
function _xshSchedule() {
    _xshStop();
    const interval = _xshInterval();
    if (!interval || !_xshRoot()) return;
    _xsh.timer = setTimeout(() => {
        if (!_xshRoot()) return _xshStop();
        if (document.hidden) return _xshSchedule();
        return void _xshRefresh();
    }, interval);
}

function _xshIntervalOptions() {
    const current = _xshInterval();
    return _XSH_INTERVALS.map(ms => {
        const label = ms ? _t('admin.health.interval.every', { seconds: ms / 1000 }) : _t('admin.health.interval.paused');
        return `<option value="${ms}"${ms === current ? ' selected' : ''}>${escapeHtml(label)}</option>`;
    }).join('');
}

function _xshShellHtml() {
    return (
        `<div id="xsh-root" class="xsh"><header class="xsh-head"><div><h2 class="xsh-title">${escapeHtml(_t('admin.health.title'))}</h2>` +
        `<p class="xsh-subtitle">${escapeHtml(_t('admin.health.subtitle'))}</p></div><div class="xsh-controls">` +
        `<span class="xsh-updated" data-xsh-slot="updated"></span>` +
        `<label class="xsh-field xsh-field--inline"><span>${escapeHtml(_t('admin.health.interval.label'))}</span>` +
        `<select data-xsh-interval>${_xshIntervalOptions()}</select></label>` +
        `<button type="button" class="xsh-btn" data-xsh-refresh><i class="fas fa-rotate-right" aria-hidden="true"></i>` +
        `<span>${escapeHtml(_t('admin.health.refresh'))}</span></button></div></header>` +
        `<div data-xsh-slot="verdict"><div class="xsh-skeleton xsh-skeleton--verdict"></div></div>` +
        `<div data-xsh-slot="figures"><div class="xsh-skeleton xsh-skeleton--figures"></div></div>${_xshTabsHtml()}</div>`
    );
}

/** Pinta la sección en el área de Configuración y empieza a leer. */
function renderServerHealthTab() {
    const area = document.getElementById('config-tab-content');
    if (!area) return;
    _xshStop();
    Object.assign(_xsh, { raw: {}, trends: _xshCreateTrends(), tab: 'overview', verdictHtml: '' });
    area.innerHTML = _xshShellHtml();
    _xshBindEvents(_xshRoot());
    void _xshRefresh();
}

// Al volver a la pestaña del navegador, lectura inmediata (si la sección sigue abierta)
document.addEventListener('visibilitychange', () => {
    if (!document.hidden && _xshRoot() && _xshInterval()) void _xshRefresh();
});
