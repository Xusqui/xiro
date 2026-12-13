window.TVApp = window.TVApp || {};
/**
 * Tarjeta de juego del selector de la TV. Los juegos con contraseña de lanzamiento llevan el candado
 * junto al PIN y, al elegirlos, la tarjeta se abre a fila entera para pedirla (core/launch-card-form.js,
 * window.XiroLaunchCardForm); sube antes de enfocar el campo para que el teclado de webOS no lo tape.
 * Tarjetas enfocables con el mando: OK (Enter) las elige y el foco se marca con la clase is-focused
 * (las TV antiguas no saben de :focus-visible). ES5 para webOS 3.5.
 */
window.TVApp.PinCard = (function () {
    'use strict';

    var CARD_BUTTON_SELECTOR = '[data-tv-action="select-pin"][role="button"]';
    var ENTER_KEY_CODE = 13;
    var SPACE_KEY_CODE = 32;
    var preparedRoots = [];

    function escapeHtml(text) {
        return window.TVApp.Utils.escapeHtml(text);
    }

    function lockPillHtml(isProtected) {
        var cardForm = window.XiroLaunchCardForm;
        if (!isProtected || !cardForm) return '';
        return cardForm.lockPillHtml(_t('tv.lobby.lock_label', null, 'Contraseña'));
    }

    function footerHtml(isProtected) {
        var cardForm = window.XiroLaunchCardForm;
        if (!isProtected || !cardForm) return '';
        return (
            cardForm.lockIconHtml() + ' ' + escapeHtml(_t('tv.lobby.enter_password', null, 'Introduce la contraseña'))
        );
    }

    /**
     * @param {{pin: string, name: string, isLaunchProtected?: boolean}} pin - Entrada de /api/presenter-pins
     * @param {string} typeLabel - Tipo traducido
     * @returns {string} HTML de la tarjeta; el pie está siempre, vacío si no hay contraseña (mismo alto)
     */
    function html(pin, typeLabel) {
        var isProtected = Boolean(pin.isLaunchProtected);
        return (
            '<div class="pin-card launch-card-focusable" data-tv-action="select-pin" role="button" tabindex="0"' +
            ' data-pin="' +
            escapeHtml(pin.pin) +
            '" data-launch-protected="' +
            isProtected +
            '"><div class="pin-card-type launch-card-type">' +
            escapeHtml(typeLabel) +
            '</div><div class="pin-card-name launch-card-title" title="' +
            escapeHtml(pin.name) +
            '">' +
            escapeHtml(pin.name) +
            '</div><div class="pin-card-pin launch-card-pin-row"><span>' +
            escapeHtml(pin.pin) +
            '</span>' +
            lockPillHtml(isProtected) +
            '</div><div class="pin-card-footer">' +
            footerHtml(isProtected) +
            '</div></div>'
        );
    }

    function launchCardTexts() {
        return {
            hint: _t('tv.lobby.password_hint', null, 'Pídela a quien creó el juego.'),
            placeholder: _t('tv.lobby.lock_label', null, 'Contraseña'),
            submit: _t('tv.launch_password.confirm', null, 'Lanzar'),
            checking: _t('tv.lobby.password_checking', null, 'Comprobando…'),
            close: _t('tv.lobby.password_close', null, 'Cerrar'),
            emptyPassword: _t('tv.lobby.password_empty', null, 'Escribe la contraseña.'),
            wrongPassword: _t('tv.launch_password.wrong', null, 'Contraseña incorrecta.'),
            tooManyAttempts: _t('tv.lobby.password_too_many', null, 'Demasiados intentos. Vuelve a probar en {time}.'),
            unlockFailed: _t('tv.launch_password.failed', null, 'No se ha podido comprobar la contraseña.')
        };
    }

    /**
     * Elige una tarjeta: sin contraseña sigue; con contraseña abre la tarjeta y sigue al desbloquearla.
     * @param {HTMLElement} card - Tarjeta [data-tv-action="select-pin"]
     * @param {function(string)} selectPin - Siguiente paso con el PIN (elegir el modo)
     */
    function select(card, selectPin) {
        var pin = card.getAttribute('data-pin');
        if (!pin) return;
        var cardForm = window.XiroLaunchCardForm;
        // Sin el formulario de tarjeta, el servidor la pedirá al crear la sala (ventana de respaldo)
        if (card.getAttribute('data-launch-protected') !== 'true' || !cardForm) {
            selectPin(pin);
            return;
        }
        // Ya abierta: un clic fuera del formulario no borra lo escrito
        if (card.classList.contains('launch-card-open')) return;
        cardForm.open({
            card: card,
            pin: pin,
            role: 'tv',
            alignTop: true,
            texts: launchCardTexts(),
            onUnlocked: function () {
                selectPin(pin);
            }
        });
    }

    function isCardButton(element) {
        if (!element || element.nodeType !== 1) return false;
        var matches = element.matches || element.webkitMatchesSelector;
        return Boolean(matches) && matches.call(element, CARD_BUTTON_SELECTOR);
    }

    /** OK del mando (Enter) o espacio sobre una tarjeta-botón la eligen, como un clic. */
    function activateWithKeyboard(event) {
        if (event.keyCode !== ENTER_KEY_CODE && event.keyCode !== SPACE_KEY_CODE) return;
        if (!isCardButton(event.target)) return;
        event.preventDefault();
        event.target.click();
    }

    function markFocus(event) {
        if (isCardButton(event.target)) event.target.classList.add('is-focused');
    }

    function clearFocus(event) {
        var target = event.target;
        if (target && target.classList) target.classList.remove('is-focused');
    }

    /**
     * Escucha el mando en root (document en tv.html): OK elige la tarjeta enfocada y el foco se marca.
     * Solo una vez por root.
     * @param {Document|HTMLElement} root
     */
    function setup(root) {
        if (preparedRoots.indexOf(root) !== -1) return;
        preparedRoots.push(root);
        root.addEventListener('keydown', activateWithKeyboard);
        // focus y blur no burbujean: se escuchan en captura
        root.addEventListener('focus', markFocus, true);
        root.addEventListener('blur', clearFocus, true);
    }

    return {
        html: html,
        select: select,
        setup: setup
    };
})();
