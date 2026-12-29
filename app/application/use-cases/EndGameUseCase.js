/**
 * @fileoverview Use Case - End Game
 * @module application/use-cases/EndGameUseCase
 *
 * Encapsula el flujo completo de finalizar una partida:
 * - Validación de partida activa
 * - Cálculo de ranking final
 * - Envío de posiciones a jugadores
 * - Emisión de evento de dominio (GameEndedEvent)
 * - Cleanup de recursos
 *
 * MIGRADO: Ya no usa EndGameCommand (eliminado)
 * Ahora usa lógica directa + EventBus
 */

const EventBus = require('../../domain/events/EventBus');
const { GameEndedEvent } = require('../../domain/events/GameEvents');
const { calculateFinalRanking } = require('../../sockets/utils/RankingCalculator');
const {
    buildQuestionsSnapshot,
    mergeRedisPlayerAnswers,
    mergeCanonicalScores
} = require('../../sockets/utils/SessionSnapshot');
const { calculateMaxPossibleScore } = require('../../domain/services/MaxScoreCalculator');
const { appendListenerStandings } = require('../../domain/services/ListenerStandings');
const { buildPathSummary, buildPathEnding, snapshotPlayedPath } = require('../../domain/services/DecisionPathSummary');
const { reserveGameEnd, markGameEndDone } = require('../../sockets/utils/EndGameClaim');
const { sendFinalPositions, cleanupGame } = require('../../sockets/utils/GameCleanupManager');
const { clearGameTimer } = require('../../state/globalState');
const SessionStore = require('../../services/SessionStore');
const { saveGameSession } = require('../../services/db/game-session.service');
const { getRedisClient } = require('../../config/redis');
const { bestEffort } = require('../../services/best-effort');
const logger = require('../../config/logger');

/**
 * Use Case para finalizar una partida
 */
class EndGameUseCase {
    /**
     * @param {Object} dependencies - Dependencias inyectadas
     */
    constructor(dependencies = {}) {
        this.dependencies = dependencies;
    }

    _getRuntimeDependencies() {
        const { activeGames, players, socketToPlayer, lobbyPlayers, teamConfigs, io } = this.dependencies;
        return { activeGames, players, socketToPlayer, lobbyPlayers, teamConfigs, io };
    }

    async _refreshCanonicalScores(roomId, game) {
        try {
            const rcScores = await getRedisClient();
            const rawScores = await rcScores.hGetAll(`game:scores:${roomId}`);
            if (!rawScores || Object.keys(rawScores).length === 0) {
                return;
            }
            game.scores = mergeCanonicalScores(game.scores, rawScores);
        } catch (scoreErr) {
            logger.warn('EndGameUseCase: no se pudo refrescar scores canónicos', {
                roomId,
                error: scoreErr.message
            });
        }
    }

    async _loadRedisEndGameSnapshot(roomId, game) {
        const mergedPlayerAnswers = { ...(game.playerAnswers || {}) };
        let redisStartTime = null;
        let redisDbSessionId = null;

        try {
            const rc = await getRedisClient();
            const allEntries = await rc.hGetAll(`game:playeranswers:${roomId}`);

            if (allEntries && Object.keys(allEntries).length > 0) {
                mergeRedisPlayerAnswers(mergedPlayerAnswers, allEntries, roomId);
                bestEffort('borrado de respuestas en Redis', { roomId }, () => rc.del(`game:playeranswers:${roomId}`));
            }

            const startTs = await rc.get(`game:started:${roomId}`);
            if (startTs) {
                redisStartTime = Number(startTs);
                bestEffort('borrado del inicio de partida en Redis', { roomId }, () =>
                    rc.del(`game:started:${roomId}`)
                );
            }

            const SessionStore = require('../../services/SessionStore');
            const redisSession = await SessionStore.load(roomId);
            if (redisSession && redisSession.dbSessionId) {
                redisDbSessionId = redisSession.dbSessionId;
            }
        } catch (error) {
            logger.warn('EndGameUseCase: no se pudo leer el estado de Redis; se usa el de memoria', {
                roomId,
                error: error.message
            });
        }

        return { mergedPlayerAnswers, redisStartTime, redisDbSessionId };
    }

    /**
     * Personas que jugaron. No vale ranking.length: en modo equipos el ranking
     * tiene una fila por equipo, no por jugador.
     */
    _countPlayers(game, ranking) {
        if (Array.isArray(game.players) && game.players.length > 0) {
            return game.players.length;
        }
        const scored = Object.keys(game.scores || {}).length;
        return scored || ranking.length;
    }

    _persistSessionNonBlocking({
        roomId,
        game,
        ranking,
        savedRanking,
        reason,
        questionsSnapshot,
        mergedPlayerAnswers,
        redisStartTime,
        redisDbSessionId,
        io
    }) {
        const gameStartTime = redisStartTime || game.gameStartTime || null;
        const currentDbSessionId = redisDbSessionId || game.dbSessionId || null;

        saveGameSession({
            pin: game.roomId || game.pin,
            sessionId: roomId,
            dbId: currentDbSessionId,
            gameType: game.gameType || null,
            startedAt: gameStartTime,
            durationMs: gameStartTime ? Date.now() - gameStartTime : null,
            playerCount: this._countPlayers(game, ranking),
            questionCount: questionsSnapshot.length,
            reason,
            finalRanking: savedRanking,
            questionsSnapshot,
            playerAnswers: mergedPlayerAnswers
        })
            .then(id => {
                if (id) {
                    if (!game.dbSessionId) game.dbSessionId = id;
                    io.to(roomId + ':presenter').emit('results-ready', { sessionId: id });
                }
            })
            .catch(err => logger.error('EndGameUseCase: no se pudo persistir sesión', { error: err.message }));
    }

    _emitGameEndedEvent({ roomId, game, playedPath, ranking, reason, startedAt, maxPossibleScore }) {
        const playerCount = this._countPlayers(game, ranking);
        const questionCount = playedPath.questions.length;
        EventBus.emit(
            'game.ended',
            new GameEndedEvent({
                roomId,
                gameId: roomId,
                pin: game.pin,
                finalRanking: ranking,
                stats: {
                    totalQuestions: questionCount,
                    totalPlayers: playerCount
                },
                duration: Date.now() - (game.startedAt || startedAt),
                playerCount,
                questionCount,
                reason,
                timestamp: Date.now(),
                maxPossibleScore,
                decisionSummary: buildPathSummary(playedPath) || undefined,
                decisionEnding: buildPathEnding(playedPath) || undefined
            })
        );
    }

    _schedulePlayerAutoRedirect(io, roomId) {
        if (!io || typeof io.in !== 'function') {
            setTimeout(() => {
                if (io && typeof io.to === 'function') {
                    io.to(roomId + ':players').emit('game-abandoned', {
                        roomId,
                        reason: 'concluded',
                        message: 'Juego concluido.',
                        code: 'GAME_ENDED'
                    });
                }
            }, 15000);
            return;
        }

        io.in(roomId + ':players')
            .fetchSockets()
            .then(playerSockets => {
                setTimeout(() => {
                    // Sin comprobar s.connected: con varios workers, fetchSockets() devuelve
                    // RemoteSocket para los jugadores de otros workers y esos no tienen esa
                    // propiedad (se quedaban sin redirigir). Emitir a uno ya desconectado no hace nada.
                    playerSockets.forEach(s => {
                        s.emit('game-abandoned', {
                            roomId,
                            reason: 'concluded',
                            message: 'Juego concluido.',
                            code: 'GAME_ENDED'
                        });
                    });
                }, 15000);
            })
            .catch(err => {
                logger.warn('Failed to schedule player auto redirect', { error: err.message });
            });
    }

    async _invalidateSessionState(roomId) {
        await bestEffort('flush y cierre del guardado de sesión', { roomId }, async () => {
            const SessionSaveDebouncer = require('../../services/SessionSaveDebouncer');
            await SessionSaveDebouncer.flush(roomId);
            SessionSaveDebouncer.markClosed(roomId);
        });
        await bestEffort('lápida de sesión en Redis', { roomId }, () =>
            SessionStore.save(roomId, { ended: true, savedAt: Date.now() }, 60)
        );
        await SessionStore.invalidate(roomId);
    }

    async _publishSessionAbandoned(roomId) {
        const syncBus = this.dependencies.syncBus;
        if (!syncBus || typeof syncBus.publishSessionAbandoned !== 'function') {
            return;
        }

        try {
            await syncBus.publishSessionAbandoned(roomId, 'game-ended');
        } catch (err) {
            logger.warn('EndGameUseCase: no se pudo publicar session-abandoned', { error: err.message });
        }
    }

    /**
     * Obtiene el cliente de Redis para la limpieza. Si no está disponible, devuelve null y lo registra.
     * @param {string} roomId - ID de la sala (para el log)
     * @returns {Promise<Object|null>} Cliente de Redis o null
     */
    async _getRedisClientForCleanup(roomId) {
        try {
            return await getRedisClient();
        } catch (error) {
            logger.warn('EndGameUseCase: no se pudo obtener Redis para la limpieza', { roomId, error: error.message });
            return null;
        }
    }

    /**
     * Devuelve el resultado de rechazo si la partida no existe o ya terminó; null si se puede finalizar.
     * @param {string} roomId - ID de la sala
     * @param {Object|undefined} game - Partida activa
     * @returns {Object|null} Resultado de fallo o null
     */
    _rejectUnendableGame(roomId, game) {
        if (!game) {
            return { success: false, error: 'Game not found', code: 'GAME_NOT_FOUND', roomId };
        }
        // endInFlight: otro fin de este mismo worker espera su reclamo en Redis
        if (game.ended || game.endInFlight) return this._alreadyEnded(roomId);
        return null;
    }

    _alreadyEnded(roomId) {
        return { success: false, error: 'Game already ended', code: 'GAME_ALREADY_ENDED', roomId };
    }

    _notEndable(roomId, outcome) {
        if (outcome === 'stale') {
            return { success: false, error: 'Game moved on', code: 'STALE_QUESTION', roomId };
        }
        return { success: false, error: 'Redis unavailable', code: 'REDIS_UNAVAILABLE', roomId };
    }

    /**
     * Reclama el fin en Redis antes de guardar, avisar o limpiar: con varios workers solo termina uno. Mientras
     * espera, la partida ya no avanza aquí (ending). Si otro worker la está terminando, se queda frenada; su
     * reclamo caduca, así que un intento posterior puede terminarla si aquel worker murió a medias. Si otro
     * worker la movió antes, o un juego con decisiones no tiene Redis, no termina y sigue como estaba.
     *
     * @param {string} roomId - ID de sesión
     * @param {Object} game - Partida en memoria
     * @param {Map} activeGames - Partidas de este worker
     * @returns {Promise<Object|null>} Rechazo, o null si este worker la termina
     */
    async _claimEnd(roomId, game, activeGames) {
        game.endInFlight = true;
        game.ending = true;
        const outcome = await reserveGameEnd(roomId, game);
        game.endInFlight = false;
        if (outcome === 'stale' || outcome === 'unavailable') {
            game.ending = false;
            logger.info('EndGameUseCase: fin no reservado', { roomId, outcome });
            return this._notEndable(roomId, outcome);
        }
        const gone = game.ended || activeGames.get(roomId) !== game;
        if (outcome === 'taken' || gone) {
            logger.info('EndGameUseCase: otro worker ya está terminando la partida', { roomId, outcome });
            return this._alreadyEnded(roomId);
        }
        return null;
    }

    _computeFinalRanking(game, teamConfig) {
        const ranking = calculateFinalRanking(game, teamConfig);
        const maxPossibleScore = calculateMaxPossibleScore(game);
        // Sin apodos en el log: solo cuántas filas tiene el ranking.
        logger.info(`EndGameUseCase: Ranking calculado (${ranking.length} entradas)`);
        return { ranking, maxPossibleScore };
    }

    async _persistEndedSession({ roomId, game, playedPath, ranking, teamConfig, reason, io }) {
        const questionsSnapshot = buildQuestionsSnapshot(playedPath);
        const { mergedPlayerAnswers, redisStartTime, redisDbSessionId } = await this._loadRedisEndGameSnapshot(
            roomId,
            game
        );
        this._persistSessionNonBlocking({
            roomId,
            game,
            ranking,
            // Los equipos «Oyente» se guardan aparte, después del ránking y sin posición
            savedRanking: appendListenerStandings(ranking, teamConfig, game.scores),
            reason,
            questionsSnapshot,
            mergedPlayerAnswers,
            redisStartTime,
            redisDbSessionId,
            io
        });
    }

    async _releaseRoom(roomId, { activeGames, players, socketToPlayer, lobbyPlayers, io }) {
        const redisForCleanup = await this._getRedisClientForCleanup(roomId);
        cleanupGame({
            roomId,
            activeGames,
            players,
            socketToPlayer,
            lobbyPlayers,
            clearGameTimer,
            redis: redisForCleanup
        });

        try {
            if (io && typeof io.in === 'function') {
                io.in(roomId).socketsLeave([roomId, roomId + ':players', roomId + ':presenter']);
            }
        } catch (err) {
            logger.warn('Failed to make sockets leave rooms at game end', { roomId, error: err.message });
        }
    }

    _logGameEnded(roomId, reason, ranking) {
        logger.info(`EndGameUseCase: Partida ${roomId} finalizada (${reason})`);
        logger.info('Ranking final top 3', { roomId, topScores: ranking.slice(0, 3).map(row => row.pts) });
    }

    /**
     * Ejecutar: finalizar partida
     * @param {Object} params
     * @param {string} params.roomId - ID de la sala
     * @param {string} [params.reason='completed'] - Razón de finalización
     * @returns {Promise<Object>} { success, ranking?, error? }
     */
    async execute({ roomId, reason = 'completed' }) {
        const startedAt = Date.now();

        try {
            const SessionSaveDebouncer = require('../../services/SessionSaveDebouncer');
            await SessionSaveDebouncer.flush(roomId);

            const runtime = this._getRuntimeDependencies();
            const { io } = runtime;
            const game = runtime.activeGames?.get(roomId);
            const rejection = this._rejectUnendableGame(roomId, game);
            if (rejection) return rejection;

            const claimRefusal = await this._claimEnd(roomId, game, runtime.activeGames);
            if (claimRefusal) return claimRefusal;

            game.ended = true;
            // Resultados y resumen salen de esta foto: el camino ya no cambia aunque llegue tarde un avance
            const playedPath = snapshotPlayedPath(game);
            await this._refreshCanonicalScores(roomId, game);

            const teamConfig = runtime.teamConfigs?.get(roomId);
            const { ranking, maxPossibleScore } = this._computeFinalRanking(game, teamConfig);
            await this._persistEndedSession({ roomId, game, playedPath, ranking, teamConfig, reason, io });

            logger.info(`EndGameUseCase: Limpiando timer de partida: ${roomId}`);
            clearGameTimer(roomId);

            this._emitGameEndedEvent({ roomId, game, playedPath, ranking, reason, startedAt, maxPossibleScore });
            await sendFinalPositions({ io, roomId, ranking, teamConfig });

            this._schedulePlayerAutoRedirect(io, roomId);
            await this._invalidateSessionState(roomId);
            await this._publishSessionAbandoned(roomId);
            await this._releaseRoom(roomId, runtime);

            await markGameEndDone(roomId, game);
            this._logGameEnded(roomId, reason, ranking);
            return { success: true, ranking, roomId, timestamp: Date.now() };
        } catch (error) {
            logger.error('EndGameUseCase: Error crítico', { roomId, error: error.message, stack: error.stack });
            return { success: false, error: error.message, roomId, timestamp: Date.now() };
        }
    }
}

module.exports = EndGameUseCase;
