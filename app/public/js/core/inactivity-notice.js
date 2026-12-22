/* eslint-disable no-var -- ES5 a propósito: tv.html debe funcionar en WebOS 3.5 (Chromium 38) */
/**
 * @fileoverview «¿Sigues ahí?»: cuenta atrás de 60 s antes de cerrar una partida sin actividad. La decide el
 * servidor (sockets/services/InactivityMonitor.js) y la recibe quien dirige: presentador, mando, TV o el
 * jugador en solitario. Repite el tiempo restante cada pocos segundos; aquí solo se pinta.
 */
(function (global) {
    'use strict';

    var REPAINT_MS = 250;

    /**
     * Escucha los avisos en el socket que dirige la partida.
     * @param {Object} socket - Socket.IO con rol de presentador
     * @param {{onClose: Function}} options - onClose: qué hace esta pantalla con «Cerrar ahora»
     */
    function attach(socket, options) {
        var dialog = null;
        var closesAt = 0;
        var repaintTimer = null;

        function hide() {
            clearInterval(repaintTimer);
            repaintTimer = null;
            if (dialog) dialog.close();
            dialog = null;
        }

        function repaint() {
            dialog.setCounter(Math.max(0, Math.ceil((closesAt - Date.now()) / 1000)));
        }

        function keepPlaying() {
            hide();
            socket.emit('keep-session-alive');
        }

        function closeNow() {
            hide();
            options.onClose();
        }

        function show() {
            dialog = global.XiroClosingDialog.open({
                title: _t('inactivity.title', null, '¿Sigues ahí?'),
                message: _t(
                    'inactivity.message',
                    null,
                    'Hace rato que no hay actividad. La partida se cerrará al terminar la cuenta atrás.'
                ),
                withCounter: true,
                actions: [
                    { kind: 'close', label: _t('inactivity.close', null, 'Cerrar ahora'), onSelect: closeNow },
                    { kind: 'keep', label: _t('inactivity.keep', null, 'Seguir jugando'), onSelect: keepPlaying }
                ]
            });
            repaintTimer = setInterval(repaint, REPAINT_MS);
        }

        socket.on('inactivity-warning', function (data) {
            closesAt = Date.now() + ((data && data.remainingMs) || 0);
            if (!dialog) show();
            repaint();
        });
        socket.on('inactivity-cleared', hide);
        socket.on('game-abandoned', hide);
        socket.on('disconnect', hide);
    }

    global.XiroInactivityNotice = { attach: attach };
})(window);
