/**
 * @fileoverview Piezas comunes de «Salud del servidor» (Configuración → Servidor): niveles de
 * estado, formato de números y tiempo, y el HTML de pastillas, medidores, cifras y paneles.
 * Todo texto que llega del servidor se escapa. Requiere escapeHtml (core/state.js) y _t.
 * Lo usan server-health-summary.js, -overview.js, -logs.js y server-health.js.
 */

/** Icono Font Awesome de cada nivel: el estado nunca va solo en color. */
const _XSH_LEVEL_ICONS = {
    ok: 'fa-circle-check',
    warn: 'fa-triangle-exclamation',
    fail: 'fa-circle-xmark',
    unknown: 'fa-circle-question'
};
const _XSH_SERVICE_NAMES = { database: 'PostgreSQL', redis: 'Redis', socketio: 'Socket.IO' };
const _XSH_OK = ['healthy', 'ready', 'alive', 'ok'];
const _XSH_WARN = ['degraded', 'slow'];
const _XSH_FAIL = ['unhealthy', 'not_ready', 'error', 'shutting_down'];

/**
 * Nivel de un estado del servidor.
 * @param {unknown} status p. ej. 'healthy', 'degraded', 'not_ready'
 * @returns {'ok'|'warn'|'fail'|'unknown'}
 */
function _xshLevel(status) {
    const value = String(status || '').toLowerCase();
    if (_XSH_OK.includes(value)) return 'ok';
    if (_XSH_WARN.includes(value)) return 'warn';
    if (_XSH_FAIL.includes(value)) return 'fail';
    return 'unknown';
}

/**
 * Nivel de una medida con umbrales: por debajo de warn bien, por debajo de crit aviso.
 * @returns {'ok'|'warn'|'fail'|'unknown'}
 */
function _xshThreshold(value, warn, crit) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'unknown';
    if (value < warn) return 'ok';
    return value < crit ? 'warn' : 'fail';
}

/** Número del servidor (o texto numérico) a número, o null. */
function _xshToNumber(value) {
    const number = typeof value === 'number' ? value : Number.parseFloat(value);
    return Number.isFinite(number) ? number : null;
}

/**
 * Número con el formato del idioma de la página; raya si no hay dato.
 * @param {unknown} value
 * @param {number} [digits=0] Decimales como máximo
 */
function _xshNum(value, digits = 0) {
    const number = _xshToNumber(value);
    if (number === null) return '—';
    const lang = document.documentElement.lang || undefined;
    return number.toLocaleString(lang, { maximumFractionDigits: digits });
}

/** Tiempo activo legible: días y horas, horas y minutos, o minutos. */
function _xshUptime(seconds) {
    const total = _xshToNumber(seconds);
    if (total === null) return '—';
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    if (days > 0) return _t('admin.health.uptime.days', { days, hours });
    if (hours > 0) return _t('admin.health.uptime.hours', { hours, minutes });
    return _t('admin.health.uptime.minutes', { minutes });
}

function _xshIcon(level) {
    return `<i class="fas ${_XSH_LEVEL_ICONS[level] || _XSH_LEVEL_ICONS.unknown}" aria-hidden="true"></i>`;
}

/** Pastilla de estado: icono + texto en el color del nivel. */
function _xshPill(level, text) {
    return `<span class="xsh-pill xsh-pill--${level}">${_xshIcon(level)}${escapeHtml(text)}</span>`;
}

/**
 * Medidor horizontal con su etiqueta y su valor.
 * @param {{label: string, value: string, percent: number|null, level?: string}} meter
 */
function _xshMeter({ label, value, percent, level = 'ok' }) {
    const known = typeof percent === 'number' && Number.isFinite(percent);
    const width = known ? Math.max(0, Math.min(100, percent)) : 0;
    const aria = known ? `role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(width)}"` : '';
    return (
        `<div class="xsh-meter xsh-meter--${level}"><div class="xsh-meter__head"><span>${escapeHtml(label)}</span>` +
        `<span class="xsh-data">${escapeHtml(value)}</span></div>` +
        `<div class="xsh-meter__track" ${aria} aria-label="${escapeHtml(label)}">` +
        `<span class="xsh-meter__fill" style="width:${width}%"></span></div></div>`
    );
}

/**
 * Lista de cifras: etiqueta encima, valor en mono con su unidad.
 * @param {Array<{label: string, value: string, unit?: string, level?: string}>} items
 */
function _xshStats(items) {
    const rows = items.map(({ label, value, unit, level }) => {
        const tone = level && level !== 'ok' ? ` class="xsh-stat--${level}"` : '';
        const unitHtml = unit ? ` <span class="xsh-unit">${escapeHtml(unit)}</span>` : '';
        return `<div${tone}><dt>${escapeHtml(label)}</dt><dd class="xsh-data">${escapeHtml(value)}${unitHtml}</dd></div>`;
    });
    return `<dl class="xsh-stats">${rows.join('')}</dl>`;
}

/**
 * Panel del resumen. El cuerpo ya viene escapado.
 * @param {{id: string, icon: string, title: string, aside?: string, body: string, wide?: boolean}} panel
 */
function _xshPanel({ id, icon, title, aside = '', body, wide = false }) {
    const headingId = `xsh-panel-${id}`;
    return (
        `<section class="xsh-panel${wide ? ' xsh-panel--wide' : ''}" aria-labelledby="${headingId}">` +
        `<header class="xsh-panel__head"><h3 id="${headingId}"><i class="fas ${icon}" aria-hidden="true"></i>` +
        `${escapeHtml(title)}</h3>${aside}</header>${body}</section>`
    );
}

/** Nombre legible de una dependencia del servidor (database → PostgreSQL). */
function _xshServiceName(name) {
    return _XSH_SERVICE_NAMES[name] || name;
}

/** Texto de un panel sin datos. */
function _xshEmpty(key) {
    return `<p class="xsh-empty">${escapeHtml(_t(key))}</p>`;
}
