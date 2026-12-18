/**
 * @fileoverview Socket handlers del presentador - Parte 1
 * Manejo de lobby, jugadores y equipos
 */

import { getSocket } from './presenter-socket-config.js?v=20260922172926';
import {
    getSessionId,
    setSessionId,
    getTotalPlayers,
    setTotalPlayers,
    getConnectedPlayers,
    addConnectedPlayer,
    removeConnectedPlayer,
    getPlayersData,
    setPlayerData,
    deletePlayerData,
    getTeamConfig,
    setTeamConfig,
    getIsTeamMode
} from './presenter-state.js?v=20260922172926';
import { mostrarQR, renderTeamLobby, updatePlayersPanel } from './presenter-game-ui.js?v=20260922172926';
import { updateAnswerCounter } from './presenter-answer-counter.js?v=20260922172926';
import { mostrarLobbyMain } from './presenter-utils.js?v=20260922172926';
import { mostrarLobbyNuevo } from './presenter-lobby-init.js?v=20260922172926';
import { handlePlayerRejoined } from './presenter-player-rejoined-handler.js?v=20260922172926';
import { handleGameAbandoned } from './presenter-session-control.js?v=20261026120000';
import { mostrarModalMensaje } from '../shared/modal.js?v=20260922172926';
import { askLaunchPasswordAndRetry } from './presenter-launch-password.js?v=20261206120000';
import { rememberAvatar } from './presenter-avatars.js?v=20261031120000';

/** Alta (o vuelta) de un jugador en el lobby: tarjeta, contadores y botón de empezar. */
function onPlayerJoined(data) {
    console.log('🎯 player-joined event received:', data);

    const nick = typeof data === 'string' ? data : data.nickname || data;
    if (nick === 'HOST') return;
    if (data && typeof data === 'object') rememberAvatar(nick, data.avatar);

    const playersData = getPlayersData();
    const connectedPlayers = getConnectedPlayers();
    const alreadyKnown = playersData[nick] !== undefined || connectedPlayers.includes(nick);

    const existingCard = document.querySelector(`[data-nickname="${nick}"]`);

    if (existingCard) {
        // Ya existe, restaurar apariencia
        console.log(`🔄 ${nick} ya tiene tarjeta, restaurando apariencia`);
        existingCard.classList.remove('opacity-50', 'grayscale');
        const indicator = existingCard.querySelector('.disconnected-indicator');
        if (indicator) indicator.remove();
        existingCard.classList.add('animate-pulse');
        setTimeout(() => existingCard.classList.remove('animate-pulse'), 2000);
    } else {
        // No existe, crear nueva
        if (!alreadyKnown) {
            setTotalPlayers(getTotalPlayers() + 1);
            const pCount = document.getElementById('p-count');
            if (pCount) pCount.innerText = _t(getTotalPlayers());
        }

        // p-list solo existe en la pantalla de lobby pre-partida. Si ya
        // se pasó a una pregunta (p.ej. este player-joined llega de una
        // reconexión que reclamó su nickname vía join-lobby), no hay
        // nada que crear aquí: connectedPlayers/updatePlayersPanel más
        // abajo son los que sí reflejan al jugador en el sidebar activo.
        const pList = document.getElementById('p-list');
        if (pList) {
            if (getIsTeamMode() && getTeamConfig()) {
                console.log(`👥 ${nick} unido en modo equipos`);
                renderTeamLobby();
            } else {
                // Modo individual
                const playerDiv = document.createElement('div');
                playerDiv.className =
                    'avatar-card bg-white text-slate-900 p-3 rounded-xl font-black text-center animate-pop uppercase italic text-sm';
                playerDiv.setAttribute('data-nickname', nick);
                // El avatar lo pone core/avatar-chips.js delante del nombre
                const name = document.createElement('span');
                name.setAttribute('data-avatar-of', nick);
                name.textContent = _t(nick);
                playerDiv.appendChild(name);
                pList.appendChild(playerDiv);
            }
        }
    }

    // Agregar a la lista de jugadores conectados
    if (!connectedPlayers.includes(nick)) {
        addConnectedPlayer(nick);
        if (!playersData[nick]) {
            setPlayerData(nick, { score: 0, answered: false, correct: null });
        }
    }
    updatePlayersPanel();

    if (getTotalPlayers() > 0) {
        const btn = document.getElementById('btn-empezar');
        if (btn) {
            btn.disabled = false;
            btn.style.opacity = '';
            btn.style.cursor = '';
        }
    }
}

/**
 * Pantalla de error del lobby con el botón «Volver a juegos».
 * @param {string} [mensaje] - Mensaje que se muestra
 */
function mostrarErrorLobby(mensaje) {
    mostrarLobbyMain(`
        <div class="h-full w-full flex flex-col items-center justify-center p-10">
            <i class="fas fa-exclamation-triangle text-red-500 text-8xl mb-6"></i>
            <h1 class="text-4xl font-black text-white mb-4">${_t('presenter.session.lobby_error_title', null, 'Error al Crear Lobby')}</h1>
            <p class="text-slate-400 mb-2 text-xl">${mensaje || _t('presenter.session.lobby_error_msg', null, 'No se pudo crear el lobby')}</p>
            <button data-presenter-action="volver-juegos" class="bg-plum-600 hover:bg-plum-500 px-6 py-3 rounded-full text-white font-bold uppercase transition shadow-lg">
                <i class="fas fa-list mr-2"></i>${_t('presenter.selector.actions.show_games', null, 'Volver a juegos')}
            </button>
        </div>
    `);
}

/**
 * Registrar manejadores de socket para lobby y jugadores
 */
export function registerLobbySocketHandlers() {
    const socket = getSocket();

    // Error al unirse al lobby
    socket.on('join-error', data => {
        console.error('❌ join-error recibido del servidor:', data);
        const pendingLobbyData = window._xiroPendingLobbyData;
        window._xiroReconnectJoinFallbackTried = false;
        window._xiroFreshJoinPending = false;
        window._xiroPendingLobbyData = null;

        // Contraseña de lanzamiento: se pide y se reintenta el alta con el token
        if (pendingLobbyData && window.XiroLaunchUnlock?.isPasswordRequiredError(data)) {
            askLaunchPasswordAndRetry(socket, pendingLobbyData, () =>
                mostrarErrorLobby(
                    _t('presenter.launch_password.cancelled', null, 'Este juego necesita contraseña para lanzarlo.')
                )
            );
            return;
        }

        // Como en game-start-error: se traduce por código; sin clave, el texto del servidor
        const fallback = data.message || data.reason || _t('presenter.session.error_unknown', null, 'Error desconocido');
        mostrarModalMensaje(
            _t('presenter.session.error_title', null, 'Error del presentador'),
            data.code ? _t(`presenter.session.start_error.${data.code}`, data.params || null, fallback) : fallback,
            'error'
        );

        if (data.reason === 'invalid-pin' || data.reason === 'server-error') {
            mostrarErrorLobby(data.message);
        }
    });

    // Confirmación exitosa de join
    socket.on('join-success', data => {
        console.log('✅ join-success recibido del servidor:', data);
        console.log('✅ Lobby creado correctamente - Esperando jugadores...');

        window._xiroReconnectJoinFallbackTried = false;
        window._xiroFreshJoinPending = false;
        window._xiroPendingLobbyData = null;

        if (typeof data.sessionSecret === 'string' && data.sessionSecret.length > 0) {
            sessionStorage.setItem('xiro_presenter_sessionSecret', data.sessionSecret);
            localStorage.setItem('xiro_presenter_sessionSecret', data.sessionSecret);
        }

        // Tras recargar (F5 o «Reintentar») el lobby sale del join de respaldo de
        // presenter-reconnection.js y en pantalla sigue «Reconectando...»: hay que pintarlo.
        // Tras un corte de red ese join también quita el aviso «DESCONECTADO».
        document.getElementById('presenter-reconnect-overlay')?.remove();
        if (data.roomId && document.querySelector('[data-presenter-view="reconnecting"]')) {
            setSessionId(data.roomId);
            mostrarLobbyNuevo(data.roomId);
        } else if (data.roomId && data.roomId !== getSessionId()) {
            // Sincronizar sessionId con el roomId que el servidor asignó
            console.warn('⚠️ sessionId local difiere del servidor. Actualizando...', {
                local: getSessionId(),
                servidor: data.roomId
            });
            setSessionId(data.roomId);
            document.getElementById('display-pin').innerText = _t(data.roomId);
            mostrarQR(data.roomId);
        }

        // Si el servidor devuelve asignaciones de equipos más recientes, usarlas.
        // Esto cubre el caso en que el presentador carga una partida ya en curso donde
        // los jugadores ya seleccionaron equipo pero el teamConfig local (de URL) tiene
        // players: [] vacíos, provocando que los colores no aparezcan hasta el próximo team-update.
        if (getIsTeamMode() && data.teamMode && Array.isArray(data.teamMode.teams)) {
            const serverTeams = data.teamMode.teams;
            const hasAssignments = serverTeams.some(t => Array.isArray(t.players) && t.players.length > 0);
            if (hasAssignments) {
                const currentConfig = getTeamConfig() || {};
                setTeamConfig({ ...currentConfig, teams: serverTeams });
            }
        }

        // Asegurar que se muestren los equipos desde el inicio
        if (getIsTeamMode() && getTeamConfig()) {
            renderTeamLobby();
            updatePlayersPanel();
        }
    });

    // Jugador se unió
    socket.on('player-joined', onPlayerJoined);

    // Jugador reconectado
    socket.on('player-rejoined', data => {
        const nick = typeof data === 'string' ? data : data.nickname || data;
        handlePlayerRejoined(nick);
    });

    socket.on('game-abandoned', data => {
        handleGameAbandoned(data);
    });

    // Jugador se fue
    socket.on('player-left', data => {
        const nick = typeof data === 'string' ? data : data.nickname || data;
        if (nick === 'HOST') return;

        removeConnectedPlayer(nick);
        deletePlayerData(nick);
        updatePlayersPanel();
        updateAnswerCounter();

        const playerElements = document.querySelectorAll('[data-nickname]');
        playerElements.forEach(elem => {
            if (elem.getAttribute('data-nickname') === nick) {
                elem.remove();
                setTotalPlayers(getTotalPlayers() - 1);
                const pCount = document.getElementById('p-count');
                if (pCount) pCount.innerText = _t(getTotalPlayers());
            }
        });

        if (getTotalPlayers() === 0) {
            const btn = document.getElementById('btn-empezar');
            if (btn) {
                btn.disabled = true;
                btn.style.opacity = '0.5';
                btn.style.cursor = 'not-allowed';
            }
        }
    });

    // Actualización de equipos
    socket.on('team-update', data => {
        const currentTeamConfig = getTeamConfig();
        if (!currentTeamConfig || !getIsTeamMode()) return;

        // CRÍTICO: Preservar isTeamMode y solo actualizar teams
        setTeamConfig({
            isTeamMode: currentTeamConfig.isTeamMode,
            teams: data.teams
        });

        console.log('🔄 Actualización de equipos recibida:', getTeamConfig());

        if (document.getElementById('p-list')) {
            renderTeamLobby();
        }
        updatePlayersPanel();
    });
}
