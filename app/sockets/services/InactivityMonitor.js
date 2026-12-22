/**
 * @fileoverview Aviso y cierre de partidas abandonadas. Pasado GAME_CLEANUP_INTERVAL sin que nadie haga nada,
 * el presentador (o el jugador en solitario) ve una cuenta atrás de 60 s; si nadie responde, la partida se cierra.
 * Cada worker anota la actividad en memoria y la vuelca a Redis en cada ciclo: responder no cuesta ninguna
 * llamada. La cuenta atrás es del servidor, porque el navegador duerme los temporizadores de una pestaña oculta.
 */

'use strict';

const runtimeConfig = require('../../config/runtime-config');
const logger = require('../../config/logger');
const EventBus = require('../../domain/events/EventBus');
const SessionStore = require('../../services/SessionStore');
const activityStore = require('../../services/SessionActivityStore');
const { pushSessionLog } = require('../../services/game-logs.service');
const { closeSession } = require('./SessionCloser');

const TICK_MS = 5000;
const WARNING_MS = 60000;
// Otro worker puede tardar un ciclo en volcar una respuesta dada en el último segundo
const FLUSH_GRACE_MS = TICK_MS;
// Quien no tiene la partida en memoria deja que la cierre (y la guarde) quien sí la tiene
const REMOTE_GRACE_MS = 2 * TICK_MS;
// Una marca sin sesión se olvida cuando ya nadie puede estar avisando de ella
const ORPHAN_GRACE_MS = 10 * WARNING_MS;

// Acciones de una persona. Fuera quedan las automáticas: latidos, relojes, reconexiones y consultas de estado.
const ACTIVITY_EVENTS = new Set([
    'start-game',
    'next-question',
    'previous-slide',
    'reveal-answer',
    'choose-path',
    'pause-timer',
    'resume-timer',
    'manual-points',
    'word-cloud-hide',
    'set-reactions',
    'send-reaction',
    'select-team',
    'submit-answer',
    'word-search-hint',
    'word-search-found',
    'fill-blanks-hint',
    'fill-blanks-check',
    'trivial-start',
    'trivial-roll-dice',
    'trivial-move',
    'trivial-category-chosen'
]);

const presenterRoom = roomId => `${roomId}:presenter`;

class InactivityMonitor {
    /**
     * @param {Object} dependencies - Maps de globalState, io y syncBus (ver socket.handlers.js)
     * @param {{now?: () => number}} [options]
     */
    constructor(dependencies, { now = Date.now } = {}) {
        this.dependencies = dependencies;
        this.now = now;
        this.pendingActivity = new Map();
        this.isTicking = false;
        EventBus.on('player.joined', event => this.touch(event.gameId));
    }

    isLocal(roomId) {
        const { activeGames, lobbyPlayers } = this.dependencies;
        return activeGames.has(roomId) || lobbyPlayers.has(roomId);
    }

    touch(roomId) {
        if (roomId) this.pendingActivity.set(String(roomId), this.now());
    }

    async flushActivity() {
        const { activeGames, lobbyPlayers } = this.dependencies;
        const batch = new Map(this.pendingActivity);
        this.pendingActivity.clear();
        try {
            await activityStore.recordActivity(batch);
        } catch (error) {
            // Se reintenta en el próximo ciclo, sin pisar lo anotado mientras tanto
            batch.forEach((at, roomId) => this.pendingActivity.has(roomId) || this.pendingActivity.set(roomId, at));
            throw error;
        }
        await activityStore.trackSessions([...new Set([...activeGames.keys(), ...lobbyPlayers.keys()])], this.now());
    }

    async sessionExists(roomId) {
        if (this.isLocal(roomId)) return true;
        const stored = await SessionStore.load(roomId);
        return Boolean(stored) && stored.ended !== true;
    }

    async warnIdleSessions(warnings) {
        const idleLimit = this.now() - runtimeConfig.get('GAME_CLEANUP_INTERVAL');
        for (const { value: roomId, score: lastActivity } of await activityStore.listIdleSessions(idleLimit)) {
            if (warnings.has(roomId)) continue;
            if (await this.sessionExists(roomId)) {
                await activityStore.startWarning(roomId, this.now());
            } else if (lastActivity < idleLimit - ORPHAN_GRACE_MS) {
                await activityStore.forgetSession(roomId);
            }
        }
    }

    async closeInactive(roomId) {
        logger.warn('Session closed by inactivity', { roomId });
        await pushSessionLog(roomId, {
            level: 'warn',
            event: 'game-abandoned',
            actor: 'system',
            message: 'Session closed by inactivity',
            data: { reason: 'inactivity' }
        });
        await closeSession({ roomId, reason: 'inactivity', dependencies: this.dependencies });
    }

    async settle(roomId, warnedAt) {
        const closeAfterMs = WARNING_MS + FLUSH_GRACE_MS + (this.isLocal(roomId) ? 0 : REMOTE_GRACE_MS);
        const outcome = await activityStore.settleWarning(roomId, this.now(), closeAfterMs);
        if (outcome === 'waiting') {
            // Cada worker avisa a los suyos en cada ciclo: quien reconecta a mitad también lo recibe
            const remainingMs = Math.max(0, warnedAt + WARNING_MS - this.now());
            this.dependencies.io.local.to(presenterRoom(roomId)).emit('inactivity-warning', { remainingMs });
        } else if (outcome === 'cleared') {
            this.dependencies.io.to(presenterRoom(roomId)).emit('inactivity-cleared');
        } else if (outcome === 'close') {
            await this.closeInactive(roomId);
        }
    }

    async settleAll(warnings) {
        for (const [roomId, warnedAt] of warnings) {
            try {
                await this.settle(roomId, warnedAt);
            } catch (error) {
                logger.error('Inactivity: session not settled', { roomId, error: error.message });
            }
        }
    }

    /** Un ciclo completo. Nunca lanza: sin Redis se registra y se reintenta en el siguiente. */
    async tick() {
        if (this.isTicking) return;
        this.isTicking = true;
        try {
            await this.flushActivity();
            await this.warnIdleSessions(await activityStore.listWarnings());
            await this.settleAll(await activityStore.listWarnings());
        } catch (error) {
            logger.warn('Inactivity check skipped', { error: error.message });
        } finally {
            this.isTicking = false;
        }
    }

    async handleKeepAlive(socket) {
        const roomId = socket.data?.roomId;
        if (!roomId || !socket.rooms.has(presenterRoom(roomId))) return;
        this.touch(roomId);
        try {
            await activityStore.keepAlive(roomId, this.now());
            this.dependencies.io.to(presenterRoom(roomId)).emit('inactivity-cleared');
        } catch (error) {
            logger.warn('Keep-alive not stored; it will be flushed later', { roomId, error: error.message });
        }
    }

    /**
     * Anota la actividad de un socket y atiende su «Seguir jugando».
     * @param {import('socket.io').Socket} socket
     */
    registerSocket(socket) {
        socket.use(([event], next) => {
            if (ACTIVITY_EVENTS.has(event)) this.touch(socket.data?.roomId);
            next();
        });
        socket.on('keep-session-alive', () => this.handleKeepAlive(socket));
    }
}

module.exports = { InactivityMonitor, ACTIVITY_EVENTS, TICK_MS, WARNING_MS };
