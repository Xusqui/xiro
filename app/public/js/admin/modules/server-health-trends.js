/**
 * @fileoverview «Salud del servidor»: evolución de seis medidas mientras la sección está abierta
 * (como mucho las 60 últimas lecturas). Cada serie lleva su valor actual y su mínimo y máximo;
 * la línea es SVG, sin canvas ni librerías. Requiere server-health-format.js.
 */

const _XSH_TREND_MAX = 60;
const _XSH_TREND_W = 160;
const _XSH_TREND_H = 36;

/** Serie → cómo leerla de las respuestas y su unidad. */
const _XSH_TRENDS = [
    { id: 'cpu', unit: '%', read: raw => raw.perf && raw.perf.system && raw.perf.system.cpuPercent },
    { id: 'event_loop', unit: 'ms', read: raw => raw.perf && raw.perf.eventLoop && raw.perf.eventLoop.p99Ms },
    { id: 'heap', unit: 'MB', read: raw => raw.health && raw.health.memory && raw.health.memory.heap && raw.health.memory.heap.usedMB },
    { id: 'players', unit: '', read: raw => _xshTrendPlayers(raw.health) },
    { id: 'db_latency', unit: 'ms', read: raw => raw.health && raw.health.database && raw.health.database.latencyMs },
    { id: 'http', unit: '/min', read: raw => raw.metrics && raw.metrics.http && raw.metrics.http.requests_per_minute }
];

/** Jugadores de todo el clúster; los del worker que responde si aún no hay datos del clúster. */
function _xshTrendPlayers(health) {
    if (!health) return null;
    if (health.cluster) return health.cluster.players;
    return health.players && health.players.connected;
}

function _xshPolyline(values) {
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    const step = _XSH_TREND_W / (values.length - 1);
    return values
        .map((value, i) => `${(i * step).toFixed(1)},${(_XSH_TREND_H - 2 - ((value - min) / span) * (_XSH_TREND_H - 4)).toFixed(1)}`)
        .join(' ');
}

function _xshTrendItem(trend, values) {
    const last = values.length ? values[values.length - 1] : null;
    const unit = trend.unit ? ` <span class="xsh-unit">${escapeHtml(trend.unit)}</span>` : '';
    let chart = `<div class="xsh-trend__empty">${escapeHtml(_t('admin.health.trend.collecting'))}</div>`;
    if (values.length >= 2) {
        const range = _t('admin.health.trend.range', { min: _xshNum(Math.min(...values), 1), max: _xshNum(Math.max(...values), 1) });
        chart =
            `<svg class="xsh-trend__chart" viewBox="0 0 ${_XSH_TREND_W} ${_XSH_TREND_H}" preserveAspectRatio="none" ` +
            `role="img" aria-label="${escapeHtml(range)}"><polyline points="${_xshPolyline(values)}"/></svg>`;
    }
    return (
        `<div class="xsh-trend" data-xsh-trend="${trend.id}"><div class="xsh-trend__head">` +
        `<span>${escapeHtml(_t(`admin.health.trend.${trend.id}`))}</span>` +
        `<span class="xsh-data">${escapeHtml(_xshNum(last, 1))}${unit}</span></div>${chart}</div>`
    );
}

/**
 * Memoria de lecturas de la sección. Se crea al abrirla y se descarta al salir.
 * @returns {{push: function(Object): void, html: function(): string}}
 */
function _xshCreateTrends() {
    const series = Object.fromEntries(_XSH_TRENDS.map(trend => [trend.id, []]));

    function push(raw) {
        _XSH_TRENDS.forEach(trend => {
            const value = _xshToNumber(trend.read(raw || {}));
            if (value === null) return;
            series[trend.id].push(value);
            if (series[trend.id].length > _XSH_TREND_MAX) series[trend.id].shift();
        });
    }

    function html() {
        const items = _XSH_TRENDS.map(trend => _xshTrendItem(trend, series[trend.id])).join('');
        return _xshPanel({
            id: 'trends',
            icon: 'fa-chart-line',
            title: _t('admin.health.panel.trends'),
            aside: `<span class="xsh-aside">${escapeHtml(_t('admin.health.trend.note'))}</span>`,
            body: `<div class="xsh-trends">${items}</div>`,
            wide: true
        });
    }

    return { push, html };
}
