/**
 * @fileoverview Diálogo del botón «Terminar» del presentador: reúne en un solo sitio terminar con podio,
 * cerrar sin él o seguir. En la sala de espera solo hay partida que cerrar, no que terminar.
 */

function lobbyOptions({ onClose }) {
    return {
        title: _t('presenter.end.lobby_title', null, '¿Cerrar la sala?'),
        message: _t('presenter.end.lobby_message', null, 'Los jugadores que ya han entrado saldrán de la sala.'),
        actions: [
            { kind: 'close', label: _t('presenter.game.close_lobby', null, 'Cerrar sala'), onSelect: onClose },
            { kind: 'keep', label: _t('presenter.end.keep_lobby', null, 'Seguir en la sala'), onSelect: () => {} }
        ]
    };
}

function gameOptions({ showsPathSummary, onFinish, onClose }) {
    return {
        title: _t('presenter.session.end_title', null, '¿Terminar partida?'),
        message: _t('presenter.end.game_message', null, 'La partida acabará para todos los jugadores.'),
        actions: [
            {
                kind: 'end',
                label: showsPathSummary
                    ? _t('presenter.end.finish_path', null, 'Terminar y ver el camino')
                    : _t('presenter.end.finish_podium', null, 'Terminar y ver el podio'),
                onSelect: onFinish
            },
            {
                kind: 'close',
                label: showsPathSummary
                    ? _t('presenter.end.close_no_path', null, 'Cerrar sin ver el camino')
                    : _t('presenter.end.close_no_podium', null, 'Cerrar sin podio'),
                onSelect: onClose
            },
            { kind: 'keep', label: _t('inactivity.keep', null, 'Seguir jugando'), onSelect: () => {} }
        ]
    };
}

/**
 * @param {Object} options
 * @param {boolean} options.isGameRunning - false en la sala de espera
 * @param {boolean} [options.showsPathSummary] - Juego con decisiones: acaba en el camino, no en el podio
 * @param {Function} options.onFinish - Terminar con la clasificación actual
 * @param {Function} options.onClose - Cerrar la sesión sin más
 */
export function openEndDialog(options) {
    window.XiroClosingDialog.open(options.isGameRunning ? gameOptions(options) : lobbyOptions(options));
}
