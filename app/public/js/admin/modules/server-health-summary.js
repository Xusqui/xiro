/**
 * @fileoverview «Salud del servidor»: veredicto general (con los motivos) y franja de cifras clave.
 * El veredicto combina el estado que da el servidor, el de cada dependencia y avisos propios de
 * CPU, bucle de eventos y memoria. Jugadores y partidas son los de todo el clúster (health.cluster);
 * los del worker que responde solo si aún no hay datos del clúster. Requiere server-health-format.js.
 */

const _XSH_RANK = { ok: 0, warn: 1, fail: 2 };
// Umbrales de aviso (no de fallo): el servidor sigue funcionando, pero conviene mirarlo
const _XSH_CPU_WARN = 80;
const _XSH_EVENT_LOOP_WARN_MS = 50;
const _XSH_HEAP_WARN = 85;

function _xshWorse(a, b) {
    return (_XSH_RANK[b] || 0) > (_XSH_RANK[a] || 0) ? b : a;
}

function _xshDependencyIssues(dependencies) {
    return Object.entries(dependencies || {})
        .map(([name, dep]) => ({ name, dep, level: _xshLevel(dep && dep.status) }))
        .filter(({ level }) => level === 'warn' || level === 'fail')
        .map(({ name, dep, level }) => ({
            level,
            text: _t('admin.health.issue.dependency', {
                name: _xshServiceName(name),
                status: _t(`admin.health.status.${level}`),
                latency: dep.latencyMs !== undefined ? dep.latencyMs : '—'
            })
        }));
}

function _xshResourceIssues(raw) {
    const issues = [];
    const cpu = _xshToNumber(raw.perf && raw.perf.system && raw.perf.system.cpuPercent);
    const loop = _xshToNumber(raw.perf && raw.perf.eventLoop && raw.perf.eventLoop.p99Ms);
    const heap = _xshToNumber(raw.health && raw.health.memory && raw.health.memory.heap && raw.health.memory.heap.percentUsed);
    if (cpu !== null && cpu >= _XSH_CPU_WARN) issues.push(['admin.health.issue.cpu', Math.round(cpu)]);
    if (loop !== null && loop >= _XSH_EVENT_LOOP_WARN_MS) issues.push(['admin.health.issue.event_loop', Math.round(loop)]);
    if (heap !== null && heap >= _XSH_HEAP_WARN) issues.push(['admin.health.issue.heap', Math.round(heap)]);
    return issues.map(([key, value]) => ({ level: 'warn', text: _t(key, { value }) }));
}

/**
 * Veredicto general.
 * @param {{live?: Object, ready?: Object, health?: Object, perf?: Object}} raw Respuestas del servidor
 * @returns {{level: 'ok'|'warn'|'fail'|'unknown', issues: string[]}}
 */
function _xshVerdict(raw) {
    if (!raw || (!raw.health && !raw.ready && !raw.live)) {
        return { level: 'unknown', issues: [_t('admin.health.issue.no_data')] };
    }
    const found = _xshDependencyIssues(raw.health && raw.health.dependencies).concat(_xshResourceIssues(raw));
    const readyLevel = raw.ready ? _xshLevel(raw.ready.status) : 'unknown';
    if (readyLevel === 'fail') found.unshift({ level: 'fail', text: _t('admin.health.issue.not_ready') });
    const serverLevel = raw.health ? _xshLevel(raw.health.status) : 'unknown';
    const level = found.reduce((worst, issue) => _xshWorse(worst, issue.level), _xshWorse('ok', serverLevel));
    return { level, issues: found.map(issue => issue.text) };
}

/** Veredicto con icono, texto y motivos. Se anuncia con role="status" (cortés, sin interrumpir). */
function _xshVerdictHtml(verdict) {
    const items = verdict.issues.map(issue => `<li>${escapeHtml(issue)}</li>`).join('');
    return (
        `<div class="xsh-verdict xsh-verdict--${verdict.level}" data-xsh-verdict="${verdict.level}" role="status">` +
        `<span class="xsh-verdict__icon">${_xshIcon(verdict.level)}</span><div class="xsh-verdict__text">` +
        `<p class="xsh-verdict__title">${escapeHtml(_t(`admin.health.verdict.${verdict.level}`))}</p>` +
        `${items ? `<ul class="xsh-verdict__issues">${items}</ul>` : ''}</div></div>`
    );
}

function _xshPick(primary, fallback) {
    return primary !== undefined && primary !== null ? primary : fallback;
}

function _xshFigure(name, label, value) {
    return `<div data-xsh-figure="${name}"><dt>${escapeHtml(_t(label))}</dt><dd class="xsh-data">${value}</dd></div>`;
}

/**
 * Franja de cifras clave: jugadores, partidas, salas de espera, tiempo activo y workers.
 * @param {{health?: Object}} raw
 */
function _xshFiguresHtml(raw) {
    const health = (raw && raw.health) || {};
    const cluster = health.cluster || {};
    const players = health.players || {};
    const games = health.games || {};
    const connected = escapeHtml(_xshNum(_xshPick(cluster.players, players.connected)));
    const max = _xshToNumber(players.maxPlayers);
    const playersText = max === null ? connected : `${connected} <span class="xsh-unit">/ ${_xshNum(max)}</span>`;
    return (
        `<dl class="xsh-figures">` +
        _xshFigure('players', 'admin.health.figure.players', playersText) +
        _xshFigure('games', 'admin.health.figure.games', escapeHtml(_xshNum(_xshPick(cluster.games, games.active)))) +
        _xshFigure('lobbies', 'admin.health.figure.lobbies', escapeHtml(_xshNum(_xshPick(cluster.lobbies, games.lobbies)))) +
        _xshFigure('uptime', 'admin.health.figure.uptime', escapeHtml(_xshUptime(health.uptime))) +
        _xshFigure('workers', 'admin.health.figure.workers', escapeHtml(_xshNum(health.workers && health.workers.active))) +
        `</dl>`
    );
}
