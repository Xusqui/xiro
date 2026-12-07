window.TVApp = window.TVApp || {};
/**
 * Contraseña de lanzamiento en la TV: ventana con campo de contraseña (estilos inline, como
 * tv-confirm-modal.js: tv.html solo carga tv.css) y reintento de join-presenter-lobby con el token.
 * La lógica compartida vive en core/launch-unlock.js (window.XiroLaunchUnlock). ES5 para webOS 3.5.
 */
window.TVApp.LaunchPassword = (function () {
    'use strict';

    const MODAL_ID = 'xiro-tv-launch-password';
    const MAX_PASSWORD_LENGTH = 128;
    const ENTER_KEY_CODE = 13;
    const ESCAPE_KEY_CODE = 27;

    function removeModal() {
        const existing = document.getElementById(MODAL_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    }

    function buildOverlay() {
        const overlay = document.createElement('div');
        overlay.id = MODAL_ID;
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.background = 'rgba(0,0,0,0.75)';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.zIndex = '10000';
        return overlay;
    }

    function buildBox() {
        const box = document.createElement('div');
        box.style.background = '#ffffff';
        box.style.borderRadius = '14px';
        box.style.maxWidth = '420px';
        box.style.width = '90%';
        box.style.padding = '24px 20px';
        box.style.fontFamily = 'Arial, sans-serif';
        // La página de la TV hereda texto blanco (fondo oscuro)
        box.style.color = '#1e293b';
        box.style.boxShadow = '0 16px 40px rgba(0,0,0,0.4)';
        return box;
    }

    function buildText(text, style) {
        const el = document.createElement('div');
        el.textContent = text;
        el.style.fontSize = style.fontSize;
        el.style.fontWeight = style.fontWeight;
        el.style.color = style.color;
        el.style.lineHeight = '1.5';
        el.style.marginBottom = '8px';
        return el;
    }

    function buildInput() {
        const input = document.createElement('input');
        input.type = 'password';
        input.maxLength = MAX_PASSWORD_LENGTH;
        input.setAttribute('autocomplete', 'off');
        input.style.display = 'block';
        input.style.width = '100%';
        input.style.boxSizing = 'border-box';
        input.style.marginTop = '12px';
        input.style.padding = '10px 12px';
        input.style.fontSize = '18px';
        input.style.color = '#1e293b';
        input.style.background = '#ffffff';
        input.style.border = '2px solid #cbd5e1';
        input.style.borderRadius = '10px';
        return input;
    }

    function buildButton(label, background, color) {
        const button = document.createElement('button');
        button.textContent = label;
        button.style.padding = '9px 18px';
        button.style.background = background;
        button.style.color = color;
        button.style.border = 'none';
        button.style.borderRadius = '999px';
        button.style.fontWeight = '700';
        button.style.cursor = 'pointer';
        button.style.fontSize = '14px';
        return button;
    }

    function buildActions(onCancel, onConfirm) {
        const actions = document.createElement('div');
        actions.style.marginTop = '20px';
        actions.style.display = 'flex';
        actions.style.justifyContent = 'flex-end';
        const btnCancel = buildButton(_t('tv.game.cancel', null, 'Cancelar'), '#e5e7eb', '#333333');
        btnCancel.onclick = onCancel;
        const btnConfirm = buildButton(_t('tv.launch_password.confirm', null, 'Lanzar'), '#2563eb', '#ffffff');
        btnConfirm.style.marginLeft = '10px';
        btnConfirm.onclick = onConfirm;
        actions.appendChild(btnCancel);
        actions.appendChild(btnConfirm);
        return actions;
    }

    /**
     * Ventana de contraseña con el contrato de XiroLaunchUnlock.promptForLaunchToken.
     * @param {{title: string, message: string, errorText: string, onConfirm: function(string), onCancel: function()}} request
     */
    function showPasswordInput(request) {
        removeModal();
        const overlay = buildOverlay();
        const box = buildBox();
        const input = buildInput();

        function confirm() {
            if (!input.value) {
                input.style.borderColor = '#dc2626';
                input.focus();
                return;
            }
            removeModal();
            request.onConfirm(input.value);
        }

        function cancel() {
            removeModal();
            request.onCancel();
        }

        box.appendChild(buildText(request.title, { fontSize: '18px', fontWeight: '800', color: '#1e293b' }));
        if (request.errorText) {
            box.appendChild(buildText(request.errorText, { fontSize: '14px', fontWeight: '700', color: '#b91c1c' }));
        }
        box.appendChild(buildText(request.message, { fontSize: '14px', fontWeight: '400', color: '#444444' }));
        box.appendChild(input);
        box.appendChild(buildActions(cancel, confirm));
        input.addEventListener('keydown', function (event) {
            if (event.keyCode === ENTER_KEY_CODE) confirm();
            if (event.keyCode === ESCAPE_KEY_CODE) cancel();
        });
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        setTimeout(function () {
            input.focus();
        }, 50);
    }

    function retryJoin(socket, lobbyData, token) {
        const retryData = {};
        Object.keys(lobbyData).forEach(function (key) {
            retryData[key] = lobbyData[key];
        });
        if (token) {
            retryData.launchToken = token;
        } else {
            delete retryData.launchToken;
        }
        window.TVApp.State.pendingLobbyData = retryData;
        socket.emit('join-presenter-lobby', retryData);
    }

    function launchPasswordTexts() {
        return {
            title: _t('tv.launch_password.title', null, 'Juego protegido'),
            message: _t('tv.launch_password.message', null, 'Este juego necesita contraseña para lanzarlo.'),
            wrongPassword: _t('tv.launch_password.wrong', null, 'Contraseña incorrecta.'),
            tooManyAttempts: _t('tv.launch_password.too_many', null, 'Demasiados intentos. Espera unos minutos.'),
            unlockFailed: _t('tv.launch_password.failed', null, 'No se ha podido comprobar la contraseña.')
        };
    }

    /**
     * Si el servidor pide la contraseña de lanzamiento, la pide y reintenta el alta pendiente.
     * @param {Object} socket - Socket de la TV
     * @param {Object} data - join-error del servidor
     * @returns {boolean} true si se ha ocupado del error
     */
    function handleJoinError(socket, data) {
        const launchUnlock = window.XiroLaunchUnlock;
        const lobbyData = window.TVApp.State.pendingLobbyData;
        if (!launchUnlock || !lobbyData || !launchUnlock.isPasswordRequiredError(data)) return false;

        // El token guardado (si lo había) ya no vale: caducado o de otra contraseña
        launchUnlock.clearToken(lobbyData.pin);
        launchUnlock.promptForLaunchToken({
            pin: lobbyData.pin,
            showPasswordInput: showPasswordInput,
            texts: launchPasswordTexts(),
            onToken: function (token) {
                retryJoin(socket, lobbyData, token);
            },
            onCancel: function () {
                window.TVApp.Utils.showTvModal(
                    _t('tv.launch_password.title', null, 'Juego protegido'),
                    _t('tv.launch_password.cancelled', null, 'Este juego necesita contraseña para lanzarlo.'),
                    'warning'
                );
            }
        });
        return true;
    }

    return {
        showPasswordInput: showPasswordInput,
        handleJoinError: handleJoinError
    };
})();
