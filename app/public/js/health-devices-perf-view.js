/**
 * @fileoverview Tabla «Rendimiento en el móvil» de la tarjeta «Dispositivos» del panel de
 * salud: mediana y p95 de cada tiempo medido por los móviles ('client-health'), por tramos,
 * y bloqueos. La lentitud anómala (doble de muestras de más de 500 ms que el resto) se resalta.
 * Usa las utilidades de health-devices-view.js. Expone window.XiroHealthDevicesPerfView y
 * module.exports (Jest).
 */
(function (root) {
    'use strict';

    const view = root.XiroHealthDevicesView;
    const { escapeHtml, label, formatNumber, deviceName, matches } = view.helpers;
    const BUCKET_LABELS = ['≤100 ms', '≤250 ms', '≤500 ms', '≤1 s', '≤2 s', '>2 s'];
    const COLUMNS = [
        ['rtt', 'Latencia de red'],
        ['ack', 'Confirmación de respuesta'],
        ['delivery', 'Llegada de la pregunta'],
        ['render', 'Pintado de la pregunta']
    ];

    function slowNote(summary, anomaly) {
        const params = { rate: formatNumber(summary.slowRate) };
        const slow = label('perf.slow', params, '{rate} % de las muestras tardan más de 500 ms');
        if (anomaly.ratio == null) return `${slow} · ${label('anomaly.only', null, 'Solo en este dispositivo')}`;
        return `${slow} · ${label('anomaly.ratio', { ratio: formatNumber(anomaly.ratio) }, '×{ratio} respecto al resto')}`;
    }

    function latencyCell(device, metric) {
        const summary = device.perf[metric];
        if (!summary) return `<td data-metric="${metric}">—</td>`;
        const value =
            `${escapeHtml(BUCKET_LABELS[summary.p50])} / ${escapeHtml(BUCKET_LABELS[summary.p95])} ` +
            `<span class="device-count">(${escapeHtml(formatNumber(summary.samples))})</span>`;
        const anomaly = (device.anomalies || []).find(item => item.metric === `${metric}_slow`);
        if (!anomaly) return `<td data-metric="${metric}">${value}</td>`;
        const badge = anomaly.ratio == null ? '!' : `×${formatNumber(anomaly.ratio)}`;
        return (
            `<td data-metric="${metric}" class="is-anomaly" title="${escapeHtml(slowNote(summary, anomaly))}">` +
            `${value} <span class="device-badge">${escapeHtml(badge)}</span></td>`
        );
    }

    function perfRow(device) {
        const cells = COLUMNS.map(([metric]) => latencyCell(device, metric)).join('');
        const longTasks = escapeHtml(formatNumber(device.perf.longTasks));
        return (
            `<tr data-dev="${escapeHtml(device.dev)}"><th scope="row">${escapeHtml(deviceName(device))}</th>` +
            `${cells}<td data-metric="longTasks">${longTasks}</td></tr>`
        );
    }

    function headerRow() {
        const heads = COLUMNS.map(
            ([metric, fallback]) => `<th scope="col">${escapeHtml(label('perf.col.' + metric, null, fallback))}</th>`
        ).join('');
        return (
            `<tr><th scope="col">${escapeHtml(label('col.device', null, 'Dispositivo'))}</th>${heads}` +
            `<th scope="col">${escapeHtml(label('perf.col.longTasks', null, 'Bloqueos'))}</th></tr>`
        );
    }

    function hasMeasurements(device) {
        const perf = device.perf || {};
        return COLUMNS.some(([metric]) => perf[metric]) || perf.longTasks > 0;
    }

    /**
     * @param {{devices: Array<Object>}} report Respuesta de /api/health/devices
     * @param {{os?: string, browser?: string}} [filters] Los mismos que la tabla principal
     * @returns {string} HTML escapado
     */
    function renderPerfTable(report, filters = {}) {
        const devices = ((report && report.devices) || []).filter(
            device => matches(device, filters) && hasMeasurements(device)
        );
        if (devices.length === 0) {
            const empty = label('perf.empty', null, 'Aún no hay mediciones de los móviles');
            return `<div class="empty-state">${escapeHtml(empty)}</div>`;
        }
        return (
            `<div class="devices-table-wrap"><table class="devices-table"><thead>${headerRow()}</thead>` +
            `<tbody>${devices.map(perfRow).join('')}</tbody></table></div>`
        );
    }

    const api = { renderPerfTable };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.XiroHealthDevicesPerfView = api;
})(typeof window !== 'undefined' ? window : null);
