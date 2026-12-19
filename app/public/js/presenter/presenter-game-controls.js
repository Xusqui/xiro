import { getSocket } from './presenter-socket-config.js?v=20260922172926';
import { getPlayersData, updatePlayerData, getSessionId, getTeamConfig } from './presenter-state.js?v=20260922172926';
import { renderCommentSlide, updatePlayersPanel } from './presenter-game-ui.js?v=20260922172926';
import { currentSlideFooterText } from '../core/slide-footer-dom.js?v=20261017120000';

/**
 * Pausar/reanudar timer
 */
export function togglePauseTimer() {
    console.log('🖱️  togglePauseTimer clicked');
    const socket = getSocket();
    const sessionId = getSessionId();

    console.log('📊 Estado actual:', {
        sessionId,
        timerPaused: window.timerPaused,
        socketConnected: socket?.connected
    });

    if (!sessionId) {
        console.error('❌ No hay sessionId, no se puede pausar/reanudar timer');
        return;
    }

    if (window.timerPaused) {
        console.log('▶️  Emitiendo resume-timer');
        socket.emit('resume-timer', sessionId);
    } else {
        console.log('⏸️  Emitiendo pause-timer');
        socket.emit('pause-timer', sessionId);
    }
}

/**
 * Revelar respuesta manualmente
 */
export function revealAnswerClick() {
    const socket = getSocket();
    const sessionId = getSessionId();

    if (!sessionId) {
        console.error('❌ No hay sessionId, no se puede revelar respuesta');
        return;
    }

    if (!socket || !socket.connected) {
        console.error('❌ Socket no conectado, no se puede revelar respuesta');
        return;
    }

    console.log('📤 Emitiendo reveal-answer manual:', sessionId);
    socket.emit('reveal-answer', sessionId);
}

/**
 * Asignar puntos manuales (para slides de comentario)
 */
export function assignManualPoints(nameOrTeam, points, isTeam = false) {
    const socket = getSocket();
    const sessionId = getSessionId();
    const teamConfig = getTeamConfig();
    const playersData = getPlayersData();

    if (isTeam && teamConfig && teamConfig.teams) {
        const team = teamConfig.teams.find(t => t.name === nameOrTeam);
        if (team && team.players.length > 0) {
            socket.emit('manual-points', {
                sessionId,
                nicknames: team.players,
                points
            });

            team.players.forEach(playerNick => {
                updatePlayerData(playerNick, { score: (playersData[playerNick]?.score || 0) + points });
            });

            updatePlayersPanel();
            renderCommentSlide({
                comment_text: document.querySelector('h1').textContent,
                slide_footer: currentSlideFooterText()
            });
        }
    } else {
        socket.emit('manual-points', { sessionId, nickname: nameOrTeam, points });

        updatePlayerData(nameOrTeam, { score: (playersData[nameOrTeam]?.score || 0) + points });
        updatePlayersPanel();
        renderCommentSlide({
            comment_text: document.querySelector('h1').textContent,
            slide_footer: currentSlideFooterText()
        });
    }
}
