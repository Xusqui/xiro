/**
 * @fileoverview Historial completo de versiones (Configuración → Actualizaciones → «Historial de versiones»).
 * Reutiliza el modal de novedades en modo solo lectura: mismas piezas de update-changelog-view.js y el cierre,
 * foco y teclado de update-changelog.js, que comparten el estado _uclState.
 */

const _UH_URL = '/api/admin/update/history';

/**
 * Genera el cuerpo del historial: lo publicado y aún no instalado, la marca «Estás aquí» y todo lo anterior.
 * @param {Object} history - Respuesta de GET /api/admin/update/history
 * @returns {string} HTML del cuerpo del modal
 */
function _uhContentHtml(history) {
    if (!history.available) return _uclUnavailableHtml('admin.updates.history.unavailable_body');
    const entries = history.newer.map(_uclEntryHtml).join('')
        + _uclHereHtml(history.current)
        + history.older.map(_uclEntryHtml).join('');
    return `<ol class="xuc-rail">${entries}</ol>`;
}

/**
 * Genera el modal en estado de carga.
 * @param {string} current - Versión instalada
 * @returns {string} HTML del modal
 */
function _uhDialogHtml(current) {
    return `
        <div class="xuc-overlay xiro-admin-overlay" data-i18n-skip="true">
            <section class="xuc-dialog" role="dialog" aria-modal="true" aria-labelledby="xuc-title">
                <header class="xuc-head">
                    <div>
                        <h2 id="xuc-title" class="xuc-title">${_t('admin.updates.history.title')}</h2>
                        <p class="xuc-route">${_t('admin.updates.history.installed', { version: `<strong>${escapeHtml(current)}</strong>` })}</p>
                    </div>
                    <button type="button" class="xuc-close" data-update-action="changelog-close" aria-label="${escapeHtml(_t('admin.updates.changelog.close'))}">
                        <i class="fas fa-times" aria-hidden="true"></i>
                    </button>
                </header>
                <div id="xuc-body" class="xuc-body" tabindex="0" aria-labelledby="xuc-title">${_uclLoadingHtml()}</div>
                <footer class="xuc-foot">
                    <div class="xuc-actions xuc-actions--end">
                        <button type="button" class="xuc-btn" data-update-action="changelog-close">${_t('admin.updates.changelog.close')}</button>
                    </div>
                </footer>
            </section>
        </div>`;
}

/**
 * Carga el historial; si GitHub no responde, enseña el enlace al fichero.
 * @param {Object} state - Estado del modal abierto al pedir la carga
 * @param {string} current - Versión instalada
 * @returns {Promise<void>}
 */
async function _uhLoad(state, current) {
    let history;
    try {
        history = await _uclFetch(_UH_URL);
        if (!history.success) throw new Error(history.code || 'UPDATE_HISTORY_FAILED');
    } catch (err) {
        console.warn('No se pudo cargar el historial de versiones:', err.message);
        history = { current, available: false };
    }
    if (state === _uclState) document.getElementById('xuc-body').innerHTML = _uhContentHtml(history);
}

/**
 * Abre el historial desde el botón de la tarjeta de versión.
 * @param {HTMLButtonElement} opener - Botón con data-current
 * @returns {void}
 */
function _uhOpen(opener) {
    if (_uclState) return;
    const current = opener.dataset.current || '';

    const overlay = _uclMountOverlay(_uhDialogHtml(current));
    const state = { overlay, opener };
    _uclState = state;
    document.getElementById('xuc-body').focus();
    _uhLoad(state, current);
}
