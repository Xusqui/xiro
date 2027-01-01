/**
 * @fileoverview Gestión de conexión y reconexión del jugador
 * Maneja eventos de socket, wake lock y detección de modo reposo
 */

import { socket, playerId } from './player-socket-config.js?v=20260922172926';
import { mostrarModalMensaje } from '../shared/modal.js?v=20260922172926';
import { reconnectScreenHtml } from './player-reconnect-view.js?v=20261207120000';
import { watchRetryCountdown } from './player-retry-countdown.js?v=20261212120000';
import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import { getTabSessionData, getWindowSessionMarkers } from './player-session-storage.js?v=20270101120000';
import {
    activarWakeLock,
    setupWakeLockVisibilityHandlers,
    hasActiveWakeLockSession
} from './player-wake-lock.js?v=20260922172926';
import {
    getPin,
    getNickname,
    setSessionId,
    getIsReconnecting,
    setIsReconnecting
} from './player-state.js?v=20260922172926';

export { activarWakeLock };
/**
 * Eliminar overlay de desconexión
 */
export function removeDisconnectOverlay() {
    const overlays = document.querySelectorAll('#disconnect-overlay');
    if (overlays.length > 0) {
        overlays.forEach(overlay => overlay.remove());
        console.log('✅ Overlay de desconexión eliminado');
    }
}

function showReconnectingScreen(nickname) {
    const mainContainer = document.getElementById('main-container');
    if (!mainContainer) return;
    mainContainer.innerHTML = _tHtml(`
        <div class="text-center">
            <div class="w-20 h-20 border-8 border-white border-t-transparent rounded-full animate-spin mb-6 mx-auto"></div>
            <h2 class="text-3xl font-black italic mb-4">RECONECTANDO...</h2>
            <p class="text-xl font-semibold text-white/90 mb-2">${escapeHtml(nickname.toUpperCase())}</p>
            <p class="text-base text-white/70">Restaurando tu sesión</p>
        </div>
    `);
}

/**
 * Vuelve a la partida de esta pestaña al recuperar la conexión. Solo mira datos de la propia pestaña: los de
 * localStorage los cambian y borran las demás.
 * @param {(nickname: string) => void} reclaimNickname - Alternativa si la pestaña no tiene el secreto de sesión
 * @param {boolean} hasLostConnection - Si es una reconexión; en la carga inicial decide initSessionDetection
 */
function restoreSession(reclaimNickname, hasLostConnection) {
    const nickname = getNickname();
    const tabSession = getTabSessionData();
    // Sin PIN y apodo en memoria está en la pantalla de entrada; sin sesión de pestaña, la partida ya terminó
    if (!getPin() || !nickname || !tabSession || getIsReconnecting()) return;

    const { windowOwnsSession, tabSessionSecret } = getWindowSessionMarkers();
    if (windowOwnsSession && tabSessionSecret) {
        setIsReconnecting(true);
        setSessionId(tabSession.sessionId || getPin());
        showReconnectingScreen(nickname);
        // Respuesta (reconnected-success / reconnect-failed) en player-reconnection.js
        socket.emit('reconnect-player', { playerId, sessionSecret: tabSessionSecret });
        return;
    }
    if (hasLostConnection) reclaimNickname(nickname);
}

/**
 * Registrar eventos de conexión
 * @param {{reclaimNickname: (nickname: string) => void}} actions - Ver restoreSession
 */
export function registerConnectionEvents({ reclaimNickname }) {
    let hasLostConnection = false;

    // Barra de «Sin conexión» / «Servidor reiniciando»: cuánto falta para el siguiente intento real
    if (!watchRetryCountdown(socket.io)) {
        console.warn('[player-connection] socket.io sin backoff: la cuenta atrás de reconexión queda vacía');
    }

    const handleConnect = async () => {
        console.log('✅ Socket conectado:', socket.id);
        removeDisconnectOverlay();

        // Tras recarga, reactivar wake lock lo antes posible si hay sesión activa
        if (hasActiveWakeLockSession()) {
            await activarWakeLock('socket-connect');
        }

        restoreSession(reclaimNickname, hasLostConnection);
    };

    socket.on('connect', handleConnect);

    // FIX: If socket already connected before handlers were registered
    // (happens when WebSocket connects faster than DOMContentLoaded fires),
    // trigger the handler manually to avoid missing the connect event.
    if (socket.connected) {
        console.log('⚡ Socket ya conectado antes de registrar handlers — ejecutando handleConnect manualmente');
        handleConnect();
    }

    socket.on('disconnect', reason => {
        console.log('🔌 Desconectado:', reason);
        hasLostConnection = true;
        // Si el corte llegó a mitad de una reconexión, su respuesta ya no vendrá: la siguiente debe intentarlo
        setIsReconnecting(false);

        // Si fue desconexión del servidor (no manual), mostrar UI
        if (reason !== 'io client disconnect' && getNickname()) {
            console.log('⚠️ Desconexión detectada - Socket.IO intentará reconectar automáticamente');

            removeDisconnectOverlay();

            // Mostrar pantalla de desconexión
            const mainContainer = document.getElementById('main-container');
            if (mainContainer) {
                mainContainer.innerHTML = _tHtml(
                    reconnectScreenHtml({
                        state: 'offline',
                        title: 'DESCONECTADO',
                        nickname: getNickname().toUpperCase(),
                        status: 'Reconectando automáticamente...'
                    })
                );
            }

            // Si el servidor nos desconectó, forzar reconexión manual
            if (reason === 'io server disconnect') {
                console.log('🔄 Servidor desconectó - Forzando reconexión manual en 500ms...');
                setTimeout(() => {
                    if (!socket.connected) {
                        console.log('🔄 Ejecutando socket.connect() manual...');
                        socket.connect();
                    }
                }, 500);
            }
        }
    });

    // On auto-reconnect the 'connect' handler above already fires and emits reconnect-player.
    // This handler only logs the event for debugging.
    socket.io.on('reconnect', attemptNumber => {
        console.log(`✅ [EVENT] reconnect - Reconectado después de ${attemptNumber} intentos`);
    });

    socket.on('force-disconnect', data => {
        console.log('⚠️ Desconectado por:', data.reason);
        mostrarModalMensaje(
            _t('player.connection.disconnected', 'Desconectado'),
            _t('player.connection.disconnected_prefix', 'Has sido desconectado:') +
                ' ' +
                (data.reason === 'replaced'
                    ? _t('player.connection.other_device', 'Conectado desde otro dispositivo')
                    : data.reason),
            'warning',
            _t('player.connection.retry', 'Reintentar'),
            () => location.reload()
        );
    });

    socket.on('reconnect_attempt', attemptNumber => {
        console.log(`🔄 [EVENT] reconnect_attempt #${attemptNumber}`);
    });

    socket.on('reconnect_error', error => {
        console.error('❌ [EVENT] reconnect_error:', error);
    });

    socket.on('reconnect_failed', () => {
        console.error('❌ [EVENT] reconnect_failed - Socket.IO ha dejado de intentar reconectar');
    });

    socket.on('connect_error', error => {
        console.error('❌ [EVENT] connect_error:', error);
    });
}

/**
 * Configurar detección de visibilitychange
 */
export function setupVisibilityDetection() {
    setupWakeLockVisibilityHandlers(() => {
        if (!socket.connected && getPin() && getNickname()) {
            console.log('🔄 Conexión perdida, forzando reconexión...');
            socket.connect();
        }
    });
}
