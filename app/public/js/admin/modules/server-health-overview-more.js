/**
 * @fileoverview «Salud del servidor» → Resumen: paneles de caché, sockets y salas, y workers y
 * temporizadores. Los usa _xshOverviewHtml (server-health-overview.js). Requiere server-health-format.js.
 */

const _XSH_MAX_ROOMS = 10;

function _xshCacheBlock(name, cache) {
    const hitRate = _xshToNumber(cache.hitRate);
    return (
        `<div class="xsh-block"><p class="xsh-block__title">${escapeHtml(name)}</p>` +
        _xshMeter({
            label: _t('admin.health.meter.hit_rate'),
            value: `${_xshNum(hitRate, 1)} %`,
            percent: hitRate,
            level: hitRate === null ? 'unknown' : 'ok'
        }) +
        _xshStats([
            { label: _t('admin.health.stat.entries'), value: `${_xshNum(cache.entries)} / ${_xshNum(cache.maxSize)}` },
            { label: _t('admin.health.stat.hits'), value: _xshNum(cache.hits) },
            { label: _t('admin.health.stat.misses'), value: _xshNum(cache.misses) }
        ]) +
        `</div>`
    );
}

function _xshCachePanel(health) {
    const caches = Object.entries((health && health.cache) || {});
    const body = caches.length
        ? caches.map(([name, cache]) => _xshCacheBlock(_t(`admin.health.cache.${name}`), cache || {})).join('')
        : _xshEmpty('admin.health.empty');
    return _xshPanel({ id: 'cache', icon: 'fa-layer-group', title: _t('admin.health.panel.cache'), body });
}

function _xshTable(headers, rows) {
    const head = headers.map(header => `<th scope="col">${escapeHtml(header)}</th>`).join('');
    const body = rows.map(cells => `<tr>${cells.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('');
    return `<table class="xsh-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function _xshSocketsPanel(perf) {
    const sockets = perf && perf.sockets;
    const title = _t('admin.health.panel.sockets');
    if (!sockets) return _xshPanel({ id: 'sockets', icon: 'fa-tower-broadcast', title, body: _xshEmpty('admin.health.empty') });
    const analysis = sockets.analysis || {};
    const segregation = sockets.segregation || {};
    const rooms = Object.entries(sockets.byRoom || {}).slice(0, _XSH_MAX_ROOMS);
    let aside = '';
    if (segregation.enabled !== undefined) {
        const level = segregation.enabled ? 'ok' : 'warn';
        aside = _xshPill(level, _t(segregation.enabled ? 'admin.health.segregation.on' : 'admin.health.segregation.off'));
    }
    const body =
        _xshStats([
            { label: _t('admin.health.stat.sockets'), value: _xshNum(sockets.total) },
            { label: _t('admin.health.stat.rooms'), value: _xshNum(analysis.totalRooms) },
            { label: _t('admin.health.stat.players_in_rooms'), value: _xshNum(analysis.totalPlayersInRooms) },
            { label: _t('admin.health.stat.players_per_game'), value: _xshNum(analysis.averagePlayersPerGame, 1) }
        ]) +
        (rooms.length
            ? _xshTable([_t('admin.health.table.room'), _t('admin.health.table.connections')], rooms.map(([room, count]) => [room, _xshNum(count)]))
            : '');
    return _xshPanel({ id: 'sockets', icon: 'fa-tower-broadcast', title, aside, body });
}

function _xshWorkersPanel(raw) {
    const timers = (raw.health && raw.health.timers) || {};
    const workers = (raw.health && raw.health.workers) || {};
    const orphans = _xshToNumber(raw.perf && raw.perf.timers && raw.perf.timers.orphans) || 0;
    const list = workers.list || [];
    const body =
        _xshStats([
            { label: _t('admin.health.stat.workers'), value: _xshNum(workers.active) },
            { label: _t('admin.health.stat.timers'), value: _xshNum(timers.active) },
            { label: _t('admin.health.stat.intervals'), value: _xshNum(timers.intervals) },
            { label: _t('admin.health.stat.timeouts'), value: _xshNum(timers.timeouts) },
            { label: _t('admin.health.stat.orphans'), value: _xshNum(orphans), level: orphans > 0 ? 'warn' : 'ok' }
        ]) +
        (list.length
            ? _xshTable(
                [_t('admin.health.table.instance'), 'PID'],
                list.map(worker => [worker.instance !== undefined && worker.instance !== null ? worker.instance : '—', worker.pid || '—'])
            )
            : '');
    // A lo ancho: cierra la rejilla (siete paneles) sin dejar un hueco al lado
    return _xshPanel({ id: 'workers', icon: 'fa-server', title: _t('admin.health.panel.workers'), body, wide: true });
}

/**
 * Paneles de caché, sockets y workers.
 * @param {{health?: Object, perf?: Object}} raw
 */
function _xshMorePanelsHtml(raw) {
    return `${_xshCachePanel(raw.health)}${_xshSocketsPanel(raw.perf)}${_xshWorkersPanel(raw)}`;
}
