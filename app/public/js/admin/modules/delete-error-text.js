/**
 * @fileoverview Texto del modal de error cuando el servidor rechaza un borrado del admin.
 * mostrarModalError pinta con innerHTML y el mensaje puede llevar nombres de juegos escritos por
 * usuarios, así que todo sale escapado. Si un banco está en uso (BANK_IN_USE), la lista de juegos
 * se traduce aquí a partir de params; el servidor ya la recorta y envía el total.
 */

/** Clave y texto de reserva de cada tipo de juego que puede usar un banco. */
const DELETE_ERROR_GAME_LABELS = {
    mix: ['admin.banks.delete_in_use_mix', 'Mezcla de preguntas «{name}»'],
    custom: ['admin.banks.delete_in_use_custom', 'Juego personalizado «{name}»']
};

/**
 * Texto plano «banco en uso» con la lista de juegos traducida.
 * @param {{ games: Array<{ type: string, name: string }>, total?: number }} params - params del servidor
 * @returns {string} Texto sin escapar
 */
function bankInUseText(params) {
    const labels = params.games.map(({ type, name }) => {
        const [key, fallback] = DELETE_ERROR_GAME_LABELS[type] || DELETE_ERROR_GAME_LABELS.custom;
        return _t(key, { name }, fallback);
    });
    const hidden = Number(params.total) - params.games.length;
    const more = hidden > 0 ? ` ${_t('admin.banks.delete_in_use_more', { count: hidden }, 'y {count} más')}` : '';
    return _t(
        'admin.banks.error_in_use',
        { games: labels.join(', ') + more },
        'No se puede eliminar un banco que está siendo usado en un juego. Juegos afectados: {games}.'
    );
}

/**
 * HTML escapado para mostrarModalError con el rechazo del servidor a un borrado.
 * @param {Object|null} body - Cuerpo JSON de la respuesta ({ error, message, code, params })
 * @param {string} fallback - Texto si el servidor no envía mensaje
 * @returns {string} Texto escapado, seguro para innerHTML
 */
function deleteErrorHtml(body, fallback) {
    const params = body && body.params;
    if (body && body.code === 'BANK_IN_USE' && params && Array.isArray(params.games)) {
        return escapeHtml(bankInUseText(params));
    }
    return escapeHtml((body && (body.error || body.message)) || fallback);
}
