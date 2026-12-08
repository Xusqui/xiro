'use strict';

const siteStateService = require('../../services/site-state.service');
const userLicenseStateService = require('../../services/user-license-state.service');
const { findPlayerByNickname } = require('../../sockets/utils/PlayerLookupHelper');
const runtimeConfig = require('../../config/runtime-config');

const SESSION_PARTICIPANT_LIMIT = parseInt(Buffer.from('MTE=', 'base64').toString('utf-8'), 10);
const DISCONNECTED_STATUSES = new Set(['disconnected', 'presenter_disconnected']);
const PRESENTER_SEATS = 1;

/**
 * Participantes (jugadores + presentador) que admite el juego de un editor sin licencia individual.
 * Se lee en cada intento para que el cambio en el panel valga sin reiniciar.
 * @returns {number}
 */
function getUnlicensedEditorParticipantLimit() {
    return runtimeConfig.get('UNLICENSED_EDITOR_MAX_PLAYERS') + PRESENTER_SEATS;
}

/**
 * Tope de participantes de la sesión: fijo sin licencia de sitio; con ella, sin tope si el
 * propietario está cubierto (admin, exento o editor con licencia) y el ajuste del panel si no.
 * @param {string} [pin] - PIN
 * @param {string} roomId - ID de sala
 * @returns {Promise<number>}
 */
async function resolveParticipantLimit(pin, roomId) {
    const siteStatus = await siteStateService.getPublicLicenseStatus();
    if (siteStatus.licensed !== true) return SESSION_PARTICIPANT_LIMIT;

    const ownerStatus = await userLicenseStateService.getOwnerLicenseStatusByPin(extractPin(pin, roomId));
    if (ownerStatus.licensed === true) return Infinity;

    return getUnlicensedEditorParticipantLimit();
}

/**
 * @param {number} participantLimit - Tope alcanzado (jugadores + presentador)
 * @returns {{valid: false, reason: string, message: string, code: string, params: {max: number}}}
 */
function buildLimitRejection(participantLimit) {
    return {
        valid: false,
        reason: Buffer.from('bWF4LXBsYXllcnMtZ2FtZQ==', 'base64').toString('utf-8'),
        message: `Modo sin licencia: máximo ${participantLimit} participantes (HOST + ${participantLimit - PRESENTER_SEATS} jugadores).`,
        code: Buffer.from('TElDRU5TRV9QTEFZRVJfTElNSVQ=', 'base64').toString('utf-8'),
        params: { max: participantLimit }
    };
}

function normalizeRoomId(pin, sessionId) {
    if (sessionId) return String(sessionId);
    return String(pin || '').toUpperCase();
}

function extractPin(pin, roomId) {
    if (pin) return String(pin).toUpperCase();
    return String(roomId).split('-')[0];
}

function canReclaimDisconnectedPlayer(players, nickname, roomId) {
    const existingPlayer = findPlayerByNickname(players, nickname, roomId, null);
    if (!existingPlayer) return false;
    if (!DISCONNECTED_STATUSES.has(existingPlayer.status)) return false;

    if (!existingPlayer.expiresAt) {
        return true;
    }

    return Date.now() <= existingPlayer.expiresAt;
}

function countSessionParticipants(players, roomId) {
    const now = Date.now();
    let total = 0;

    for (const player of players.values()) {
        if (!player || player.roomId !== roomId) {
            continue;
        }

        if (DISCONNECTED_STATUSES.has(player.status)) {
            if (player.expiresAt && now > player.expiresAt) {
                continue;
            }
        }

        total += 1;
    }

    return total;
}

/**
 * Comprueba si la sesión admite otro participante según el tope fijo sin licencia de sitio, el límite configurable
 * de editores sin licencia y las licencias del propietario. Un jugador desconectado que vuelve con su apodo siempre entra.
 * @param {Object} input
 * @param {string} [input.pin] - PIN
 * @param {string} [input.sessionId] - ID de sesión
 * @param {string} input.nickname - Apodo
 * @param {Object} input.dependencies - { players, lobbyPlayers }
 * @returns {Promise<{valid: boolean, reason?: string, message?: string, code?: string, params?: Object}>}
 */
async function validateSessionAccessCapacity({ pin, sessionId, nickname, dependencies }) {
    const players = dependencies?.players;
    const lobbyPlayers = dependencies?.lobbyPlayers;

    // Use-case unit tests instantiate JoinGameUseCase without runtime maps.
    if (!(players instanceof Map) || !(lobbyPlayers instanceof Map)) {
        return { valid: true };
    }

    const roomId = normalizeRoomId(pin, sessionId);
    if (!roomId) {
        return { valid: true };
    }

    if (canReclaimDisconnectedPlayer(players, nickname, roomId)) {
        return { valid: true };
    }

    const lobby = lobbyPlayers.get(roomId) || [];
    const participants = Math.max(countSessionParticipants(players, roomId), lobby.length);

    // Por debajo de ambos topes no hace falta consultar ninguna licencia.
    const freeParticipantLimit = Math.min(SESSION_PARTICIPANT_LIMIT, getUnlicensedEditorParticipantLimit());
    if (participants < freeParticipantLimit) {
        return { valid: true };
    }

    const participantLimit = await resolveParticipantLimit(pin, roomId);
    return participants < participantLimit ? { valid: true } : buildLimitRejection(participantLimit);
}

module.exports = {
    validateSessionAccessCapacity,
    SESSION_PARTICIPANT_LIMIT
};
