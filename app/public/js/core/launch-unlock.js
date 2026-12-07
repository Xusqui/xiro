/**
 * @fileoverview Contraseña de lanzamiento en los clientes que lanzan juegos (presentador, standalone
 * y TV): guarda el token de lanzamiento por PIN en sessionStorage (vale para esa pestaña), pide la
 * contraseña con la ventana de cada cliente y la canjea en POST /api/launch-unlock.
 * Para webOS 3.5 (tv.html): nada de =>, plantillas, ?., ?? ni spread.
 * Expone window.XiroLaunchUnlock y module.exports (Node/Jest).
 */
(function (root) {
    'use strict';

    const TOKEN_KEY_PREFIX = 'xiro_launch_token_';
    const PASSWORD_REQUIRED_CODE = 'LAUNCH_PASSWORD_REQUIRED';
    const PASSWORD_INVALID_CODE = 'LAUNCH_PASSWORD_INVALID';
    const TOO_MANY_ATTEMPTS_STATUS = 429;
    const UNLOCK_URL = '/api/launch-unlock';
    const MAX_PASSWORD_LENGTH = 128;
    const DEFAULT_TEXTS = Object.freeze({
        title: 'Juego protegido',
        message: 'Este juego necesita contraseña para lanzarlo.',
        wrongPassword: 'Contraseña incorrecta.',
        tooManyAttempts: 'Demasiados intentos. Espera unos minutos.',
        unlockFailed: 'No se ha podido comprobar la contraseña.'
    });

    /**
     * @param {string} pin
     * @returns {string} Clave de sessionStorage del token de ese PIN
     */
    function tokenStorageKey(pin) {
        return TOKEN_KEY_PREFIX + String(pin).toUpperCase();
    }

    function defaultStorage() {
        try {
            return root.sessionStorage || null;
        } catch (e) {
            // Navegación privada o almacenamiento bloqueado: sin token guardado
            return null;
        }
    }

    /**
     * @param {string} pin
     * @param {Storage} [storage] - Por defecto, sessionStorage
     * @returns {string|null} Token guardado para el PIN
     */
    function getStoredToken(pin, storage) {
        const target = storage || defaultStorage();
        if (!target) return null;
        try {
            return target.getItem(tokenStorageKey(pin)) || null;
        } catch (e) {
            return null;
        }
    }

    /**
     * @param {string} pin
     * @param {string} token
     * @param {Storage} [storage] - Por defecto, sessionStorage
     */
    function storeToken(pin, token, storage) {
        const target = storage || defaultStorage();
        if (!target) return;
        try {
            target.setItem(tokenStorageKey(pin), token);
        } catch (e) {
            // Sin almacenamiento el token vale igual para este intento; solo no se recuerda
        }
    }

    /**
     * @param {string} pin
     * @param {Storage} [storage] - Por defecto, sessionStorage
     */
    function clearToken(pin, storage) {
        const target = storage || defaultStorage();
        if (!target) return;
        try {
            target.removeItem(tokenStorageKey(pin));
        } catch (e) {
            // Nada que borrar si el almacenamiento no está disponible
        }
    }

    /**
     * @param {*} data - join-error del servidor o Error con `code`
     * @returns {boolean} Si el servidor pide la contraseña de lanzamiento
     */
    function isPasswordRequiredError(data) {
        return Boolean(data) && data.code === PASSWORD_REQUIRED_CODE;
    }

    /**
     * Segundos de espera de un 429: la cabecera Retry-After (en segundos) o, si no, los minutos del cuerpo.
     * @param {XMLHttpRequest} xhr
     * @param {?Object} body - Respuesta ya leída como JSON
     * @returns {?number} null si el servidor no lo dice
     */
    function retryAfterSeconds(xhr, body) {
        const header = typeof xhr.getResponseHeader === 'function' ? xhr.getResponseHeader('Retry-After') : null;
        if (header && /^\d+$/.test(header)) return parseInt(header, 10);
        const minutes = body && body.params ? Number(body.params.minutes) : NaN;
        return minutes > 0 ? minutes * 60 : null;
    }

    /**
     * @param {number} seconds
     * @returns {string} Cuenta atrás m:ss, nunca negativa
     */
    function formatCountdown(seconds) {
        const total = Math.max(0, Math.floor(seconds));
        const rest = total % 60;
        return Math.floor(total / 60) + ':' + (rest < 10 ? '0' : '') + rest;
    }

    function parseJson(text) {
        if (!text) return null;
        try {
            return JSON.parse(text);
        } catch (e) {
            return null;
        }
    }

    /**
     * Canjea la contraseña por un token de lanzamiento.
     * @param {{pin: string, password: string, createRequest?: function(): XMLHttpRequest}} options
     * @param {function(?{status: number, code: ?string, retryAfterSeconds: ?number}, ?Object)} done - (error, respuesta)
     */
    function requestLaunchToken(options, done) {
        const xhr = options.createRequest ? options.createRequest() : new XMLHttpRequest();
        xhr.open('POST', UNLOCK_URL, true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            const body = parseJson(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300) {
                done(null, body || {});
                return;
            }
            done(
                {
                    status: xhr.status,
                    code: body && body.code ? body.code : null,
                    retryAfterSeconds: retryAfterSeconds(xhr, body)
                },
                null
            );
        };
        xhr.send(JSON.stringify({ pin: String(options.pin), password: options.password }));
    }

    function pickText(texts, key) {
        return texts && texts[key] ? texts[key] : DEFAULT_TEXTS[key];
    }

    function errorTextFor(error, texts) {
        if (error.code === PASSWORD_INVALID_CODE) return pickText(texts, 'wrongPassword');
        if (error.status === TOO_MANY_ATTEMPTS_STATUS) return pickText(texts, 'tooManyAttempts');
        return pickText(texts, 'unlockFailed');
    }

    /**
     * Pide la contraseña hasta acertarla o cancelar. Al acertar guarda el token del PIN.
     * @param {Object} options
     * @param {string} options.pin
     * @param {function(Object)} options.showPasswordInput - Ventana: {title, message, errorText, onConfirm, onCancel}
     * @param {Object} [options.texts] - title, message, wrongPassword, tooManyAttempts, unlockFailed
     * @param {Storage} [options.storage]
     * @param {function(): XMLHttpRequest} [options.createRequest]
     * @param {function(?string)} options.onToken - Token, o null si el juego ya no pide contraseña
     * @param {function()} [options.onCancel]
     */
    function promptForLaunchToken(options) {
        function ask(errorText) {
            options.showPasswordInput({
                title: pickText(options.texts, 'title'),
                message: pickText(options.texts, 'message'),
                errorText: errorText,
                onConfirm: submit,
                onCancel: function () {
                    if (typeof options.onCancel === 'function') options.onCancel();
                }
            });
        }

        function submit(password) {
            const request = { pin: options.pin, password: password, createRequest: options.createRequest };
            requestLaunchToken(request, function (error, response) {
                if (error) {
                    ask(errorTextFor(error, options.texts));
                    return;
                }
                const token = response.launchToken || null;
                if (token) storeToken(options.pin, token, options.storage);
                options.onToken(token);
            });
        }

        ask('');
    }

    function joinSentences(first, second) {
        return /[.!?]$/.test(first) ? first + ' ' + second : first + '. ' + second;
    }

    /**
     * Adapta mostrarModalInput (shared/modal-input.js) a la ventana de promptForLaunchToken.
     * @param {function(string, string, Object)} modalInput - mostrarModalInput
     * @param {{placeholder?: string, confirm?: string, cancel?: string}} [labels]
     * @returns {function(Object)} showPasswordInput
     */
    function modalInputAdapter(modalInput, labels) {
        const safeLabels = labels || {};
        return function (request) {
            const message = request.errorText ? joinSentences(request.errorText, request.message) : request.message;
            modalInput(request.title, message, {
                tipo: request.errorText ? 'error' : 'info',
                inputType: 'password',
                maxLength: MAX_PASSWORD_LENGTH,
                trimValue: false,
                placeholder: safeLabels.placeholder,
                textoConfirm: safeLabels.confirm,
                textoCancelar: safeLabels.cancel,
                onConfirm: request.onConfirm,
                onCancel: request.onCancel
            });
        };
    }

    const api = Object.freeze({
        DEFAULT_TEXTS: DEFAULT_TEXTS,
        PASSWORD_REQUIRED_CODE: PASSWORD_REQUIRED_CODE,
        tokenStorageKey: tokenStorageKey,
        getStoredToken: getStoredToken,
        storeToken: storeToken,
        clearToken: clearToken,
        isPasswordRequiredError: isPasswordRequiredError,
        requestLaunchToken: requestLaunchToken,
        formatCountdown: formatCountdown,
        promptForLaunchToken: promptForLaunchToken,
        modalInputAdapter: modalInputAdapter
    });

    root.XiroLaunchUnlock = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
