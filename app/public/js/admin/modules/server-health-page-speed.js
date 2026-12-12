/**
 * @fileoverview «Salud del servidor» → Dispositivos: velocidad de carga de las páginas medida en los
 * navegadores de los usuarios (GET /api/health/page-speed, docs/PERFORMANCE.md). Cada casilla es el
 * porcentaje de cargas buenas; en rojo, las que no llegan al 75 %. Requiere server-health.js.
 */

const _XSH_SPEED_METRICS = ['ready', 'fcp', 'lcp', 'ttfb', 'inp', 'cls'];
const _XSH_SPEED_CLASSES = ['mobile', 'tablet', 'desktop', 'tv'];
let _xshSpeedRequestId = 0;

function _xshSpeedCell(metric, summary) {
    if (!summary) return `<td data-metric="${metric}">—</td>`;
    const anomaly = summary.isSlow ? ' class="is-anomaly"' : '';
    return (
        `<td data-metric="${metric}"${anomaly}>${escapeHtml(_xshNum(summary.goodRate))} % ` +
        `<span class="device-count">(${escapeHtml(_xshNum(summary.samples))})</span></td>`
    );
}

function _xshSpeedRow(row) {
    const deviceKey = _XSH_SPEED_CLASSES.includes(row.deviceClass) ? `class.${row.deviceClass}` : 'other';
    const name = `${_t(`health.speed.page.${row.page}`)} · ${_t(`health.devices.${deviceKey}`)}`;
    const cells = _XSH_SPEED_METRICS.map(metric => _xshSpeedCell(metric, row.metrics[metric])).join('');
    return `<tr><th scope="row">${escapeHtml(name)}</th>${cells}</tr>`;
}

/**
 * @param {{pages: Array<Object>}} report Respuesta de /api/health/page-speed
 * @returns {string} HTML escapado
 */
function _xshPageSpeedHtml(report) {
    if (report.pages.length === 0) return `<p class="xsh-empty">${escapeHtml(_t('health.speed.empty'))}</p>`;
    const heads = ['page', ..._XSH_SPEED_METRICS]
        .map(column => `<th scope="col">${escapeHtml(_t(`health.speed.col.${column}`))}</th>`)
        .join('');
    return (
        `<div class="devices-table-wrap"><table class="devices-table"><thead><tr>${heads}</tr></thead>` +
        `<tbody>${report.pages.map(_xshSpeedRow).join('')}</tbody></table></div>`
    );
}

/**
 * Pide y pinta la velocidad del periodo; una respuesta tardía de otro periodo se descarta.
 * @param {'24h'|'7d'|'30d'} period
 * @returns {Promise<void>}
 */
async function _xshLoadPageSpeed(period) {
    const requestId = ++_xshSpeedRequestId;
    const isCurrent = () => requestId === _xshSpeedRequestId && _xshSlot('page-speed');
    _xshSlot('page-speed').innerHTML = '<div class="xsh-skeleton xsh-skeleton--table"></div>';
    try {
        const report = await _xshFetchJson(`/api/health/page-speed?period=${encodeURIComponent(period)}`);
        // El 503 de «sin Redis» llega como JSON, no como excepción
        if (!Array.isArray(report.pages)) throw new Error(report.code || 'Invalid page speed report');
        if (isCurrent()) _xshSlot('page-speed').innerHTML = _xshPageSpeedHtml(report);
    } catch (error) {
        console.warn('Server health page speed failed', error);
        if (!isCurrent()) return;
        _xshSlot('page-speed').innerHTML = `<p class="xsh-empty xsh-empty--fail">${escapeHtml(_t('health.speed.error'))}</p>`;
    }
}
