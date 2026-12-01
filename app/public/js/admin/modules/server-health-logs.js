/**
 * @fileoverview «Salud del servidor» → Registros: errores recientes (de /api/metrics) y logs en
 * vivo (GET /api/health/logs), con los metadatos de cada línea plegados en un <details>.
 * Requiere server-health-format.js.
 */

const _XSH_LOG_LEVELS = ['error', 'warn', 'info', 'http', 'debug'];
const _XSH_LOG_LIMIT = 200;
// Campos que ya se ven en la fila: no se repiten en los metadatos
const _XSH_LOG_OWN_FIELDS = ['timestamp', 'level', 'message'];

function _xshTime(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return '';
    const lang = document.documentElement.lang || undefined;
    const text = date.toLocaleString(lang, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return `<time class="xsh-data" datetime="${escapeHtml(timestamp)}">${escapeHtml(text)}</time>`;
}

/**
 * Errores recientes.
 * @param {{errors?: {total?: number, recent?: Array<Object>}}} metrics Respuesta de /api/metrics
 */
function _xshErrorsHtml(metrics) {
    const errors = (metrics && metrics.errors) || {};
    const recent = errors.recent || [];
    const aside = `<span class="xsh-aside">${escapeHtml(_t('admin.health.errors.total', { count: _xshNum(errors.total || 0) }))}</span>`;
    const body = recent.length
        ? `<ul class="xsh-events">${recent
            .map(error => `<li>${_xshTime(error.timestamp)}<span>${escapeHtml(error.message || error.error || '')}</span></li>`)
            .join('')}</ul>`
        : `<p class="xsh-empty xsh-empty--ok">${_xshIcon('ok')}${escapeHtml(_t('admin.health.errors.none'))}</p>`;
    return _xshPanel({ id: 'errors', icon: 'fa-bug', title: _t('admin.health.panel.errors'), aside, body, wide: true });
}

function _xshLogMetadata(metadata) {
    const extra = Object.fromEntries(Object.entries(metadata || {}).filter(([key]) => !_XSH_LOG_OWN_FIELDS.includes(key)));
    if (Object.keys(extra).length === 0) return '';
    return (
        `<details class="xsh-log__meta"><summary>${escapeHtml(_t('admin.health.logs.details'))}</summary>` +
        `<pre>${escapeHtml(JSON.stringify(extra, null, 2))}</pre></details>`
    );
}

function _xshLogRow(log) {
    const level = _XSH_LOG_LEVELS.includes(log.level) ? log.level : 'info';
    return (
        `<li class="xsh-log" data-xsh-log="${level}">${_xshTime(log.timestamp)}` +
        `<span class="xsh-log__level">${escapeHtml(level)}</span>` +
        `<div class="xsh-log__body"><p class="xsh-log__message">${escapeHtml(log.message)}</p>${_xshLogMetadata(log.metadata)}</div></li>`
    );
}

/**
 * Lista de logs.
 * @param {{logs?: Array<Object>}} logsData Respuesta de /api/health/logs
 */
function _xshLogsHtml(logsData) {
    const logs = (logsData && logsData.logs) || [];
    if (logs.length === 0) return `<p class="xsh-empty">${escapeHtml(_t('admin.health.logs.none'))}</p>`;
    return `<ol class="xsh-logs">${logs.map(_xshLogRow).join('')}</ol>`;
}

/**
 * URL de los logs con los filtros. Un nivel desconocido no se manda.
 * @param {{level: string, search: string}} filters
 */
function _xshLogsUrl({ level, search }) {
    let url = `/api/health/logs?limit=${_XSH_LOG_LIMIT}`;
    if (_XSH_LOG_LEVELS.includes(level)) url += `&level=${level}`;
    if (search) url += `&search=${encodeURIComponent(search)}`;
    return url;
}

/** Barra de filtros de los logs (nivel y búsqueda). */
function _xshLogsToolbarHtml(filters) {
    const options = ['all', ..._XSH_LOG_LEVELS]
        .map(level => `<option value="${level}"${filters.level === level ? ' selected' : ''}>${escapeHtml(_t(`admin.health.logs.level.${level}`))}</option>`)
        .join('');
    return (
        `<div class="xsh-toolbar"><label class="xsh-field"><span>${escapeHtml(_t('admin.health.logs.level'))}</span>` +
        `<select data-xsh-logs-level>${options}</select></label>` +
        `<label class="xsh-field xsh-field--grow"><span>${escapeHtml(_t('admin.health.logs.search'))}</span>` +
        `<input type="search" data-xsh-logs-search value="${escapeHtml(filters.search)}" ` +
        `placeholder="${escapeHtml(_t('admin.health.logs.search_placeholder'))}" autocomplete="off" spellcheck="false"></label></div>`
    );
}
