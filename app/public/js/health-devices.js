/**
 * @fileoverview Tarjeta «Dispositivos» del panel de salud: pide GET /api/health/devices
 * y pinta la tabla con XiroHealthDevicesView. Solo se pide al abrir la página, al
 * cambiar el periodo, al pulsar «Actualizar» o al iniciar sesión: nunca en el
 * refresco periódico del panel, para no cargar Redis durante las partidas.
 * Expone module.exports (Jest); en el navegador se inicia solo.
 */
(function (root) {
    'use strict';

    const state = { period: '24h', report: null, requestId: 0 };

    function byId(id) {
        return root.document.getElementById(id);
    }

    function translate(key, fallback) {
        return typeof root._t === 'function' ? root._t(key, null, fallback) : fallback;
    }

    function showMessage(key, fallback) {
        const message = root.document.createElement('div');
        message.className = 'empty-state';
        message.textContent = translate(key, fallback);
        byId('devicesBody').replaceChildren(message);
    }

    function currentFilters() {
        return { os: byId('devicesOs').value || undefined, browser: byId('devicesBrowser').value || undefined };
    }

    function render() {
        if (!state.report) return;
        const filters = currentFilters();
        byId('devicesBody').innerHTML = root.XiroHealthDevicesView.renderDeviceTable(state.report, filters);
        byId('devicesPerfBody').innerHTML = root.XiroHealthDevicesPerfView.renderPerfTable(state.report, filters);
    }

    /** Deja la opción «Todos» y añade las del informe, conservando la elegida si sigue existiendo. */
    function fillSelect(select, options) {
        const chosen = select.value;
        while (select.options.length > 1) select.remove(1);
        for (const option of options) select.add(new Option(option.label, option.value));
        select.value = options.some(option => option.value === chosen) ? chosen : '';
    }

    function fillFilters() {
        const options = root.XiroHealthDevicesView.filterOptions(state.report);
        fillSelect(byId('devicesOs'), options.os);
        fillSelect(byId('devicesBrowser'), options.browser);
    }

    async function fetchReport(period) {
        const response = await root.fetch(`/api/health/devices?period=${encodeURIComponent(period)}`, {
            cache: 'no-cache'
        });
        if (response.status === 401 || response.status === 403) return { unauthorized: true };
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return { report: await response.json() };
    }

    /** Pide el informe del periodo elegido. Una respuesta tardía de un periodo anterior se descarta. */
    async function load() {
        const requestId = ++state.requestId;
        showMessage('health.empty.loading', 'Cargando...');
        try {
            const result = await fetchReport(state.period);
            if (requestId !== state.requestId) return;
            if (result.unauthorized) return showMessage('health.devices.login', 'Inicia sesión para ver los dispositivos');
            state.report = result.report;
            fillFilters();
            render();
        } catch (error) {
            if (requestId !== state.requestId) return;
            root.console.warn('Device stats load failed', error);
            showMessage('health.devices.error', 'No se pudieron cargar las estadísticas de dispositivos');
        }
    }

    function init() {
        byId('devicesPeriod').addEventListener('change', event => {
            state.period = event.target.value;
            void load();
        });
        byId('devicesOs').addEventListener('change', render);
        byId('devicesBrowser').addEventListener('change', render);
        byId('btnDevicesRefresh').addEventListener('click', () => void load());
        root.document.addEventListener('health:authenticated', () => void load());
        void load();
    }

    const api = { init };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else if (root.document.readyState === 'loading') {
        root.document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window);
