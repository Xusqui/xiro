/**
 * @fileoverview Aviso breve en pantalla cuando un equipo «Oyente» completa las 6 insignias del
 * Trivial: no gana, la partida sigue. Lo usan presentador, TV y móvil (evento
 * trivial-listener-completed). El texto ya llega traducido; se pinta con textContent.
 *
 * Para webOS 3.5 (tv.html): ES5 puro y CSS de época (sin inset, var() ni gap), estilos en el
 * propio elemento para no depender de la hoja de cada página.
 * Expone window.XiroListenerNotice y module.exports (Jest).
 */
/* eslint-disable no-var -- ES5 para la TV webOS 3.5 */
(function (root) {
    'use strict';

    var NOTICE_ID = 'listener-notice';
    var VISIBLE_MS = 6000;
    var NOTICE_STYLE =
        'position:fixed;top:16px;left:50%;-webkit-transform:translateX(-50%);transform:translateX(-50%);' +
        'z-index:9999;max-width:90%;padding:12px 20px;border-radius:12px;background:#1e1b2e;color:#fff;' +
        'border:2px solid rgba(255,255,255,0.35);box-shadow:0 6px 18px rgba(0,0,0,0.45);' +
        'font-size:18px;font-weight:700;line-height:1.3;text-align:center';
    var hideTimer = null;

    function noticeElement() {
        var element = document.getElementById(NOTICE_ID);
        if (element) return element;
        element = document.createElement('div');
        element.id = NOTICE_ID;
        element.setAttribute('role', 'status');
        element.setAttribute('aria-live', 'polite');
        element.style.cssText = NOTICE_STYLE;
        document.body.appendChild(element);
        return element;
    }

    /**
     * Muestra el aviso (o lo sustituye si ya hay uno) y lo oculta al cabo de VISIBLE_MS.
     * @param {string} message - Texto ya traducido; nunca se interpreta como HTML
     */
    function show(message) {
        if (typeof document === 'undefined' || !document.body) return;
        var element = noticeElement();
        element.textContent = String(message);
        element.style.display = 'block';
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(function () {
            element.style.display = 'none';
            hideTimer = null;
        }, VISIBLE_MS);
    }

    var api = { show: show, VISIBLE_MS: VISIBLE_MS };
    root.XiroListenerNotice = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
