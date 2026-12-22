/**
 * @fileoverview Presentador - Archivo principal
 * Coordina todos los módulos del presentador y expone funciones globales
 */

import { initializePresenterSession, getSocket } from './presenter-socket-config.js?v=20260922172926';
import { initRemoteControlMode } from './presenter-remote.js?v=20260922172926';
import { createRemoteWakeLockController } from './presenter-remote-wake-lock.js?v=20260922172926';
import {
    mostrarSelectorPIN,
    cambiarFiltro,
    seleccionarPIN,
    volverAJuegos,
    mostrarSeleccionModo,
    configurarModoIndividual,
    mostrarSeleccionModoDirecto,
    rerenderCurrentLobbyView
} from './presenter-lobby.js?v=20260922172926';
import {
    mostrarConfiguracionEquipos,
    seleccionarNumEquipos,
    confirmarEquipos,
    updateColorOptions
} from './presenter-team-config.js?v=20260922172926';
import { iniciarLobby, empezar } from './presenter-lobby-init.js?v=20260922172926';
import { registerLobbySocketHandlers } from './presenter-socket-handlers-lobby.js?v=20260922172926';
import {
    registerGameSocketHandlers,
    nextQuestionClick,
    togglePauseTimer,
    revealAnswerClick,
    assignManualPoints
} from './presenter-socket-handlers-game.js?v=20260922172926';
import { registerPresenterReconnectionEvents } from './presenter-reconnection.js?v=20260922172926';
import { startPresenterClock } from './presenter-timer-sync.js?v=20261121180000';
import { toggleFullscreen, saveOriginalLobbyHTML } from './presenter-utils.js?v=20260922172926';
import { abandonarJuego, concluirJuegoYVolver } from './presenter-session-control.js?v=20261026120000';
import { startWaitingPanelSync, stopWaitingPanelSync } from './presenter-waiting-panel.js?v=20260922172926';
import { registerTrivialSocketHandlers } from './presenter-trivial-socket.js?v=20260922172926';
import { setupPresenterActionDelegation } from './presenter-actions.js?v=20260922172926';
import { setupNextQuestionShortcut } from './presenter-keyboard.js?v=20260922172926';
import { registerMusicBridge } from './presenter-music.js?v=20260922172926';
import { registerPresenterReactions } from './presenter-reactions.js?v=20261030120000';
import { registerPresenterAvatars } from './presenter-avatars.js?v=20261031120000';

// Detect remote mode early (URL params available synchronously) to avoid registering
// full-presenter socket handlers that crash when their DOM elements don't exist.
const _remoteParams = new URLSearchParams(window.location.search);
const _isRemoteMode =
    _remoteParams.get('remote') === 'true' && Boolean(_remoteParams.get('session_id') || _remoteParams.get('pin'));

// Inicializar socket y registrar handlers
// IMPORTANT: Register reconnection handlers FIRST so reconnected-success/reconnect-failed
// are ready before registerPresenterReconnectionEvents() may emit reconnect-presenter
// immediately (if socket connected before this code runs).
initializePresenterSession();

if (window.XiroI18n && typeof window.XiroI18n.addSections === 'function') {
    // Presentador declares its own dictionary section from JS modules as requested.
    void window.XiroI18n.addSections(['presenter'], { reload: false });
}

if (!_isRemoteMode) {
    // Mantener la pantalla (y el equipo) despiertos: si el ordenador entra en reposo
    // el socket del presentador cae por ping timeout y la sesión expira para todos.
    const presenterWakeLock = createRemoteWakeLockController({ hasActiveSessionContext: () => true });
    presenterWakeLock.setup();
    void presenterWakeLock.activate('presenter-init');

    registerPresenterReconnectionEvents();
    registerLobbySocketHandlers();
    registerGameSocketHandlers();
    // Reloj del servidor para el temporizador del móvil: medido antes de la primera pregunta
    startPresenterClock();
    registerTrivialSocketHandlers();
    // Después de los manejadores del juego: la música reacciona a lo ya pintado
    registerMusicBridge();
    registerPresenterReactions();
    registerPresenterAvatars();
    startWaitingPanelSync();
    window.XiroInactivityNotice?.attach(getSocket(), { onClose: abandonarJuego });

    // Safari solo deja sonar WebAudio tras un gesto del usuario: se aprovecha
    // cualquier toque en el presentador, no solo el botón "Empezar" (también
    // cubre partidas arrancadas desde el mando remoto).
    document.addEventListener('pointerdown', () => window.XiroGameIntro?.unlockAudio(), { capture: true });
}

// Inicializar estado global
window.canShowRanking = false;
window.timerInterval = null;
window.timerPaused = false;
window.currentSeconds = 0;
window.isTrivialGame = false;

// Exponer funciones globales para que el HTML pueda accederlas
window.mostrarSelectorPIN = mostrarSelectorPIN;
window.cambiarFiltro = cambiarFiltro;
window.seleccionarPIN = seleccionarPIN;
window.volverAJuegos = volverAJuegos;
window.mostrarSeleccionModo = mostrarSeleccionModo;
window.configurarModoIndividual = configurarModoIndividual;
window.mostrarConfiguracionEquipos = mostrarConfiguracionEquipos;
window.seleccionarNumEquipos = seleccionarNumEquipos;
window.confirmarEquipos = confirmarEquipos;
window.updateColorOptions = updateColorOptions;
window.empezar = empezar;
window.toggleFullscreen = toggleFullscreen;
window.nextQuestionClick = nextQuestionClick;
window.togglePauseTimer = togglePauseTimer;
window.revealAnswerClick = revealAnswerClick;
window.assignManualPoints = assignManualPoints;
window.concluirJuegoYVolver = concluirJuegoYVolver;

setupPresenterActionDelegation();
setupNextQuestionShortcut();

window.addEventListener('xiro:language-changed', () => {
    rerenderCurrentLobbyView();
});

/**
 * Modo control remoto: ?remote=true&session_id=PIN-UUID desde el panel de admin.
 * ?pin=XXXX se mantiene solo por compatibilidad con enlaces antiguos (ambiguo si hay
 * varias sesiones con el mismo PIN).
 * @returns {boolean} true si se ha arrancado el modo remoto
 */
function tryStartRemoteMode(urlParams) {
    const sessionId = urlParams.get('session_id');
    const pin = urlParams.get('pin');
    if (urlParams.get('remote') !== 'true' || !(sessionId || pin)) return false;
    initRemoteControlMode({ sessionId, pin });
    return true;
}

// Lógica de inicialización al cargar la página
document.addEventListener('DOMContentLoaded', () => {
    if (window.__presenterLoadingTimer) {
        window.clearTimeout(window.__presenterLoadingTimer);
        window.__presenterLoadingTimer = null;
    }

    const loading = document.getElementById('presenter-loading');
    if (loading) loading.remove();

    // CRÍTICO: Guardar el HTML original del lobby ANTES de hacer cualquier cosa
    saveOriginalLobbyHTML();

    const urlParams = new URLSearchParams(window.location.search);
    const reset = urlParams.get('reset');
    const pin = urlParams.get('pin');
    const sessionParam = urlParams.get('session');
    const mode = urlParams.get('mode');

    if (tryStartRemoteMode(urlParams)) return;

    if (reset) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('reset');
        cleanUrl.searchParams.delete('session');
        cleanUrl.searchParams.delete('pin');
        cleanUrl.searchParams.delete('mode');
        cleanUrl.searchParams.delete('teams');
        window.history.replaceState({}, '', cleanUrl);
        mostrarSelectorPIN();
        return;
    }

    if (sessionParam) {
        // Verificar si initializePresenterSession() detectó URL compartida y limpió el storage
        const ssSessionId = sessionStorage.getItem('xiro_presenter_sessionId');
        const lsSessionId = localStorage.getItem('xiro_presenter_sessionId');

        if (!ssSessionId && !lsSessionId) {
            // URL compartida — no hay datos de sesión, no se puede reconectar
            console.log('⚠️ URL compartida — sin datos de sesión, mostrando selector de juegos');
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('session');
            window.history.replaceState({}, '', cleanUrl);
            mostrarSelectorPIN();
        } else {
            // Sesión en URL — reconnect-presenter ya fue emitido por presenter-reconnection.js
            // en el evento 'connect'. Si la reconexión falla, el handler mostrará error con retry.
            // NO llamar iniciarLobby() aquí para evitar crear una sesión duplicada.
            console.log('🔗 Sesión detectada en URL:', sessionParam, '— esperando resultado de reconexión');

            // a) Render visible "Reconectando..." loader spinner immediately
            const lobbyMain = document.getElementById('lobby-main');
            if (lobbyMain) {
                lobbyMain.style.display = 'flex';
                const reconnectingText =
                    (window._t && window._t('presenter.reconnect.reconnecting', null, 'Reconectando...')) ||
                    'Reconectando...';
                const pleaseWaitText =
                    (window._t &&
                        window._t(
                            'presenter.reconnect.please_wait',
                            null,
                            'Por favor, espera mientras restablecemos la conexión.'
                        )) ||
                    'Por favor, espera mientras restablecemos la conexión.';
                lobbyMain.innerHTML = `
                    <div data-presenter-view="reconnecting" class="h-full w-full flex flex-col items-center justify-center pt-10 px-10 pb-16">
                        <div class="w-20 h-20 border-8 border-plum-500 border-t-transparent rounded-full animate-spin mb-6"></div>
                        <h1 class="text-4xl font-black text-white mb-4">${reconnectingText}</h1>
                        <p class="text-slate-400 text-xl text-center">${pleaseWaitText}</p>
                    </div>
                `;
            }

            // b) Add a 10s timeout
            if (window._xiroReconnectTimeout) {
                clearTimeout(window._xiroReconnectTimeout);
            }
            window._xiroReconnectTimeout = setTimeout(() => {
                console.warn('⌛ Timeout de 10s alcanzado esperando reconexión. Volviendo al selector.');

                localStorage.removeItem('xiro_presenter_sessionId');
                localStorage.removeItem('xiro_presenter_pin');
                sessionStorage.removeItem('xiro_presenter_sessionId');
                sessionStorage.removeItem('xiro_presenter_pin');

                const cleanUrl = new URL(window.location.href);
                cleanUrl.searchParams.delete('session');
                window.history.replaceState({}, '', cleanUrl);

                mostrarSelectorPIN();
            }, 10000);
        }
    } else if (pin && (mode === 'individual' || mode === 'teams')) {
        // PIN con modo ya seleccionado - ir directamente al lobby
        console.log('📌 PIN con modo detectado en URL:', pin, mode);

        // Actualizar estado global
        import('./presenter-state.js?v=20260922172926').then(module => {
            module.setPin(pin);
        });

        // Iniciar lobby directamente (ya se configuró el modo)
        iniciarLobby();
    } else if (pin) {
        // PIN en la URL SIN modo - mostrar selección de modo
        console.log('📌 PIN detectado en URL (sin modo):', pin);

        // Actualizar estado global
        import('./presenter-state.js?v=20260922172926').then(module => {
            module.setPin(pin);
        });

        // Validar PIN y mostrar selección de modo
        mostrarSeleccionModoDirecto(pin);
    } else {
        // Sin PIN - limpiar localStorage obsoleto y mostrar selector de juegos
        const savedSessionId = localStorage.getItem('xiro_presenter_sessionId');
        if (savedSessionId) {
            console.log('🧹 Limpiando sessionId obsoleto del storage:', savedSessionId);
            localStorage.removeItem('xiro_presenter_sessionId');
            localStorage.removeItem('xiro_presenter_pin');
            sessionStorage.removeItem('xiro_presenter_sessionId');
            sessionStorage.removeItem('xiro_presenter_pin');
        }

        console.log('📋 Sin PIN - Mostrando selector de juegos');
        mostrarSelectorPIN();
    }
});

// Listener para reajustar tamaño del texto cuando cambie tamaño de ventana
let resizeTimeout;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
        if (document.querySelectorAll('.option-text').length > 0) {
            import('./presenter-utils.js?v=20260922172926').then(module => {
                module.adjustTextSize();
            });
        }
    }, 150);
});

console.log('✅ Presentador inicializado correctamente');

window.addEventListener('beforeunload', () => {
    stopWaitingPanelSync();
});
