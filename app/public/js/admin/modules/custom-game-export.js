// Exportar un juego personalizado completo como .xirogame (GET /api/custom-games/:id/export):
// botón de la tarjeta (solo juegos propios), fila del editor junto a «Exportar a PDF» y descarga.
// Formato y avisos: docs/CUSTOM_GAME_PACKAGE.md.

const XIROGAME_FALLBACK_NAME = 'juego.xirogame';

/**
 * Botón de icono de la tarjeta del juego, entre «PDF» y «Borrar». Sin él si el juego es de otro
 * usuario: el servidor tampoco lo deja exportar.
 * @param {number} gameId - ID del juego
 * @param {boolean} canModify - Si el juego es del usuario (o es admin)
 * @returns {string} HTML del botón, o '' si no puede exportarlo
 */
function customGameExportCardButtonHtml(gameId, canModify) {
    if (!canModify) return '';
    const label = escapeHtml(_t('admin.custom.btn_export_game', null, 'Exportar juego'));
    return `
                                    <button type="button" data-admin-click="exportarJuegoXirogame(${Number(gameId)})"
                                        class="bg-slate-100 hover:bg-slate-200 text-slate-700 w-12 h-12 rounded-xl font-bold transition flex items-center justify-center"
                                        title="${label}" aria-label="${label}">
                                        <i class="fas fa-file-export" aria-hidden="true"></i>
                                    </button>`;
}

/**
 * Fila del editor con «Exportar a PDF» y «Exportar juego» en dos columnas (solo con el juego guardado).
 * @param {{id: number|null, name: string}} game - Juego del editor
 * @returns {string} HTML de la fila, o '' si el juego aún no existe
 */
function customGameExportRowHtml(game) {
    if (!game.id) return '';
    const id = Number(game.id);
    const base =
        'w-full text-white px-6 py-4 rounded-2xl font-bold text-lg transition shadow-xl flex items-center justify-center gap-3 transform hover:-translate-y-1 active:scale-95';
    return `
            <div class="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button type="button" data-admin-click="exportarJuegoAPDF(${id}, '${escapeHtml(jsStringContent(game.name))}')" class="${base} bg-plum-600 hover:bg-plum-700 shadow-plum-200">
                    <i class="fas fa-file-pdf text-xl" aria-hidden="true"></i> ${_t('admin.custom.btn_export_pdf', null, 'EXPORTAR A PDF')}
                </button>
                <button type="button" data-admin-click="exportarJuegoXirogame(${id})" class="${base} bg-slate-600 hover:bg-slate-700">
                    <i class="fas fa-file-export text-xl" aria-hidden="true"></i> ${_t('admin.custom.btn_export_game_upper', null, 'EXPORTAR JUEGO')}
                </button>
            </div>`;
}

/** Nombre del adjunto que manda el servidor (ya en ASCII), o el de reserva. */
function _xirogameFileName(disposition) {
    const match = /filename="([^"]+)"/.exec(disposition || '');
    return match ? match[1] : XIROGAME_FALLBACK_NAME;
}

/** Descarga un Blob con un enlace temporal (los <a download> no mandan la sesión, por eso fetch). */
function _saveXirogameBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
        URL.revokeObjectURL(url);
        link.remove();
    }, 1000);
}

async function _xirogameErrorMessage(res) {
    if (res.status === 413) {
        return _t('admin.custom.package.too_large', null, 'El juego ocupa más de 100 MB con sus imágenes y audios');
    }
    const body = await res.json().catch(() => ({}));
    return body.error || _t('admin.custom.package.export_error', null, 'No se ha podido exportar el juego');
}

function _showXirogameExported(warningCount) {
    if (warningCount > 0) {
        const text = _t(
            'admin.custom.package.export_warnings',
            { n: warningCount },
            'Juego exportado. {n} imagen(es) o audio(s) no se han podido incluir: el archivo dice cuáles y dónde.'
        );
        mostrarModalError(_t('admin.custom.package.export_title', null, 'Exportar juego'), text, 'warning');
        return;
    }
    mostrarModalError(
        _t('admin.custom.package.export_title', null, 'Exportar juego'),
        _t('admin.custom.package.export_done', null, 'Juego exportado'),
        'success'
    );
}

async function _runXirogameExport(gameId, saveBlob) {
    const errorTitle = _t('admin.common.error_title', null, '❌ Error');
    let res;
    try {
        res = await fetchWithAuth(`/api/custom-games/${Number(gameId)}/export`, { method: 'GET' });
    } catch {
        mostrarModalError(
            errorTitle,
            _t('admin.common.error_server', null, 'Error de conexión con el servidor'),
            'error'
        );
        return;
    }
    // Contraseña de lanzamiento sin liberar: se pide y se exporta cifrado con ella (launch-protection-files.js)
    if (res.status === 409 && typeof requestProtectedXirogameExport === 'function') {
        res = await requestProtectedXirogameExport(gameId, res);
        if (!res) return;
    }
    if (!res.ok) {
        mostrarModalError(errorTitle, await _xirogameErrorMessage(res), 'error');
        return;
    }
    saveBlob(await res.blob(), _xirogameFileName(res.headers.get('Content-Disposition')));
    _showXirogameExported(Number(res.headers.get('X-Xiro-Export-Warnings')) || 0);
}

/** Guarda con la barra común y exporta solo si el guardado salió bien (si no, la barra lo dice). */
async function _saveThenExportXirogame(gameId, saveBlob) {
    await triggerSaveBarSave();
    if (isSaveBarDirty()) return;
    await _runXirogameExport(gameId, saveBlob);
}

/**
 * Botón «Exportar juego». En el editor con cambios sin guardar pregunta antes: se exporta lo
 * guardado en el servidor, no lo que hay en pantalla.
 * @param {number} gameId - ID del juego
 * @param {Object} [deps] - Para los tests
 * @param {function(Blob, string): void} [deps.saveBlob] - Descarga del archivo
 * @returns {Promise<void>}
 */
async function exportarJuegoXirogame(gameId, deps = {}) {
    const saveBlob = deps.saveBlob || _saveXirogameBlob;
    const editorDirty = Boolean(document.getElementById('savebar')) && isSaveBarDirty();
    if (!editorDirty) {
        await _runXirogameExport(gameId, saveBlob);
        return;
    }
    mostrarModalConfirmacion(
        _t('admin.unsaved.title', null, '⚠️ Cambios sin guardar'),
        _t(
            'admin.custom.package.unsaved',
            null,
            'Hay cambios sin guardar. Se exporta el juego guardado: ¿guardar antes?'
        ),
        () => _saveThenExportXirogame(gameId, saveBlob),
        null,
        _t('admin.custom.package.save_and_export', null, 'Guardar y exportar'),
        _t('admin.common.cancel', null, 'Cancelar')
    );
}
