'use strict';

const { getRedisClient } = require('../../config/redis');
const { setTimeout: delay } = require('node:timers/promises');
const logger = require('../../config/logger');

async function persistOnce({ sessionId, dbId, reason }, write) {
    if (!sessionId) return write(dbId);
    const redis = await getRedisClient();
    const key = `game:dbsessionid:${sessionId}`;
    const lock = `game:dbsession-lock:${sessionId}`;
    const readId = async () => Number(await redis.get(key)) || null;
    let id = (await readId()) || dbId;
    // El candado caduca solo. Una vez publicado el id, las actualizaciones no esperan.
    if (!id) {
        const owner = await redis.set(lock, '1', { NX: true, EX: 30 });
        id = await readId();
        if (!owner) {
            for (let attempt = 0; !id && attempt < 40; attempt++) {
                await delay(50);
                id = await readId();
            }
            if (!id) throw new Error('Timed out waiting for game session row');
        }
    }
    const result = await write(id);
    const savedId = result.rows[0].id;
    await redis.set(key, String(savedId), { EX: 21600 });
    if (reason === 'auto-saved') {
        if (id) logger.debug('Partida auto-guardada actualizada', { sessionId, dbId: savedId });
        else logger.info('Partida auto-guardada por primera vez', { sessionId, dbId: savedId });
    }
    return result;
}

module.exports = { persistOnce };
