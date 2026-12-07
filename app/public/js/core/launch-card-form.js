/**
 * @fileoverview Contraseña de lanzamiento dentro de la tarjeta de juego: al elegir un juego protegido,
 * la tarjeta se abre en su sitio con el campo y solo se sigue al acertar. Compartido por presentador,
 * standalone y TV (estilos en css/launch-card.css). Canjea la contraseña con window.XiroLaunchUnlock
 * (core/launch-unlock.js, cargado antes). Solo hay una tarjeta abierta a la vez. El formulario va en un
 * cajón que se despliega y se pliega con window.XiroLaunchCardMotion (core/launch-card-motion.js); sin
 * ese módulo, aparece y desaparece al momento.
 * Para webOS 3.5 (tv.html): nada de =>, plantillas, ?., ?? ni spread.
 * Expone window.XiroLaunchCardForm y module.exports (Node/Jest).
 */
(function (root) {
    'use strict';

    const MAX_PASSWORD_LENGTH = 128;
    const DEFAULT_WAIT_SECONDS = 15 * 60;
    const TOO_MANY_ATTEMPTS_STATUS = 429;
    const PASSWORD_INVALID_CODE = 'LAUNCH_PASSWORD_INVALID';
    const ENTER_KEY_CODE = 13;
    // Escape y el botón Atrás del mando de webOS
    const CLOSE_KEY_CODES = [27, 461];
    const LOCK_ICON =
        '<svg class="launch-lock-icon" width="20" height="20" viewBox="0 0 24 24" fill="none"' +
        ' stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true" focusable="false">' +
        '<rect x="4" y="10" width="16" height="11" rx="3"></rect><path d="M8 10V7a4 4 0 0 1 8 0v3"></path></svg>';

    let current = null;
    // Tarjetas cerradas cuyo cajón aún se está plegando
    const closingViews = [];

    function unlock() {
        return root.XiroLaunchUnlock;
    }

    function motion() {
        return root.XiroLaunchCardMotion || null;
    }

    function escapeHtml(text) {
        return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /** @returns {string} Candado SVG de 20 px, oculto a los lectores de pantalla */
    function lockIconHtml() {
        return LOCK_ICON;
    }

    /**
     * @param {string} label - Texto junto al candado («Contraseña»)
     * @returns {string} Pastilla oscura con candado para ponerla junto al PIN
     */
    function lockPillHtml(label) {
        return '<span class="launch-lock-pill">' + LOCK_ICON + '<span>' + escapeHtml(label) + '</span></span>';
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);
        element.className = className;
        if (text) element.textContent = text;
        return element;
    }

    function buildInput(placeholder) {
        const input = createElement('input', 'launch-card-input');
        input.type = 'password';
        input.maxLength = MAX_PASSWORD_LENGTH;
        input.placeholder = placeholder;
        input.setAttribute('autocomplete', 'off');
        input.setAttribute('aria-label', placeholder);
        return input;
    }

    function buildForm(texts) {
        const form = createElement('form', 'launch-card-form');
        form.setAttribute('novalidate', 'novalidate');
        form.setAttribute('aria-busy', 'false');
        const error = createElement('p', 'launch-card-error');
        error.setAttribute('role', 'alert');
        const actions = createElement('div', 'launch-card-actions');
        const closeButton = createElement('button', 'launch-card-close', texts.close);
        closeButton.type = 'button';
        const submitButton = createElement('button', 'launch-card-submit', texts.submit);
        submitButton.type = 'submit';
        actions.appendChild(closeButton);
        actions.appendChild(submitButton);
        const input = buildInput(texts.placeholder);
        form.appendChild(createElement('p', 'launch-card-hint', texts.hint));
        form.appendChild(input);
        form.appendChild(error);
        form.appendChild(actions);
        const drawer = createElement('div', 'launch-card-drawer');
        drawer.appendChild(form);
        return {
            drawer: drawer,
            form: form,
            input: input,
            error: error,
            closeButton: closeButton,
            submitButton: submitButton
        };
    }

    function showError(view, text) {
        view.error.textContent = text;
    }

    function setChecking(view, isChecking) {
        view.submitButton.disabled = isChecking;
        view.submitButton.textContent = isChecking ? view.texts.checking : view.texts.submit;
        view.form.setAttribute('aria-busy', isChecking ? 'true' : 'false');
        view.input.readOnly = isChecking;
    }

    function stopCountdown(view) {
        if (view.countdownTimer) clearInterval(view.countdownTimer);
        view.countdownTimer = null;
    }

    /** 429: el aviso cuenta atrás cada segundo y el botón no deja probar hasta llegar a cero. */
    function startCountdown(view, seconds) {
        let remaining = seconds > 0 ? seconds : DEFAULT_WAIT_SECONDS;
        function render() {
            showError(view, view.texts.tooManyAttempts.replace('{time}', unlock().formatCountdown(remaining)));
        }
        view.submitButton.disabled = true;
        render();
        view.countdownTimer = setInterval(function () {
            remaining -= 1;
            if (remaining > 0) {
                render();
                return;
            }
            stopCountdown(view);
            showError(view, '');
            view.submitButton.disabled = false;
        }, 1000);
    }

    function restoreAttribute(element, name, value) {
        if (value !== null) element.setAttribute(name, value);
    }

    function removeView(view) {
        if (view.drawer.parentNode) view.drawer.parentNode.removeChild(view.drawer);
        view.card.classList.remove('launch-card-open');
        view.card.classList.remove('launch-card-' + view.role);
        const index = closingViews.indexOf(view);
        if (index !== -1) closingViews.splice(index, 1);
    }

    /** Termina ya el plegado de la tarjeta, si se está cerrando, para volver a abrirla limpia. */
    function finishClosing(card) {
        for (let i = closingViews.length - 1; i >= 0; i--) {
            if (closingViews[i].card === card) motion().finish(closingViews[i].drawer);
        }
    }

    /**
     * La tarjeta deja de estar abierta al momento (foco, rol y aviso); el formulario se quita al
     * acabar el plegado si `animate`, o al momento si no.
     */
    function closeView(view, closedByUser, animate) {
        if (view.isClosed) return;
        view.isClosed = true;
        stopCountdown(view);
        restoreAttribute(view.card, 'role', view.savedRole);
        restoreAttribute(view.card, 'tabindex', view.savedTabindex);
        if (current === view) current = null;
        if (animate && motion()) {
            closingViews.push(view);
            motion().collapse(view.drawer, function () {
                removeView(view);
            });
        } else {
            removeView(view);
        }
        if (!closedByUser) return;
        if (typeof view.card.focus === 'function') view.card.focus();
        if (typeof view.onClose === 'function') view.onClose();
    }

    function handleResponse(view, error, response) {
        // La tarjeta se cerró mientras se comprobaba la contraseña
        if (current !== view) return;
        setChecking(view, false);
        if (!error) {
            const token = response.launchToken || null;
            if (token) unlock().storeToken(view.pin, token, view.storage);
            // Sin animación: el juego se lanza en cuanto se acierta
            closeView(view, false, false);
            view.onUnlocked(token);
            return;
        }
        view.input.value = '';
        view.input.focus();
        if (error.status === TOO_MANY_ATTEMPTS_STATUS) {
            startCountdown(view, error.retryAfterSeconds);
            return;
        }
        showError(view, error.code === PASSWORD_INVALID_CODE ? view.texts.wrongPassword : view.texts.unlockFailed);
    }

    function submit(view) {
        // Ya cerrada (plegándose), comprobando o esperando tras demasiados intentos
        if (current !== view || view.submitButton.disabled) return;
        const password = view.input.value;
        if (!password) {
            showError(view, view.texts.emptyPassword);
            view.input.focus();
            return;
        }
        showError(view, '');
        setChecking(view, true);
        const request = { pin: view.pin, password: password, createRequest: view.createRequest };
        unlock().requestLaunchToken(request, function (error, response) {
            handleResponse(view, error, response);
        });
    }

    function handleKeydown(view, event) {
        // Las teclas del formulario no llegan a la tarjeta (Enter la volvería a elegir)
        event.stopPropagation();
        if (event.keyCode === ENTER_KEY_CODE && event.target === view.input) {
            event.preventDefault();
            submit(view);
        } else if (CLOSE_KEY_CODES.indexOf(event.keyCode) !== -1) {
            event.preventDefault();
            closeView(view, true, true);
        }
    }

    function bindEvents(view) {
        view.form.addEventListener('click', function (event) {
            event.stopPropagation();
        });
        view.form.addEventListener('submit', function (event) {
            event.preventDefault();
            submit(view);
        });
        view.form.addEventListener('keydown', function (event) {
            handleKeydown(view, event);
        });
        view.closeButton.addEventListener('click', function () {
            closeView(view, true, true);
        });
    }

    function createView(options, parts) {
        return {
            card: options.card,
            pin: options.pin,
            role: options.role,
            texts: options.texts,
            onUnlocked: options.onUnlocked,
            onClose: options.onClose,
            storage: options.storage,
            createRequest: options.createRequest,
            drawer: parts.drawer,
            form: parts.form,
            input: parts.input,
            error: parts.error,
            closeButton: parts.closeButton,
            submitButton: parts.submitButton,
            savedRole: options.card.getAttribute('role'),
            savedTabindex: options.card.getAttribute('tabindex'),
            countdownTimer: null,
            isClosed: false
        };
    }

    /** Cierra la tarjeta abierta, si la hay, sin avisar a nadie; su cajón se pliega. */
    function close() {
        if (current) closeView(current, false, true);
    }

    /**
     * Abre la tarjeta con el campo de contraseña. Cierra la que estuviera abierta.
     * @param {Object} options
     * @param {HTMLElement} options.card - Tarjeta de la lista
     * @param {string} options.pin
     * @param {string} options.role - presenter, standalone o tv (color de acento)
     * @param {Object} options.texts - hint, placeholder, submit, checking, close, emptyPassword,
     *   wrongPassword, tooManyAttempts (con {time}) y unlockFailed
     * @param {function(?string)} options.onUnlocked - Token, o null si el juego ya no pide contraseña
     * @param {function()} [options.onClose] - Si se cierra sin desbloquear
     * @param {boolean} [options.alignTop] - Sube la tarjeta antes de enfocar (teclado en pantalla)
     * @param {Storage} [options.storage]
     * @param {function(): XMLHttpRequest} [options.createRequest]
     */
    function open(options) {
        close();
        const card = options.card;
        if (motion()) finishClosing(card);
        // Con el pie aún visible: el cajón arranca desde lo que ocupaba
        const cardHeightBefore = card.offsetHeight;
        const parts = buildForm(options.texts);
        const view = createView(options, parts);
        card.removeAttribute('role');
        card.removeAttribute('tabindex');
        card.classList.add('launch-card-open');
        card.classList.add('launch-card-' + options.role);
        card.appendChild(parts.drawer);
        bindEvents(view);
        current = view;
        if (options.alignTop && typeof card.scrollIntoView === 'function') card.scrollIntoView(true);
        // Foco en el mismo clic (así el móvil abre su teclado); el navegador desplazaría el cajón
        // plegado para enseñar el campo, y se devuelve arriba antes de desplegarlo
        parts.input.focus();
        parts.drawer.scrollTop = 0;
        if (motion()) motion().expand(parts.drawer, cardHeightBefore);
    }

    const api = Object.freeze({
        open: open,
        close: close,
        lockPillHtml: lockPillHtml,
        lockIconHtml: lockIconHtml
    });

    root.XiroLaunchCardForm = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
