import { syncPrevButton } from './presenter-slide-nav.js?v=20261026120000';
import { publishCurrentCountdown } from './presenter-question-timer.js?v=20260922172926';
import { getPlayersData, updatePlayerData } from './presenter-state.js?v=20260922172926';
import { stopHowTo, updatePlayersPanel, removeFloatingCards, renderPodio } from './presenter-game-ui.js?v=20260922172926';
import { cleanupRevealElements } from './presenter-reveal.js?v=20260922172926';
import { hasPathSummary, renderPathSummary } from './presenter-decision.js?v=20261217120000';
import { updateAnswerCounter } from './presenter-answer-counter.js?v=20260922172926';
import { renderWaitingPanel } from './presenter-waiting-panel.js?v=20260922172926';

/** Marca la respuesta del jugador; false si no está en playersData. */
function applyAnswerResult(playersData, answer) {
    const { nickname, isCorrect, totalScore, streakInfo } = answer;
    const player = playersData[nickname];
    if (!player) return false;
    player.answered = true;
    player.correct = isCorrect;
    if (typeof totalScore === 'number') {
        player.score = totalScore;
    }
    if (streakInfo) {
        player.streakInfo = streakInfo;
    }
    return true;
}

/** Al terminar: sin datos de sesión ni ?session= en la URL, para que al reabrir no intente reconectar. */
function forgetFinishedSession() {
    localStorage.removeItem('xiro_presenter_sessionId');
    localStorage.removeItem('xiro_presenter_pin');
    sessionStorage.removeItem('xiro_presenter_sessionId');
    sessionStorage.removeItem('xiro_presenter_pin');
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('session');
    window.history.replaceState({}, '', cleanUrl);
    console.log('🧹 Sesión limpiada tras fin de juego');
}

export function registerRoundEvents(socket) {
    // Respuesta individual
    socket.on('answer-result', data => {
        console.log('📩 answer-result recibido (individual):', data);
        const { nickname } = data;

        const playersData = getPlayersData();
        if (applyAnswerResult(playersData, data)) {
            console.log('✅ playersData actualizado para', nickname, ':', playersData[nickname]);
            updatePlayersPanel();

            // Actualizar contador de respuestas
            updateAnswerCounter();
            renderWaitingPanel();
        } else {
            console.warn('⚠️  nickname no encontrado en playersData:', nickname);
        }
    });

    // Batch de respuestas
    socket.on('answer-result-batch', raw => {
        const data = raw._b64 ? JSON.parse(atob(raw.data)) : raw;
        console.log('📦 answer-result-batch recibido:', data);
        const playersData = getPlayersData();
        if (data.answers && Array.isArray(data.answers)) {
            data.answers.forEach(answer => applyAnswerResult(playersData, answer));
            console.log('✅ playersData actualizado en batch, total:', data.answers.length);
            updatePlayersPanel();

            // Actualizar contador de respuestas
            updateAnswerCounter();
            renderWaitingPanel();
        }
    });

    // Actualización de ranking
    let latestRankingTime = 0;
    socket.on('new-question', () => {
        latestRankingTime = 0;
    });
    socket.on('ranking-update', data => {
        if (data.timestamp < latestRankingTime) return;
        if (Number.isFinite(data.timestamp)) latestRankingTime = data.timestamp;
        if (data.ranking) {
            data.ranking.forEach(player => {
                updatePlayerData(player.nickname, { score: player.score });
            });
            updatePlayersPanel();
        }
    });

    // Pausar timer
    socket.on('timer-paused', data => {
        console.log('⏸️  Frontend: timer-paused recibido', data);
        window.timerPaused = true;
        window.currentSeconds = Math.ceil(data.remainingTime);

        const timerEl = document.getElementById('timer');
        if (timerEl) {
            timerEl.classList.remove('border-plum-500');
            timerEl.classList.add('border-yellow-500', 'bg-yellow-500/20');
            timerEl.innerText = _t(window.currentSeconds);
        }

        publishCurrentCountdown();
        console.log('✅ Frontend: Timer pausado - Tiempo restante:', window.currentSeconds);
    });

    // Reanudar timer
    socket.on('timer-resumed', data => {
        console.log('▶️  Frontend: timer-resumed recibido', data);
        window.timerPaused = false;
        window.currentSeconds = Math.ceil(data.remainingTime);

        const timerEl = document.getElementById('timer');
        if (timerEl) {
            timerEl.classList.remove('border-yellow-500', 'bg-yellow-500/20');
            timerEl.classList.add('border-plum-500');
        }

        publishCurrentCountdown();
        console.log('✅ Frontend: Timer reanudado - Tiempo restante:', window.currentSeconds);
    });

    // Fin de juego
    socket.on('game-ended', (ranking, ack) => {
        console.log('🎯 game-ended recibido. Ranking:', ranking);

        stopHowTo();
        removeFloatingCards();

        // CRÍTICO: Limpiar elementos de reveal antes de mostrar podio
        cleanupRevealElements();
        syncPrevButton(false);

        forgetFinishedSession();

        // Juegos con decisiones: el resumen del camino sustituye al podio
        if (hasPathSummary()) renderPathSummary();
        else renderPodio(ranking);

        if (typeof ack === 'function') ack();
    });

    // Resultados persistidos en BD — actualizar botón de descarga con el ID real
    socket.on('results-ready', ({ sessionId: dbId }) => {
        const btn = document.getElementById('csv-download-btn');
        if (btn) {
            btn.href = `/api/results/session/${dbId}/export.csv`;
            btn.setAttribute('download', '');
            btn.removeAttribute('data-pending');
            btn.classList.remove('bg-gray-500', 'opacity-60', 'cursor-wait');
            btn.classList.add('bg-emerald-600', 'hover:bg-emerald-500');
            btn.innerHTML = _tHtml('<i class="fas fa-download mr-2"></i>Descargar resultados CSV');
        }
    });
}
