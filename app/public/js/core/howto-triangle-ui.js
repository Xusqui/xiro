/**
 * @fileoverview Escenario de la instrucción «triangle» (El Triángulo): un móvil con el mando real del juego
 * (triangle-view.js), el panel de ejemplo de puntos y el panel de pasos, sobre el marco de howto-kit.js. ES5 (lo
 * carga también tv.html). Los textos llegan en `T` (howto-triangle-text.js); nada viene de la base de datos ni del
 * usuario. El guion está en howto-triangle.js.
 */
(function (root) {
    'use strict';

    var Kit = root.XiroHowToKit;
    // Geometría del viewBox del mando (360x400): vértice superior en (30, 70) y lado 300
    var VIEW = { width: 360, height: 400, x: 30, y: 70, side: 300, triangleHeight: 259.8 };

    /**
     * Construye el escenario dentro de `host` y devuelve la API de primitivas.
     * @param {Element} host - Contenedor (se vacía)
     * @param {Object} T - Textos del idioma
     * @returns {Object}
     */
    function createStage(host, T) {
        var inner =
            '<div class="howto-tri-pad"></div>' +
            '<p class="howto-tri-hint">' +
            Kit.esc(T.hint) +
            '</p>' +
            '<div class="howto-footer"><div class="howto-finish howto-tri-send">' +
            Kit.esc(T.btn) +
            '</div></div>';
        var api = Kit.createStage(host, T, inner);
        var pad = api.q('.howto-tri-pad');
        var send = api.q('.howto-tri-send');

        api.setMix = function (mix) {
            pad.innerHTML = root.XiroTriangleView.padSvg({ labels: T.labels, mix: mix, hint: T.touch });
        };
        /** Pone el dedo sobre el punto del triángulo que corresponde a un reparto */
        api.fingerToMix = function (mix) {
            var point = root.XiroTriangle.mixToPoint(mix);
            var scale = Math.min(pad.offsetWidth / VIEW.width, pad.offsetHeight / VIEW.height) || 0;
            var dx = (VIEW.x + point.x * VIEW.side - VIEW.width / 2) * scale;
            var dy = (VIEW.y + point.y * VIEW.triangleHeight - VIEW.height / 2) * scale;
            api.fingerTo(pad, dx, dy);
        };
        api.fingerToSend = function () {
            api.fingerSlow(false);
            api.fingerTo(send);
        };
        api.sendTap = function (on) {
            Kit.toggle(send, 'howto-tap', on);
        };
        api.sendGlow = function (on) {
            Kit.toggle(send, 'howto-glow', on);
        };
        api.reset = function () {
            api.setMix(null);
            send.className = 'howto-finish howto-tri-send';
            api.resetCommon();
        };
        api.setMix(null);
        return api;
    }

    root.XiroHowToUi = root.XiroHowToUi || {};
    root.XiroHowToUi.triangle = { createStage: createStage };
})(typeof window !== 'undefined' ? window : this);
