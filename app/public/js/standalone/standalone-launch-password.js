/**
 * @fileoverview Standalone: pide la contraseña de lanzamiento cuando el servidor la exige al crear la
 * partida (LAUNCH_PASSWORD_REQUIRED) y la vuelve a empezar con el token. Lógica compartida en
 * core/launch-unlock.js (window.XiroLaunchUnlock); ventana: window.mostrarModalInput.
 */
const StandaloneLaunchPassword = (() => {
    function _text(key, fallback) {
        return window.XiroI18n?.t(key) || fallback;
    }

    function _texts() {
        return {
            title: _text('standalone.launch_password.title', 'Juego protegido'),
            message: _text('standalone.launch_password.message', 'Este juego necesita contraseña para jugarlo.'),
            wrongPassword: _text('standalone.launch_password.wrong', 'Contraseña incorrecta.'),
            tooManyAttempts: _text('standalone.launch_password.too_many', 'Demasiados intentos. Espera unos minutos.'),
            unlockFailed: _text('standalone.launch_password.failed', 'No se ha podido comprobar la contraseña.')
        };
    }

    return {
        /**
         * ¿Puede ocuparse de este error de arranque? Solo LAUNCH_PASSWORD_REQUIRED con la ventana disponible.
         * @param {*} error - Error de StandaloneSocket.startSession
         * @returns {boolean}
         */
        canHandle(error) {
            return Boolean(
                window.XiroLaunchUnlock?.isPasswordRequiredError(error) &&
                    typeof window.mostrarModalInput === 'function'
            );
        },

        /**
         * Pide la contraseña del PIN. Al acertar llama a onToken; al cancelar, a onCancel con un mensaje.
         * @param {string} pin
         * @param {{onToken: function(?string): void, onCancel: function(string): void}} callbacks
         */
        ask(pin, { onToken, onCancel }) {
            const launchUnlock = window.XiroLaunchUnlock;
            // El token guardado (si lo había) ya no vale: caducado o de otra contraseña
            launchUnlock.clearToken(pin);
            launchUnlock.promptForLaunchToken({
                pin,
                showPasswordInput: launchUnlock.modalInputAdapter(window.mostrarModalInput, {
                    placeholder: _text('standalone.launch_password.placeholder', 'Contraseña'),
                    confirm: _text('standalone.launch_password.confirm', 'Jugar'),
                    cancel: _text('standalone.launch_password.cancel', 'Cancelar')
                }),
                texts: _texts(),
                onToken,
                onCancel: () =>
                    onCancel(
                        _text('standalone.launch_password.cancelled', 'Este juego necesita contraseña para jugarlo.')
                    )
            });
        }
    };
})();
