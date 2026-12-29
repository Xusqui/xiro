/**
 * @fileoverview Templates y UI para gestión de sesión
 * Renderizado de pantallas de sesión, lobby y errores
 */

import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import { avatarImgHtml } from './player-avatar-picker.js?v=20261031120000';
import { reconnectScreenHtml } from './player-reconnect-view.js?v=20261207120000';

/**
 * Pantalla de ID inexistente cuando el formulario ya no está (p. ej. tras enviar el apodo).
 * Con el formulario en pantalla se usa showSessionNotFoundInForm (player-session-not-found.js).
 * Su botón abre jugador.html sin ID para escribirlo: recargar repetiría el mismo error.
 */
export function mostrarErrorSesionNoEncontrada() {
    return `
        <img src="/images/logo.svg" alt="Logo"
            style="width: 100%; max-width: 384px; margin: 0 auto 2rem auto; filter: drop-shadow(0 10px 8px rgb(0 0 0 / 0.04));">
        <div id="login-box" class="bg-white p-8 rounded-3xl shadow-2xl text-slate-800 border-b-8 border-gray-200">
            <div class="text-center">
                <i class="fas fa-exclamation-triangle text-6xl text-red-500 mb-4" aria-hidden="true"></i>
                <h2 class="text-2xl font-black text-slate-800 mb-2">${_t('player.session_ui.session_not_found', null, 'Sesión no encontrada')}</h2>
                <p class="text-slate-500 mb-4">${_t('player.session_ui.session_not_found_msg', null, 'No hay ninguna partida activa con este ID.')}</p>
                <p class="text-slate-600 font-semibold mb-6">${_t('player.session_ui.verify_qr_msg', null, 'Comprueba que el presentador ha abierto la sala. Escanea su código QR o escribe el ID que aparece en su pantalla.')}</p>
                <button data-player-action="show-session-form"
                    class="btn-glass-3d w-full bg-camaleon-600 text-white p-4 rounded-2xl font-black text-xl">
                    <i class="fas fa-keyboard mr-2" aria-hidden="true"></i>${_t('player.session_ui.type_id', null, 'Escribir el ID')}
                </button>
            </div>
        </div>
    `;
}

export function mostrarPantallaReconectando(nickname) {
    return reconnectScreenHtml({
        state: 'resuming',
        title: _t('player.session_ui.reconnecting_title', { nickname: nickname.toUpperCase() }, '¡TODO LISTO, {nickname}!'),
        status: _t('player.session_ui.reconnecting_status', null, 'RECONECTANDO A TU PARTIDA...'),
        note: _t('player.session_ui.reconnecting_subtext', null, 'Esperando que el presentador avance a la siguiente pregunta')
    });
}

export function mostrarPantallaConectando() {
    return `
        <div class="loading-container">
            <div class="spinner spinner-purple"></div>
            <h2>${_t('player.session_ui.connecting', null, 'CONECTANDO...')}</h2>
            <p>${_t('player.session_ui.connecting_wait', null, 'Espera un momento')}</p>
        </div>
    `;
}

export function mostrarLobbyNormal(nickname, avatar = null) {
    return `
        <div class="lobby-container">
            ${avatarImgHtml(avatar)}
            <h2 class="lobby-title">${escapeHtml(_t('player.session_ui.get_ready', { nickname }, '¡PREPÁRATE, {nickname}!'))}</h2>
            <p class="lobby-text">${_t('player.session_ui.game_will_start', null, 'LA PARTIDA COMENZARÁ CUANDO EL PRESENTADOR INICIE EL JUEGO')}</p>
            <button data-player-action="salir-lobby" class="btn-danger">
                🚪 ${_t('player.session_ui.exit_game', null, 'SALIR DEL JUEGO')}
            </button>
        </div>
    `;
}

export function mostrarErrorJoinLobby(errorMessage, lastNickname = '') {
    return `
        <img src="/images/logo.svg" alt="Logo"
            style="width: 100%; max-width: 384px; margin: 0 auto 2rem auto; filter: drop-shadow(0 10px 8px rgb(0 0 0 / 0.04));">
        <div id="login-box" class="bg-white p-8 rounded-3xl shadow-2xl text-slate-800 border-b-8 border-gray-200">
            <div id="step-2">
                <h2 class="text-slate-700 font-bold mb-4 text-base">${_t('player.session_ui.your_name', null, '¿Tu apodo?')}</h2>
                <p class="text-red-600 font-bold mb-3 text-sm"><i class="fas fa-exclamation-triangle mr-1" aria-hidden="true"></i>${errorMessage}</p>
                <input type="text" id="nickname-input" placeholder="${_t('player.nickname.placeholder', null, 'APODO')}" maxlength="15" value="${lastNickname}"
                    class="w-full p-4 mb-4 border-4 border-red-300 rounded-2xl font-black text-2xl text-center focus:border-camaleon-600 outline-none uppercase">
                <div id="avatar-picker" class="avp" hidden></div>
                <button data-player-action="join-lobby"
                    class="btn-glass-3d w-full bg-green-600 text-white p-4 rounded-2xl font-black text-xl">¡LISTO!</button>
            </div>
        </div>
    `;
}

export function mostrarErrorSocketDesconectado() {
    return `
        <img src="/images/logo.svg" alt="Logo"
            style="width: 100%; max-width: 384px; margin: 0 auto 2rem auto; filter: drop-shadow(0 10px 8px rgb(0 0 0 / 0.04));">
        <div id="login-box" class="bg-white p-8 rounded-3xl shadow-2xl text-slate-800 border-b-8 border-gray-200">
            <div class="text-center">
                <i class="fas fa-wifi text-6xl text-orange-500 mb-4"></i>
                <h2 class="text-2xl font-black text-slate-800 mb-2">${_t('player.session_ui.connecting_server', null, 'Conectando al servidor...')}</h2>
                <p class="text-slate-500 mb-6">${_t('player.session_ui.connecting_wait_moment', null, 'Por favor, espera un momento')}</p>
                <div class="w-16 h-16 border-8 border-camaleon-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <button data-player-action="join-lobby" class="btn-glass-3d w-full bg-camaleon-600 text-white p-4 rounded-2xl font-black text-xl mt-4">
                    ${_t('player.session_ui.retry_btn', null, 'REINTENTAR')}
                </button>
            </div>
        </div>
    `;
}
