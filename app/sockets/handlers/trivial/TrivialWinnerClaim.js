'use strict';

/**
 * @fileoverview Reclamo del ganador de una sala de Trivial en Redis. Revelar y pasar de turno pueden detectar al
 * ganador a la vez, incluso en workers distintos: solo quien gana el reclamo lo anuncia y cierra la partida, y pasar de
 * turno no escribe si la clave existe. Cada reclamo lleva su token: solo su dueño lo confirma o lo suelta.
 */

const { getRedisClient } = require('../../../config/redis');
const logger = require('../../../config/logger');

// Mientras se anuncia, el reclamo caduca enseguida: si el worker muere a medias, otro intento puede declararlo
const WINNER_CLAIM_PENDING_TTL_SECONDS = 30;
// Ya anunciado, se guarda más tiempo para que ninguna ruta atrasada vuelva a declararlo ni a pasar de turno
const WINNER_CLAIM_ANNOUNCED_TTL_SECONDS = 600;

const winnerClaimKey = roomId => `trivial:winner:${roomId}`;

// Confirmar y soltar solo si la clave sigue siendo de quien la reclamó (un worker atrasado no toca la de otro)
const CONFIRM_CLAIM_SCRIPT = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', tonumber(ARGV[2]))
return 1`;
const RELEASE_CLAIM_SCRIPT = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
return 1`;

/**
 * Reclama el ganador de la sala en Redis (SET NX con un token propio): revelar y pasar de turno pueden detectarlo a la
 * vez, incluso en workers distintos, y solo el primero lo anuncia y cierra la partida. Si Redis falla se sigue como
 * antes (true): ese token no está en Redis, así que confirmar o soltar no tocará el reclamo de nadie.
 * @param {string} roomId
 * @param {string} claimToken - Identifica este reclamo
 * @returns {Promise<boolean>} true si esta llamada es la que declara el ganador
 */
async function claimWinner(roomId, claimToken) {
    try {
        const redis = await getRedisClient();
        const claimed = await redis.set(winnerClaimKey(roomId), claimToken, {
            NX: true,
            EX: WINNER_CLAIM_PENDING_TTL_SECONDS
        });
        return claimed !== null;
    } catch (err) {
        logger.warn('Trivial winner claim failed, proceeding', { roomId, error: err.message });
        return true;
    }
}

/** Ganador ya anunciado: si el reclamo sigue siendo suyo, pasa a durar 10 minutos. */
async function confirmWinnerClaim(roomId, claimToken) {
    try {
        const redis = await getRedisClient();
        await redis.eval(CONFIRM_CLAIM_SCRIPT, {
            keys: [winnerClaimKey(roomId)],
            arguments: [claimToken, String(WINNER_CLAIM_ANNOUNCED_TTL_SECONDS)]
        });
    } catch (err) {
        logger.warn('Trivial winner claim confirm failed', { roomId, error: err.message });
    }
}

/** El anuncio falló: si el reclamo sigue siendo suyo, lo suelta para que el siguiente intento declare al ganador. */
async function releaseWinnerClaim(roomId, claimToken) {
    try {
        const redis = await getRedisClient();
        await redis.eval(RELEASE_CLAIM_SCRIPT, { keys: [winnerClaimKey(roomId)], arguments: [claimToken] });
    } catch (err) {
        logger.warn('Trivial winner claim release failed', { roomId, error: err.message });
    }
}

module.exports = { winnerClaimKey, claimWinner, confirmWinnerClaim, releaseWinnerClaim };
