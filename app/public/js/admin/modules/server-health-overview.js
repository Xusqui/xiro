/**
 * @fileoverview «Salud del servidor» → Resumen: servicios, proceso, base de datos y partidas.
 * Caché, sockets y workers están en server-health-overview-more.js. Cada panel dice «sin
 * datos» si su parte de la respuesta no llegó. Requiere server-health-format.js.
 */

function _xshMs(value) {
    return value === undefined || value === null ? '—' : `${_xshNum(value, 1)} ms`;
}

function _xshServiceRow(name, dep) {
    const level = _xshLevel(dep && dep.status);
    const details = dep && dep.details
        ? `<span class="xsh-service__details">${escapeHtml(Object.entries(dep.details).map(([k, v]) => `${k}: ${v}`).join(' · '))}</span>`
        : '';
    return (
        `<li class="xsh-service"><span class="xsh-service__name">${escapeHtml(_xshServiceName(name))}</span>` +
        `${_xshPill(level, _t(`admin.health.status.${level}`))}` +
        `<span class="xsh-data">${escapeHtml(_xshMs(dep && dep.latencyMs))}</span>${details}</li>`
    );
}

function _xshServicesPanel(health) {
    const deps = Object.entries((health && health.dependencies) || {});
    const body = deps.length
        ? `<ul class="xsh-services">${deps.map(([name, dep]) => _xshServiceRow(name, dep)).join('')}</ul>`
        : _xshEmpty('admin.health.empty');
    return _xshPanel({ id: 'services', icon: 'fa-plug', title: _t('admin.health.panel.services'), body });
}

function _xshProcessPanel(raw) {
    const system = (raw.perf && raw.perf.system) || {};
    const loop = (raw.perf && raw.perf.eventLoop) || {};
    const memory = (raw.health && raw.health.memory) || {};
    const heap = memory.heap || {};
    if (!raw.perf && !raw.health) return _xshPanel({ id: 'process', icon: 'fa-microchip', title: _t('admin.health.panel.process'), body: _xshEmpty('admin.health.empty') });
    const [load1, load5, load15] = system.loadavg || [];
    const container = memory.container;
    const containerPercent = _xshToNumber(container?.percentUsed);
    const body =
        _xshStats([
            { label: _t('admin.health.stat.cpu'), value: _xshNum(system.cpuPercent, 1), unit: '%', level: _xshThreshold(system.cpuPercent, 50, 80) },
            { label: _t('admin.health.stat.event_loop'), value: `${_xshNum(loop.p50Ms, 1)} / ${_xshNum(loop.p95Ms, 1)} / ${_xshNum(loop.p99Ms, 1)}`, unit: 'ms', level: _xshThreshold(loop.p99Ms, 10, 50) },
            { label: _t('admin.health.stat.load', { cores: _xshNum(system.cpuCount) }), value: `${_xshNum(load1, 2)} · ${_xshNum(load5, 2)} · ${_xshNum(load15, 2)}` },
            { label: _t('admin.health.stat.requests'), value: _xshNum(raw.metrics && raw.metrics.http && raw.metrics.http.requests_per_minute), unit: '/min' }
        ]) +
        (containerPercent !== null ? _xshMeter({
            label: _t('admin.health.meter.container_memory'),
            value: `${_xshNum(container.usedMB)} / ${_xshNum(container.limitMB)} MB`,
            percent: containerPercent,
            level: container.warning === true ? 'warn' : 'ok'
        }) : '') +
        _xshStats([
            { label: _t('admin.health.stat.js_heap'), value: _xshNum(heap.usedMB), unit: 'MB' },
            { label: 'RSS', value: _xshNum(memory.rss && memory.rss.usedMB), unit: 'MB' },
            { label: _t('admin.health.stat.external'), value: _xshNum(memory.external && memory.external.usedMB), unit: 'MB' }
        ]);
    return _xshPanel({ id: 'process', icon: 'fa-microchip', title: _t('admin.health.panel.process'), body });
}

function _xshDatabasePanel(health) {
    const db = (health && health.database) || null;
    const perf = (health && health.performance) || {};
    const title = _t('admin.health.panel.database');
    if (!db) return _xshPanel({ id: 'database', icon: 'fa-database', title, body: _xshEmpty('admin.health.empty') });
    const level = _xshLevel(db.status);
    const pool = db.pool || {};
    const total = _xshToNumber(pool.total);
    const used = total === null ? null : total - (_xshToNumber(pool.idle) || 0);
    const errors = _xshToNumber(perf.dbErrors) || 0;
    const body =
        _xshStats([
            { label: _t('admin.health.stat.latency'), value: _xshNum(db.latencyMs, 1), unit: 'ms' },
            { label: _t('admin.health.stat.queries'), value: _xshNum(perf.totalDbQueries) },
            { label: _t('admin.health.stat.avg_query'), value: _xshNum(perf.avgDbQueryMs, 1), unit: 'ms' },
            { label: _t('admin.health.stat.db_errors'), value: _xshNum(errors), level: errors > 0 ? 'fail' : 'ok' }
        ]) +
        _xshMeter({
            label: _t('admin.health.meter.pool', { waiting: _xshNum(pool.waiting || 0) }),
            value: `${_xshNum(used)} / ${_xshNum(total)}`,
            percent: total ? (used / total) * 100 : null,
            level: _xshThreshold(total ? (used / total) * 100 : null, 70, 90)
        }) +
        (db.error ? `<p class="xsh-note xsh-note--fail">${escapeHtml(db.error)}</p>` : '');
    const aside = _xshPill(level, _t(`admin.health.status.${level}`));
    return _xshPanel({ id: 'database', icon: 'fa-database', title, aside, body });
}

function _xshGamesPanel(raw) {
    const health = raw.health || {};
    const players = health.players || {};
    const games = health.games || {};
    const cluster = health.cluster || {};
    const metricsPlayers = (raw.metrics && raw.metrics.players) || {};
    const connected = _xshToNumber(cluster.players !== undefined ? cluster.players : players.connected);
    const lobbies = _xshToNumber(cluster.lobbies !== undefined ? cluster.lobbies : games.lobbies);
    const ratio = (value, max) => (value !== null && _xshToNumber(max) ? (value / max) * 100 : null);
    const body =
        _xshMeter({ label: _t('admin.health.meter.players'), value: `${_xshNum(connected)} / ${_xshNum(players.maxPlayers)}`, percent: ratio(connected, players.maxPlayers), level: _xshThreshold(ratio(connected, players.maxPlayers), 70, 90) }) +
        _xshMeter({ label: _t('admin.health.meter.lobbies'), value: `${_xshNum(lobbies)} / ${_xshNum(games.maxLobbies)}`, percent: ratio(lobbies, games.maxLobbies), level: _xshThreshold(ratio(lobbies, games.maxLobbies), 70, 90) }) +
        _xshStats([
            { label: _t('admin.health.stat.games_created'), value: _xshNum(games.totalGamesCreated) },
            { label: _t('admin.health.stat.games_completed'), value: _xshNum(games.totalGamesCompleted) },
            { label: _t('admin.health.stat.connections'), value: _xshNum(metricsPlayers.total_connections_ever) },
            { label: _t('admin.health.stat.disconnections'), value: _xshNum(metricsPlayers.total_disconnections) }
        ]);
    return _xshPanel({ id: 'games', icon: 'fa-gamepad', title: _t('admin.health.panel.games'), body });
}

/**
 * Pestaña Resumen completa.
 * @param {{health?: Object, metrics?: Object, perf?: Object}} raw Respuestas del servidor
 * @param {string} trendsHtml Panel de evolución (server-health-trends.js), ya escapado
 */
function _xshOverviewHtml(raw, trendsHtml) {
    const data = raw || {};
    return (
        `<div class="xsh-grid">${_xshServicesPanel(data.health)}${_xshProcessPanel(data)}${trendsHtml}` +
        `${_xshDatabasePanel(data.health)}${_xshGamesPanel(data)}${_xshMorePanelsHtml(data)}</div>`
    );
}
