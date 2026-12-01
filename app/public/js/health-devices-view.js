/**
 * @fileoverview HTML de la tarjeta «Dispositivos» del panel de salud (health.html):
 * una fila por tipo de dispositivo con sus tasas por cada 100 conexiones y las
 * anomalías resaltadas. Datos de GET /api/health/devices (docs/DEVICE_LOGS.md).
 * Solo genera HTML; la carga y los eventos están en health-devices.js.
 * Expone window.XiroHealthDevicesView y module.exports (Jest).
 */
(function (root) {
    'use strict';

    const K = 'health.devices.';
    const METRICS = ['reconnects', 'disconnects_error', 'disconnects_ping', 'warns', 'errors'];
    const OS_NAMES = {
        ios: 'iOS',
        android: 'Android',
        windows: 'Windows',
        macos: 'macOS',
        linux: 'Linux',
        chromeos: 'ChromeOS',
        tizen: 'Tizen',
        webos: 'webOS'
    };
    const BROWSER_NAMES = {
        safari: 'Safari',
        chrome: 'Chrome',
        firefox: 'Firefox',
        edge: 'Edge',
        samsung: 'Samsung Internet',
        opera: 'Opera'
    };
    const CLASS_NAMES = { mobile: 'Móvil', tablet: 'Tableta', desktop: 'Ordenador', tv: 'TV' };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function label(key, params, fallback) {
        const translated = root && typeof root._t === 'function' ? root._t(K + key, params || null, fallback) : fallback;
        return String(translated).replace(/\{(\w+)\}/g, (all, name) =>
            params && params[name] != null ? String(params[name]) : all
        );
    }

    function lang() {
        return (root && root.document && root.document.documentElement.lang) || undefined;
    }

    function formatNumber(value) {
        return value == null ? '—' : Number(value).toLocaleString(lang());
    }

    function osName(os) {
        return OS_NAMES[os] || label('other', null, 'Otro');
    }

    function browserName(browser) {
        return BROWSER_NAMES[browser] || label('other', null, 'Otro');
    }

    function withVersion(name, version) {
        return version == null ? name : `${name} ${version}`;
    }

    function deviceName(device) {
        const className = CLASS_NAMES[device.deviceClass]
            ? label('class.' + device.deviceClass, null, CLASS_NAMES[device.deviceClass])
            : label('other', null, 'Otro');
        return [
            withVersion(osName(device.os), device.osVersion),
            withVersion(browserName(device.browser), device.browserVersion),
            className
        ].join(' · ');
    }

    function anomalyNote(anomaly) {
        return anomaly.ratio == null
            ? label('anomaly.only', null, 'Solo en este dispositivo')
            : label('anomaly.ratio', { ratio: formatNumber(anomaly.ratio) }, '×{ratio} respecto al resto');
    }

    /** Tasa por cada 100 conexiones y, al lado, los casos reales: con 1 conexión, «100» es 1 caso. */
    function rateWithCount(device, metric) {
        const rate = escapeHtml(formatNumber(device.rates && device.rates[metric]));
        const count = device.counts && device.counts[metric];
        return count == null ? rate : `${rate} <span class="device-count">(${escapeHtml(formatNumber(count))})</span>`;
    }

    function metricCell(device, metric) {
        const anomaly = (device.anomalies || []).find(item => item.metric === metric);
        if (!anomaly) return `<td data-metric="${metric}">${rateWithCount(device, metric)}</td>`;
        const badge = anomaly.ratio == null ? '!' : `×${formatNumber(anomaly.ratio)}`;
        return (
            `<td data-metric="${metric}" class="is-anomaly" title="${escapeHtml(anomalyNote(anomaly))}">` +
            `${rateWithCount(device, metric)} <span class="device-badge">${escapeHtml(badge)}</span></td>`
        );
    }

    function rowAttributes(device) {
        const base = `data-dev="${escapeHtml(device.dev)}"`;
        if (!device.lowSample) return base;
        const note = label('low_sample', null, 'Pocas conexiones: las tasas aún no son fiables');
        return `${base} class="is-low-sample" title="${escapeHtml(note)}"`;
    }

    function deviceRow(device) {
        const cells = METRICS.map(metric => metricCell(device, metric)).join('');
        return (
            `<tr ${rowAttributes(device)}><th scope="row">${escapeHtml(deviceName(device))}</th>` +
            `<td data-metric="connections">${escapeHtml(formatNumber(device.counts.connections))}</td>${cells}</tr>`
        );
    }

    function headerRow() {
        const fallbacks = {
            reconnects: 'Reconexiones',
            disconnects_error: 'Errores de red',
            disconnects_ping: 'Sin respuesta',
            warns: 'Avisos',
            errors: 'Errores'
        };
        const metricHeads = METRICS.map(
            metric => `<th scope="col">${escapeHtml(label('col.' + metric, null, fallbacks[metric]))}</th>`
        ).join('');
        return (
            `<tr><th scope="col">${escapeHtml(label('col.device', null, 'Dispositivo'))}</th>` +
            `<th scope="col">${escapeHtml(label('col.connections', null, 'Conexiones'))}</th>${metricHeads}</tr>`
        );
    }

    function summary(report, shown) {
        const anomalous = shown.filter(device => device.anomalies && device.anomalies.length > 0).length;
        const params = {
            types: formatNumber(shown.length),
            connections: formatNumber(report.totals.connections),
            anomalous: formatNumber(anomalous)
        };
        const fallback = '{types} tipos de dispositivo · {connections} conexiones · {anomalous} con valores anómalos';
        return `<p class="devices-summary" data-devices-summary>${escapeHtml(label('summary', params, fallback))}</p>`;
    }

    function matches(device, filters) {
        return (!filters.os || device.os === filters.os) && (!filters.browser || device.browser === filters.browser);
    }

    function byAnomaliesThenConnections(a, b) {
        const anomalyOrder = Number(b.anomalies.length > 0) - Number(a.anomalies.length > 0);
        return anomalyOrder || b.counts.connections - a.counts.connections;
    }

    /**
     * @param {{totals: Object, devices: Array<Object>}} report Respuesta de /api/health/devices
     * @param {{os?: string, browser?: string}} [filters]
     * @returns {string} HTML escapado
     */
    function renderDeviceTable(report, filters = {}) {
        const devices = ((report && report.devices) || [])
            .map(device => ({ ...device, anomalies: device.anomalies || [] }))
            .filter(device => matches(device, filters))
            .sort(byAnomaliesThenConnections);
        if (devices.length === 0) {
            return `<div class="empty-state">${escapeHtml(label('empty', null, 'Sin datos en este periodo'))}</div>`;
        }
        return (
            summary(report, devices) +
            `<div class="devices-table-wrap"><table class="devices-table"><thead>${headerRow()}</thead>` +
            `<tbody>${devices.map(deviceRow).join('')}</tbody></table></div>`
        );
    }

    function uniqueOptions(devices, field, nameOf) {
        const values = [...new Set(devices.map(device => device[field]))];
        return values.map(value => ({ value, label: nameOf(value) })).sort((a, b) => a.label.localeCompare(b.label));
    }

    /**
     * Opciones de los filtros con lo que hay en el informe.
     * @param {{devices: Array<Object>}} report
     * @returns {{os: Array<{value: string, label: string}>, browser: Array<{value: string, label: string}>}}
     */
    function filterOptions(report) {
        const devices = (report && report.devices) || [];
        return { os: uniqueOptions(devices, 'os', osName), browser: uniqueOptions(devices, 'browser', browserName) };
    }

    // Las utilidades también las usa health-devices-perf-view.js (tabla de rendimiento)
    const api = { renderDeviceTable, filterOptions, helpers: { escapeHtml, label, formatNumber, deviceName, matches } };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.XiroHealthDevicesView = api;
})(typeof window !== 'undefined' ? window : null);
