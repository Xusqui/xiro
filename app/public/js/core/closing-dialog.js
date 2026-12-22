/* eslint-disable no-var -- ES5 a propósito: tv.html debe funcionar en WebOS 3.5 (Chromium 38) */
/**
 * @fileoverview Diálogo para cerrar una partida: el aviso por inactividad (inactivity-notice.js) y
 * «Terminar» del presentador. Un botón por salida, con la que conserva la partida resaltada y enfocada.
 * Estilos en css/closing-dialog.css. Solo pinta textos (textContent): nunca HTML recibido.
 */
(function (global) {
    'use strict';

    var OVERLAY_ID = 'xiro-closing-dialog';
    var KEY_ESCAPE = 27;
    var KEY_TAB = 9;

    function createElement(tag, className, text) {
        var element = document.createElement(tag);
        element.className = className;
        if (text) element.textContent = text;
        return element;
    }

    // El foco no sale del diálogo: detrás, Intro avanzaría la pregunta
    function keepFocusInside(event, buttons) {
        var last = buttons.length - 1;
        var edge = event.shiftKey ? buttons[0] : buttons[last];
        if (document.activeElement !== edge) return;
        event.preventDefault();
        buttons[event.shiftKey ? last : 0].focus();
    }

    /**
     * Abre el diálogo (sustituye al que hubiera).
     * @param {Object} options
     * @param {string} options.title
     * @param {string} options.message
     * @param {boolean} [options.withCounter] - Reserva sitio para la cuenta atrás
     * @param {Array<{label: string, kind: string, onSelect: Function}>} options.actions - kind:
     *   'keep' (seguir: resaltada, con el foco y la que elige Escape), 'end' o 'close'
     * @returns {{close: Function, setCounter: Function}}
     */
    function open(options) {
        var previousFocus = document.activeElement;
        var existing = document.getElementById(OVERLAY_ID);
        if (existing) existing.parentNode.removeChild(existing);

        var overlay = createElement('div', 'closing-dialog-veil');
        var card = createElement('div', 'closing-dialog');
        var counter = options.withCounter ? createElement('p', 'closing-dialog-counter') : null;
        var actions = createElement('div', 'closing-dialog-actions');
        var buttons = [];
        var keepAction = null;
        var keepButton = null;

        function close() {
            if (!overlay.parentNode) return;
            overlay.parentNode.removeChild(overlay);
            if (previousFocus && previousFocus.focus) previousFocus.focus();
        }

        function addAction(action) {
            var button = createElement('button', 'closing-dialog-btn closing-dialog-btn-' + action.kind, action.label);
            button.type = 'button';
            button.addEventListener('click', function () {
                close();
                action.onSelect();
            });
            if (action.kind === 'keep') {
                keepAction = action;
                keepButton = button;
            }
            buttons.push(button);
            actions.appendChild(button);
        }

        overlay.id = OVERLAY_ID;
        card.setAttribute('role', 'alertdialog');
        card.setAttribute('aria-modal', 'true');
        card.setAttribute('aria-labelledby', OVERLAY_ID + '-title');
        card.setAttribute('aria-describedby', OVERLAY_ID + '-message');

        var title = createElement('h2', 'closing-dialog-title', options.title);
        var message = createElement('p', 'closing-dialog-message', options.message);
        title.id = OVERLAY_ID + '-title';
        message.id = OVERLAY_ID + '-message';

        card.appendChild(title);
        card.appendChild(message);
        if (counter) {
            // Un lector de pantalla no debe leer cada segundo
            counter.setAttribute('aria-hidden', 'true');
            card.appendChild(counter);
        }
        for (var i = 0; i < options.actions.length; i++) addAction(options.actions[i]);
        card.appendChild(actions);
        overlay.appendChild(card);

        overlay.addEventListener('keydown', function (event) {
            event.stopPropagation();
            if (event.keyCode === KEY_TAB) keepFocusInside(event, buttons);
            if (event.keyCode === KEY_ESCAPE && keepAction) {
                close();
                keepAction.onSelect();
            }
        });

        document.body.appendChild(overlay);
        if (keepButton) keepButton.focus();

        return {
            close: close,
            setCounter: function (value) {
                if (counter) counter.textContent = String(value);
            }
        };
    }

    global.XiroClosingDialog = { open: open };
})(window);
