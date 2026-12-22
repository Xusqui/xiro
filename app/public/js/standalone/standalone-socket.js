/**
 * @fileoverview Capa de comunicación Socket.IO del modo Standalone.
 *
 * El backend liga cada socket a UN único rol (presentador o jugador) al
 * hacer join-lobby / join-presenter-lobby (ver JoinGameCommand._joinSocketRooms).
 * Como Standalone no tiene presentador humano, abrimos DOS conexiones:
 *  - "presenter": se une como HOST y es la única autorizada a start-game /
 *    next-question (assertIsPresenter exige estar en la room roomId:presenter).
 *  - "player": se une con el nickname real, responde preguntas y recibe
 *    su feedback (answer-result).
 */

'use strict';

const StandaloneSocket = (() => {
    let presenterSocket = null;
    let playerSocket = null;
    let handlers = {};

    function _generateSessionId(pin) {
        const randomNumber = Math.floor(Math.random() * 10000)
            .toString()
            .padStart(4, '0');
        return `${pin.toUpperCase()}-${randomNumber}`;
    }

    function _createSocket(playerId) {
        return io({
            transports: ['websocket'],
            reconnection: true,
            reconnectionAttempts: 3,
            timeout: 20000,
            auth: { playerId }
        });
    }

    function _wirePlayerEvents(socket) {
        // Logo + cuenta atrás: el servidor no arranca la partida hasta que termina
        socket.on('game-intro', data => handlers.onGameIntro && handlers.onGameIntro(data));
        socket.on('game-started', data => handlers.onGameStarted && handlers.onGameStarted(data));
        socket.on('new-question', data => handlers.onNewQuestion && handlers.onNewQuestion(data));
        socket.on('random-points-reveal', data => handlers.onRandomPointsReveal && handlers.onRandomPointsReveal(data));
        socket.on('answer-result', data => handlers.onAnswerResult && handlers.onAnswerResult(data));
        // 'reveal-answer' NO se escucha aquí: el servidor envía a la room ':players'
        // una versión reducida (correctAnswer/justification/correctOrder únicamente,
        // ver GameEndManager.emitRevealPayloads) porque en una partida real el
        // presentador (pantalla compartida) es quien muestra el resto. En Standalone
        // no hay pantalla compartida, así que usamos el payload completo que sí le
        // llega al socket "presenter" (ver _wirePresenterEvents) — evita duplicar
        // el manejo con datos incompletos.
        socket.on('ranking-update', data => handlers.onRankingUpdate && handlers.onRankingUpdate(data));
        socket.on('game-max-score', data => handlers.onMaxScore && handlers.onMaxScore(data));
        // Juego con decisiones: el camino jugado llega antes de 'game-ended'
        socket.on('decision-path-summary', data => handlers.onPathSummary && handlers.onPathSummary(data));
        socket.on('game-ended', ranking => handlers.onGameEnded && handlers.onGameEnded(ranking));
        socket.on('blocked-answer', data => handlers.onBlockedAnswer && handlers.onBlockedAnswer(data));
        socket.on('answer-error', data => handlers.onError && handlers.onError('answer-error', data));
        socket.on('disconnect', reason => handlers.onDisconnected && handlers.onDisconnected('player', reason));
    }

    function _wirePresenterEvents(socket) {
        for (const errorEvent of ['game-start-error', 'next-question-error', 'choose-path-error']) {
            socket.on(errorEvent, data => handlers.onError && handlers.onError(errorEvent, data));
        }
        // Payload completo (correctIndex/correctIndices/correctWord/correctMatches/
        // correctOrder/stats/...), ver nota en _wirePlayerEvents.
        socket.on('reveal-answer', data => handlers.onRevealAnswer && handlers.onRevealAnswer(data));
        const inactivityNotice = typeof window === 'undefined' ? null : window.XiroInactivityNotice;
        inactivityNotice?.attach(socket, { onClose: () => handlers.onCloseRequested?.() });
        socket.on('game-abandoned', data => {
            if (data?.reason === 'inactivity') handlers.onClosedByInactivity?.();
        });
        socket.on('disconnect', reason => handlers.onDisconnected && handlers.onDisconnected('presenter', reason));
    }

    function _waitForJoinSuccess(socket) {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                cleanup();
                reject(new Error('timeout'));
            }, 10000);

            function onSuccess(data) {
                cleanup();
                resolve(data);
            }
            function onError(data) {
                cleanup();
                const joinError = new Error(data?.message || 'join-error');
                // El código permite reaccionar, p. ej. pedir la contraseña de lanzamiento
                joinError.code = data?.code || null;
                reject(joinError);
            }
            function cleanup() {
                clearTimeout(timeout);
                socket.off('join-success', onSuccess);
                socket.off('join-error', onError);
            }

            socket.once('join-success', onSuccess);
            socket.once('join-error', onError);
        });
    }

    /**
     * Crea la sesión, une presentador (HOST oculto) y jugador real, y arranca el juego.
     * @param {{pin:string, nickname:string}} params
     * @param {Object} eventHandlers - callbacks: onGameStarted, onNewQuestion, onAnswerResult,
     *   onGameIntro, onRevealAnswer, onRankingUpdate, onMaxScore, onPathSummary, onGameEnded, onBlockedAnswer, onJoinError,
     *   onError, onDisconnected, onCloseRequested, onClosedByInactivity
     * @returns {Promise<{sessionId:string}>}
     */
    async function startSession({ pin, nickname }, eventHandlers) {
        handlers = eventHandlers || {};

        const sessionId = _generateSessionId(pin);
        const presenterPlayerId = crypto.randomUUID();
        const playerPlayerId = crypto.randomUUID();

        // Publicado de inmediato (no solo al terminar con éxito) para que
        // abandonAndDisconnect() pueda limpiar la sesión en el servidor
        // incluso si el join falla a mitad de camino.
        StandaloneState.get().sessionId = sessionId;

        presenterSocket = _createSocket(presenterPlayerId);
        _wirePresenterEvents(presenterSocket);

        playerSocket = _createSocket(playerPlayerId);
        _wirePlayerEvents(playerSocket);

        // isStandalone: el admin la lista como «Modo solitario» en «Juegos en curso»
        const presenterJoinData = {
            pin,
            sessionId,
            playerId: presenterPlayerId,
            isTeamMode: false,
            isStandalone: true
        };
        // Contraseña de lanzamiento: token de POST /api/launch-unlock guardado para este PIN
        const launchUnlock = typeof window === 'undefined' ? null : window.XiroLaunchUnlock;
        const launchToken = launchUnlock ? launchUnlock.getStoredToken(pin) : null;
        if (launchToken) presenterJoinData.launchToken = launchToken;

        const presenterJoinPromise = _waitForJoinSuccess(presenterSocket);
        presenterSocket.emit('join-presenter-lobby', presenterJoinData);
        await presenterJoinPromise;

        const playerJoinPromise = _waitForJoinSuccess(playerSocket);
        playerSocket.emit('join-lobby', {
            pin,
            sessionId,
            nickname,
            playerId: playerPlayerId
        });
        await playerJoinPromise;

        presenterSocket.emit('start-game', sessionId);

        return { sessionId, presenterPlayerId, playerPlayerId };
    }

    /**
     * Envía la respuesta del jugador. answerType/campos dependen del tipo de pregunta
     * (ver contrato en app/application/commands/submit-answer/*).
     * @returns {Promise<Object>} ack del servidor { ok, success, reason? }
     */
    function submitAnswer(payload) {
        return new Promise(resolve => {
            if (!playerSocket) {
                resolve({ ok: false, reason: 'not-connected' });
                return;
            }
            playerSocket.emit('submit-answer', payload, ack => {
                resolve(ack || { ok: true });
            });
        });
    }

    /** Sopa de letras: pide dónde empieza la palabra `wordIndex` (vale la mitad). */
    function requestWordSearchHint(wordIndex) {
        return new Promise(resolve => {
            if (!playerSocket) {
                resolve({ ok: false, reason: 'not-connected' });
                return;
            }
            playerSocket.emit('word-search-hint', { wordIndex }, ack => resolve(ack || { ok: false }));
        });
    }

    /** Completa la frase: pide una letra del hueco `blankIndex` (la palabra vale 70/40/25 %). */
    function requestFillBlanksHint(blankIndex) {
        return new Promise(resolve => {
            if (!playerSocket) {
                resolve({ ok: false, reason: 'not-connected' });
                return;
            }
            playerSocket.emit('fill-blanks-hint', { blankIndex }, ack => resolve(ack || { ok: false }));
        });
    }

    function nextQuestion() {
        const { sessionId, currentIndex } = StandaloneState.get();
        if (presenterSocket && sessionId) {
            presenterSocket.emit('next-question', sessionId, currentIndex);
        }
    }

    /** Juego con decisiones: el jugador elige el camino (solo lo acepta el presentador oculto). */
    function choosePath(option) {
        const { sessionId, currentIndex } = StandaloneState.get();
        if (presenterSocket && sessionId) presenterSocket.emit('choose-path', { roomIdOrPin: sessionId, fromIndex: currentIndex, option });
    }

    const CLOSE_TIMEOUT_MS = 2000;

    // El esquema Joi de abandon-game (validation.js → abandonGameSchema) exige
    // `roomIdOrPin`; socket.handlers.js también lo acepta para comprobar el rol.
    // Con `{ roomId }` la validación fallaba y la sesión seguía activa.
    function _emitAbandon(sessionId) {
        presenterSocket.emit('abandon-game', { roomIdOrPin: sessionId, reason: 'abandoned' });
    }

    function _disconnectAll() {
        if (presenterSocket) {
            presenterSocket.disconnect();
            presenterSocket = null;
        }
        if (playerSocket) {
            playerSocket.disconnect();
            playerSocket = null;
        }
        handlers = {};
    }

    // Si el juego ya terminó de forma natural (game-ended), EndGameUseCase
    // ya limpió la sesión en el servidor: no hace falta abandonar.
    function _canAbandon() {
        const state = StandaloneState.get();
        return Boolean(presenterSocket && state.sessionId && !state.ended);
    }

    /**
     * Al cerrar la página: pide el abandono y deja las conexiones abiertas. Socket.IO
     * despacha cada evento en process.nextTick y lo descarta si el DISCONNECT llegó en
     * la misma lectura, así que no se desconecta a mano: el navegador cierra el
     * transporte después de enviar.
     */
    function abandonOnUnload() {
        if (_canAbandon()) _emitAbandon(StandaloneState.get().sessionId);
    }

    /** Best-effort y síncrono: para «Jugar de nuevo» y los fallos al arrancar. */
    function abandonAndDisconnect() {
        try {
            if (_canAbandon()) _emitAbandon(StandaloneState.get().sessionId);
        } catch (_) {
            /* best-effort */
        }
        _disconnectAll();
    }

    /**
     * «Cerrar partida»: pide el abandono y espera a que el servidor lo confirme
     * (game-abandoned) o lo rechace antes de desconectar, para que la sesión
     * deje de figurar como activa. Nunca tarda más de CLOSE_TIMEOUT_MS.
     * @returns {Promise<void>}
     */
    function closeSession() {
        if (!_canAbandon() || !presenterSocket.connected) {
            abandonAndDisconnect();
            return Promise.resolve();
        }
        const socket = presenterSocket;
        return new Promise(resolve => {
            const events = ['game-abandoned', 'abandon-game-error', 'error'];
            const timer = setTimeout(finish, CLOSE_TIMEOUT_MS);
            function finish() {
                clearTimeout(timer);
                events.forEach(evt => socket.off(evt, finish));
                _disconnectAll();
                resolve();
            }
            events.forEach(evt => socket.once(evt, finish));
            _emitAbandon(StandaloneState.get().sessionId);
        });
    }

    return {
        startSession,
        submitAnswer,
        requestWordSearchHint,
        requestFillBlanksHint,
        nextQuestion,
        choosePath,
        abandonOnUnload,
        abandonAndDisconnect,
        closeSession
    };
})();
