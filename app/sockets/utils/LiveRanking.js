'use strict';

const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');
const { roundScore } = require('../../domain/services/ScoringService');

function attachTeams(players, teams) {
    players.delete('HOST');
    if (teams?.isTeamMode) {
        for (const team of teams.teams || []) {
            for (const nickname of team.players || []) {
                if (players.has(nickname)) players.get(nickname).team = team.name;
            }
        }
    }
}

async function liveRanking(roomId, local) {
    const { activeGames, teamConfigs } = require('../../state/globalState');
    const game = activeGames?.get(roomId);
    const teams = teamConfigs?.get(roomId);
    const timestamp = Date.now();
    const rows = Array.isArray(local) ? local : Object.entries(local || {}).map(([nickname, score]) => ({ nickname, score }));
    const players = new Map(rows.map(player => [player.nickname, { ...player }]));
    for (const nickname of game?.players || []) {
        if (!players.has(nickname)) players.set(nickname, { nickname, score: game.scores?.[nickname] || 0 });
    }
    try {
        const redis = await getRedisClient();
        const scores = await redis.hGetAll(`game:scores:${roomId}`);
        for (const [nickname, value] of Object.entries(scores || {})) {
            if (Number.isFinite(Number(value))) {
                players.set(nickname, { ...players.get(nickname), nickname, score: Number(value) });
            }
        }
    } catch (error) {
        logger.warn('Using local ranking after Redis failure', { roomId, error: error.message });
    }
    attachTeams(players, teams);
    const ranking = Array.from(players.values()).sort((a, b) => b.score - a.score);
    ranking.forEach((player, index) => {
        player.score = roundScore(player.score || 0);
        if ('position' in player) player.position = index + 1;
    });
    return { ranking, timestamp };
}

module.exports = { liveRanking };
