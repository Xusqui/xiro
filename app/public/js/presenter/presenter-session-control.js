/**
 * @fileoverview Control de sesion del presentador
 * Acciones para XiRo! partida y limpiar storage.
 */

import { getSocket } from './presenter-socket-config.js?v=20260922172926';
import {
    getSessionId,
    getPin,
    setSessionId,
    setPin,
    setIsTeamMode,
    setTeamConfig,
    setConnectedPlayers,
    setPlayersData,
    setTotalPlayers
} from './presenter-state.js?v=20260922172926';
import { updatePlayersPanel } from './presenter-game-ui.js?v=20260922172926';
import { cleanupPodio } from './presenter-podio.js?v=20260922172926';
import { cleanupRevealElements } from './presenter-reveal.js?v=20260922172926';
import { syncPrevButton } from './presenter-slide-nav.js?v=20261026120000';
import { isGameRunning } from './presenter-utils.js?v=20260922172926';
import { isDecisionGame } from './presenter-decision.js?v=20261217120000';
import { openEndDialog } from './presenter-end-dialog.js?v=20261222120000';

let returnHomeInProgress = false;

function clearPresenterStorage() {
    localStorage.removeItem('xiro_presenter_sessionId');
    localStorage.removeItem('xiro_presenter_pin');
    sessionStorage.removeItem('xiro_presenter_sessionId');
    sessionStorage.removeItem('xiro_presenter_pin');
}

function resetPresenterState() {
    setSessionId(null);
    setPin(null);
    setIsTeamMode(false);
    setTeamConfig(null);
    setConnectedPlayers([]);
    setPlayersData({});
    setTotalPlayers(0);
}

function resetPresenterUI() {
    // Detener y limpiar el timer de preguntas
    if (window.timerInterval) {
        clearInterval(window.timerInterval);
        window.timerInterval = null;
    }
    window.timerPaused = false;
    window.currentSeconds = 0;

    // Limpiar fuegos artificiales del podio si estaban activos
    cleanupPodio();

    // Limpiar paneles de reveal (justificación/ranking) si estaban visibles
    cleanupRevealElements();

    // «Anterior» cuelga del body (no de #lobby-main): quitarlo al salir de la partida
    syncPrevButton(false);

    // Ocultar el overlay de cuenta regresiva
    const countdownOverlay = document.getElementById('countdown-overlay');
    if (countdownOverlay) {
        countdownOverlay.classList.add('hidden');
    }

    // Resetear panel de jugadores
    const pCount = document.getElementById('p-count');
    if (pCount) pCount.innerText = _t('0');

    const pList = document.getElementById('p-list');
    if (pList) pList.innerHTML = _tHtml('');

    updatePlayersPanel();
}

function ensurePresenterSocketConnected() {
    const socket = getSocket();
    if (socket && !socket.connected) {
        socket.connect();
    }
}

async function returnToPresenterHome() {
    if (returnHomeInProgress) return;

    returnHomeInProgress = true;
    try {
        await goToPresenterHome();
    } finally {
        setTimeout(ensurePresenterSocketConnected, 250);
        setTimeout(() => {
            returnHomeInProgress = false;
        }, 500);
    }
}

async function goToPresenterHome() {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('reset');
    cleanUrl.searchParams.delete('session');
    cleanUrl.searchParams.delete('pin');
    cleanUrl.searchParams.delete('mode');
    cleanUrl.searchParams.delete('teams');
    window.history.replaceState({}, '', cleanUrl);

    const module = await import('./presenter-lobby.js?v=20260922172926');
    module.mostrarSelectorPIN();
}

function removeInfoOverlay() {
    const overlay = document.getElementById('info-overlay');
    if (overlay) overlay.remove();
}

function showInfoOverlay({
    title,
    message,
    buttonText = _t('presenter.session.btn_accept', null, 'Aceptar'),
    onClose
}) {
    removeInfoOverlay();

    const overlay = document.createElement('div');
    overlay.id = 'info-overlay';
    overlay.className = 'fixed inset-0 z-[9999] bg-slate-900/80 flex items-center justify-center backdrop-blur-md';
    overlay.innerHTML = _tHtml(`
        <div class="w-full max-w-sm min-h-[260px] bg-slate-800 border border-slate-700 rounded-3xl p-8 shadow-2xl flex flex-col justify-center">
            <div class="flex items-center gap-3 mb-4">
                <div class="w-10 h-10 rounded-full bg-plum-500/20 text-plum-300 flex items-center justify-center">
                    <i class="fas fa-circle-info"></i>
                </div>
                <h2 class="text-2xl font-black text-white">${title}</h2>
            </div>
            <p class="text-slate-300 mb-6">${message}</p>
            <div class="flex justify-center">
                <button id="info-close" class="bg-plum-600 hover:bg-plum-500 text-white px-5 py-2 rounded-full font-bold">${buttonText}</button>
            </div>
        </div>
    `);

    document.body.appendChild(overlay);

    const closeBtn = document.getElementById('info-close');
    closeBtn.addEventListener('click', () => {
        removeInfoOverlay();
        if (typeof onClose === 'function') onClose();
    });
}

/** Cierra la sesión sin podio y vuelve a la lista de juegos. */
export function abandonarJuego() {
    const roomIdOrPin = getSessionId() || getPin();
    if (roomIdOrPin) getSocket().emit('abandon-game', { roomIdOrPin, reason: 'abandoned' });
    window.XiroHowTo?.stop(); // corta la locución de una diapositiva de instrucciones

    clearPresenterStorage();
    resetPresenterState();
    resetPresenterUI();
    goToPresenterHome();

    setTimeout(ensurePresenterSocketConnected, 250);
}

/** Termina con la clasificación actual: podio, o camino en los juegos con decisiones. */
function terminarJuego() {
    const roomIdOrPin = getSessionId() || getPin();
    if (!roomIdOrPin) return;

    // Detener cuenta atrás y locución inmediatamente al confirmar, sin esperar al servidor
    window.XiroHowTo?.stop(); // corta la locución de una diapositiva de instrucciones
    clearInterval(window.timerInterval);
    window.timerInterval = null;
    document.getElementById('countdown-overlay')?.classList.add('hidden');

    if (window.isTrivialGame) getSocket().emit('trivial-end-game', { roomId: roomIdOrPin });
    else getSocket().emit('end-game', { roomIdOrPin, reason: 'manual' });
}

/** Botón «Terminar» / «Cerrar sala» del escenario. */
export function abrirDialogoTerminar() {
    openEndDialog({
        isGameRunning: isGameRunning(),
        showsPathSummary: isDecisionGame(),
        onFinish: terminarJuego,
        onClose: abandonarJuego
    });
}

export async function concluirJuegoYVolver() {
    window.XiroHowTo?.stop(); // corta la locución de una diapositiva de instrucciones
    const sessionId = getSessionId();
    const pin = getPin();
    const roomIdOrPin = sessionId || pin;

    if (roomIdOrPin) {
        const socket = getSocket();
        console.log('🏁 Finalizando sesion y volviendo:', { roomIdOrPin });
        socket.emit('abandon-game', { roomIdOrPin, reason: 'concluded' });
    }

    cleanupPodio();

    clearPresenterStorage();
    resetPresenterState();
    resetPresenterUI();
    await returnToPresenterHome();
}

export async function handleGameAbandoned(eventData) {
    window.XiroHowTo?.stop(); // corta la locución de una diapositiva de instrucciones
    const isObjectPayload = eventData && typeof eventData === 'object';
    const reason = isObjectPayload ? eventData.reason : undefined;
    const message = isObjectPayload ? eventData.message : eventData;

    clearPresenterStorage();
    resetPresenterState();
    resetPresenterUI();

    if (reason === 'concluded') {
        await returnToPresenterHome();
        return;
    }

    const closedByInactivity = reason === 'inactivity';
    showInfoOverlay({
        title: closedByInactivity
            ? _t('inactivity.closed_title', null, 'Partida cerrada')
            : _t('presenter.session.abandoned_title', null, 'Sesión abandonada'),
        message: closedByInactivity
            ? _t('inactivity.closed_message', null, 'La partida se ha cerrado por inactividad.')
            : _t('presenter.session.abandoned_msg', null, message || 'La sesión fue abandonada.'),
        buttonText: _t('presenter.session.btn_back_home', null, 'Volver al inicio'),
        onClose: () => {
            void returnToPresenterHome();
        }
    });
}
