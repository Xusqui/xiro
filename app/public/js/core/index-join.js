/* eslint-disable no-var -- ES5 a propósito: la portada debe funcionar en webOS 3.5 */
/**
 * @fileoverview Portada: panel «¿Tienes el ID de sesión?». Revisa el formato del ID antes de salir
 * de la portada (el aviso queda junto al campo, con lo escrito) y, mientras abre jugador.html,
 * dice «Buscando partida…» bajo el campo, el botón gira y no admite un segundo envío. El texto
 * no va dentro del botón: lo ensanchaba y el campo cortaba el ID escrito. Si el ID tiene buen formato
 * pero no existe, lo detecta jugador.html, que es quien habla con el servidor.
 */
(function () {
    'use strict';

    // Mismo formato que sessionIdSchema (validation/primitives.js): PIN-XXXX
    var SESSION_ID_FORMAT = /^[A-Z0-9]{4,10}-\d{4}$/;
    var ERROR_ID = 'join-error';
    var STATUS_ID = 'join-status';
    var IDLE_ICON = 'fas fa-arrow-right';
    var BUSY_ICON = 'fas fa-spinner fa-spin';

    var form = document.querySelector('form.join-panel');
    if (!form) return;
    var input = form.querySelector('input[name="session"]');
    var button = form.querySelector('button[type="submit"]');
    var buttonIcon = button.querySelector('i');
    var errorBox = document.getElementById(ERROR_ID);
    var statusLine = document.getElementById(STATUS_ID);
    var isBusy = false;

    function translate(key, fallbackValue) {
        return typeof window._t === 'function' ? window._t(key, null, fallbackValue) : fallbackValue;
    }

    /** Quita los espacios y pasa a mayúsculas: el ID se copia a mano desde una pantalla. */
    function normalizeSessionId(rawValue) {
        return String(rawValue || '')
            .replace(/\s+/g, '')
            .toUpperCase();
    }

    function errorTextFor(sessionId) {
        if (!sessionId) {
            return translate('index.player.join.error_empty', 'Escribe el ID que aparece en la pantalla del presentador.');
        }
        if (!SESSION_ID_FORMAT.test(sessionId)) {
            return translate(
                'index.player.join.error_format',
                'Revisa el ID. Es como ABC123-4567 y aparece en la pantalla del presentador.'
            );
        }
        return '';
    }

    function showError(message) {
        errorBox.textContent = message;
        errorBox.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
    }

    function clearError() {
        errorBox.hidden = true;
        input.removeAttribute('aria-invalid');
    }

    function setBusy(busy) {
        isBusy = busy;
        button.disabled = busy;
        if (busy) form.setAttribute('aria-busy', 'true');
        else form.removeAttribute('aria-busy');
        if (buttonIcon) buttonIcon.className = busy ? BUSY_ICON : IDLE_ICON;
        statusLine.textContent = busy ? translate('index.player.join.searching', 'Buscando partida…') : '';
        statusLine.hidden = !busy;
    }

    form.addEventListener('submit', function (event) {
        if (isBusy) {
            event.preventDefault();
            return;
        }
        var sessionId = normalizeSessionId(input.value);
        input.value = sessionId;
        var message = errorTextFor(sessionId);
        if (message) {
            event.preventDefault();
            showError(message);
            return;
        }
        clearError();
        setBusy(true);
    });

    input.addEventListener('input', clearError);

    // Al volver atrás, el navegador puede restaurar la página tal cual: el botón no debe seguir ocupado
    window.addEventListener('pageshow', function (event) {
        if (event.persisted) setBusy(false);
    });
})();
