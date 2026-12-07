/**
 * @fileoverview Presentador: pide la contraseña de lanzamiento cuando el servidor la exige al crear la
 * sala (join-error LAUNCH_PASSWORD_REQUIRED) y reintenta join-presenter-lobby con el token. La lógica
 * compartida con standalone y TV vive en core/launch-unlock.js (window.XiroLaunchUnlock).
 */

import { mostrarModalInput } from '../shared/modal-input.js?v=20260922172926';

function launchPasswordTexts() {
    return {
        title: _t('presenter.launch_password.title', null, 'Juego protegido'),
        message: _t('presenter.launch_password.message', null, 'Este juego necesita contraseña para lanzarlo.'),
        wrongPassword: _t('presenter.launch_password.wrong', null, 'Contraseña incorrecta.'),
        tooManyAttempts: _t('presenter.launch_password.too_many', null, 'Demasiados intentos. Espera unos minutos.'),
        unlockFailed: _t('presenter.launch_password.failed', null, 'No se ha podido comprobar la contraseña.')
    };
}

function retryJoin(socket, lobbyData, token) {
    const retryData = { ...lobbyData };
    if (token) {
        retryData.launchToken = token;
    } else {
        delete retryData.launchToken;
    }
    // Igual que el alta inicial: join fresco pendiente para que handleConnect no dispare reconnect-presenter
    window._xiroFreshJoinPending = true;
    window._xiroPendingLobbyData = retryData;
    socket.emit('join-presenter-lobby', retryData);
}

/**
 * Pide la contraseña de lanzamiento y reintenta el alta del presentador con el token.
 * @param {Object} socket - Socket del presentador
 * @param {Object} lobbyData - Datos del join-presenter-lobby rechazado
 * @param {function(): void} onCancel - Si el presentador cancela
 */
export function askLaunchPasswordAndRetry(socket, lobbyData, onCancel) {
    const launchUnlock = window.XiroLaunchUnlock;
    // El token guardado (si lo había) ya no vale: caducado o de otra contraseña
    launchUnlock.clearToken(lobbyData.pin);
    launchUnlock.promptForLaunchToken({
        pin: lobbyData.pin,
        showPasswordInput: launchUnlock.modalInputAdapter(mostrarModalInput, {
            placeholder: _t('presenter.launch_password.placeholder', null, 'Contraseña'),
            confirm: _t('presenter.launch_password.confirm', null, 'Lanzar'),
            cancel: _t('presenter.launch_password.cancel', null, 'Cancelar')
        }),
        texts: launchPasswordTexts(),
        onToken: token => retryJoin(socket, lobbyData, token),
        onCancel
    });
}
