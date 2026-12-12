/**
 * @fileoverview «Salud del servidor»: pestañas Resumen / Dispositivos / Registros (patrón WAI-ARIA
 * tabs, con flechas), la carga bajo demanda de Dispositivos (vistas de health-devices*-view.js) y los
 * filtros de los logs. Requiere server-health.js, server-health-page-speed.js y server-health-logs.js.
 */

const _XSH_TABS = [
    { id: 'overview', icon: 'fa-gauge-high' },
    { id: 'devices', icon: 'fa-mobile-screen-button' },
    { id: 'logs', icon: 'fa-scroll' }
];
const _XSH_SEARCH_DEBOUNCE_MS = 300;
const _xshDevices = { period: '24h', report: null, requestId: 0 };

function _xshTabsHtml() {
    const tabs = _XSH_TABS.map(({ id, icon }, i) => {
        const badge = id === 'logs' ? '<span class="xsh-tab__badge" data-xsh-slot="error-badge" hidden></span>' : '';
        return (
            `<button type="button" role="tab" class="xsh-tab" id="xsh-tab-${id}" data-xsh-tab="${id}" aria-controls="xsh-tabpanel-${id}" ` +
            `aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><i class="fas ${icon}" aria-hidden="true"></i>` +
            `<span>${escapeHtml(_t(`admin.health.tab.${id}`))}</span>${badge}</button>`
        );
    }).join('');
    const panels = _XSH_TABS.map(({ id }, i) =>
        `<div role="tabpanel" id="xsh-tabpanel-${id}" aria-labelledby="xsh-tab-${id}" class="xsh-tabpanel"${i ? ' hidden' : ''}>${_xshTabPanelHtml(id)}</div>`
    ).join('');
    return `<div class="xsh-tabs" role="tablist" aria-label="${escapeHtml(_t('admin.health.title'))}">${tabs}</div>${panels}`;
}

function _xshSelect(attr, label, options) {
    const items = options.map(([value, text]) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`).join('');
    return `<label class="xsh-field"><span>${escapeHtml(label)}</span><select ${attr}>${items}</select></label>`;
}

function _xshTabPanelHtml(id) {
    if (id === 'overview') return '<div data-xsh-slot="overview"><div class="xsh-skeleton xsh-skeleton--grid"></div></div>';
    if (id === 'logs') {
        return `<div data-xsh-slot="errors"></div><section class="xsh-panel xsh-panel--wide" aria-labelledby="xsh-logs-title">` +
            `<header class="xsh-panel__head"><h3 id="xsh-logs-title"><i class="fas fa-terminal" aria-hidden="true"></i>${escapeHtml(_t('admin.health.panel.logs'))}</h3></header>` +
            `${_xshLogsToolbarHtml(_xsh.logs)}<div data-xsh-slot="logs" aria-live="off"></div></section>`;
    }
    const periods = ['24h', '7d', '30d'].map(period => [period, _t(`health.devices.period.${period}`)]);
    return `<section class="xsh-panel xsh-panel--wide" aria-labelledby="xsh-devices-title"><header class="xsh-panel__head">` +
        `<h3 id="xsh-devices-title"><i class="fas fa-mobile-screen-button" aria-hidden="true"></i>${escapeHtml(_t('health.devices.card'))}</h3></header>` +
        `<div class="xsh-toolbar">${_xshSelect('data-xsh-devices-period', _t('health.devices.period_label'), periods)}` +
        `${_xshSelect('data-xsh-devices-os', _t('health.devices.filter.os_label'), [['', _t('health.devices.filter.all_os')]])}` +
        `${_xshSelect('data-xsh-devices-browser', _t('health.devices.filter.browser_label'), [['', _t('health.devices.filter.all_browsers')]])}</div>` +
        `<p class="xsh-note">${escapeHtml(_t('health.devices.legend'))}</p><div data-xsh-slot="devices"></div>` +
        `<h4 class="xsh-subhead">${escapeHtml(_t('health.devices.perf.title'))}</h4><p class="xsh-note">${escapeHtml(_t('health.devices.perf.legend'))}</p>` +
        `<div data-xsh-slot="devices-perf"></div>` +
        `<h4 class="xsh-subhead">${escapeHtml(_t('health.speed.title'))}</h4><p class="xsh-note">${escapeHtml(_t('health.speed.legend'))}</p>` +
        `<div data-xsh-slot="page-speed"></div></section>`;
}

function _xshPaintErrorBadge() {
    const badge = _xshSlot('error-badge');
    const total = (_xsh.raw.metrics && _xsh.raw.metrics.errors && _xsh.raw.metrics.errors.total) || 0;
    if (!badge) return;
    badge.hidden = total === 0;
    badge.textContent = _xshNum(total);
    badge.setAttribute('aria-label', _t('admin.health.errors.total', { count: _xshNum(total) }));
}

/** Pinta errores y pide los logs. No repinta si hay metadatos abiertos: se cerrarían al leerlos. */
async function _xshPaintLogs() {
    const errorsSlot = _xshSlot('errors');
    if (errorsSlot) errorsSlot.innerHTML = _xshErrorsHtml(_xsh.raw.metrics);
    const slot = _xshSlot('logs');
    if (!slot || slot.querySelector('details[open]')) return;
    try {
        const html = _xshLogsHtml(await _xshFetchJson(_xshLogsUrl(_xsh.logs)));
        if (_xshSlot('logs')) _xshSlot('logs').innerHTML = html;
    } catch (error) {
        console.warn('Server health logs failed', error);
        slot.innerHTML = `<p class="xsh-empty xsh-empty--fail">${escapeHtml(_t('admin.health.logs.error'))}</p>`;
    }
}

function _xshDevicesFilters() {
    const root = _xshRoot();
    return { os: root.querySelector('[data-xsh-devices-os]').value || undefined, browser: root.querySelector('[data-xsh-devices-browser]').value || undefined };
}

function _xshPaintDevices() {
    if (!_xshDevices.report || !_xshRoot()) return;
    const filters = _xshDevicesFilters();
    _xshSlot('devices').innerHTML = window.XiroHealthDevicesView.renderDeviceTable(_xshDevices.report, filters);
    _xshSlot('devices-perf').innerHTML = window.XiroHealthDevicesPerfView.renderPerfTable(_xshDevices.report, filters);
}

function _xshFillDeviceSelect(select, options) {
    const chosen = select.value;
    while (select.options.length > 1) select.remove(1);
    options.forEach(option => select.add(new Option(option.label, option.value)));
    select.value = options.some(option => option.value === chosen) ? chosen : '';
}

/** Pide el informe de dispositivos del periodo elegido; una respuesta tardía de otro periodo se descarta. */
async function _xshLoadDevices() {
    void _xshLoadPageSpeed(_xshDevices.period);
    const requestId = ++_xshDevices.requestId;
    _xshSlot('devices').innerHTML = '<div class="xsh-skeleton xsh-skeleton--table"></div>';
    try {
        const report = await _xshFetchJson(`/api/health/devices?period=${encodeURIComponent(_xshDevices.period)}`);
        if (requestId !== _xshDevices.requestId || !_xshRoot()) return;
        _xshDevices.report = report;
        const options = window.XiroHealthDevicesView.filterOptions(report);
        _xshFillDeviceSelect(_xshRoot().querySelector('[data-xsh-devices-os]'), options.os);
        _xshFillDeviceSelect(_xshRoot().querySelector('[data-xsh-devices-browser]'), options.browser);
        _xshPaintDevices();
    } catch (error) {
        if (requestId !== _xshDevices.requestId || !_xshRoot()) return;
        console.warn('Server health devices failed', error);
        _xshSlot('devices').innerHTML = `<p class="xsh-empty xsh-empty--fail">${escapeHtml(_t('health.devices.error'))}</p>`;
    }
}

function _xshSelectTab(id, focus = false) {
    _xsh.tab = id;
    _xshRoot().querySelectorAll('[role="tab"]').forEach(tab => {
        const selected = tab.dataset.xshTab === id;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (selected && focus) tab.focus();
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    });
    if (id === 'overview') _xshSlot('overview').innerHTML = _xshOverviewHtml(_xsh.raw, _xsh.trends.html());
    if (id === 'logs') void _xshPaintLogs();
    if (id === 'devices' && !_xshDevices.report) void _xshLoadDevices();
}

function _xshOnTabKey(event) {
    const order = _XSH_TABS.map(tab => tab.id);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const index = order.indexOf(_xsh.tab);
    let next = null;
    if (step) next = order[(index + step + order.length) % order.length];
    if (event.key === 'Home') next = order[0];
    if (event.key === 'End') next = order[order.length - 1];
    if (!next) return;
    event.preventDefault();
    _xshSelectTab(next, true);
}

function _xshOnChange(event) {
    const target = event.target;
    if (target.matches('[data-xsh-interval]')) {
        localStorage.setItem(_XSH_INTERVAL_KEY, target.value);
        _xshSchedule();
    } else if (target.matches('[data-xsh-devices-period]')) {
        _xshDevices.period = target.value;
        void _xshLoadDevices();
    } else if (target.matches('[data-xsh-devices-os], [data-xsh-devices-browser]')) {
        _xshPaintDevices();
    } else if (target.matches('[data-xsh-logs-level]')) {
        _xsh.logs.level = target.value;
        void _xshPaintLogs();
    }
}

/** Conecta clics, cambios, teclado y búsqueda de la sección (delegados en su raíz). */
function _xshBindEvents(root) {
    let searchTimer = null;
    _xshDevices.report = null;
    root.addEventListener('click', event => {
        const tab = event.target.closest('[data-xsh-tab]');
        if (tab) _xshSelectTab(tab.dataset.xshTab);
        if (event.target.closest('[data-xsh-refresh]')) void (_xsh.tab === 'devices' ? _xshLoadDevices() : _xshRefresh());
    });
    root.addEventListener('change', _xshOnChange);
    root.querySelector('[role="tablist"]').addEventListener('keydown', _xshOnTabKey);
    root.addEventListener('input', event => {
        if (!event.target.matches('[data-xsh-logs-search]')) return;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            _xsh.logs.search = event.target.value.trim();
            void _xshPaintLogs();
        }, _XSH_SEARCH_DEBOUNCE_MS);
    });
}
