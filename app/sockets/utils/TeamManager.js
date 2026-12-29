/**
 * @fileoverview Gestión de lógica de equipos (modo ciego)
 */

const { calculateTeamScore } = require('../../services/game.logic');
const { teamScoreParams, competingScoreInputs } = require('../../domain/services/TeamScoreParams');
const runtimeConfig = require('../../config/runtime-config');
const { resolveTeamRevealCorrectness, resolveTeamRevealCorrectAnswer } = require('./NumericTeamRevealHelper');
const { hasAnsweredCurrentRound, claimTeamReveal } = require('./TeamRevealHelper');
const { isSurveyType } = require('../../domain/services/SurveyMultipleAnswerService');
const { getRedisClient } = require('../../config/redis');
const logger = require('../../config/logger');
const { playerResultDetails } = require('../../domain/services/PlayerResultDetails');

async function refreshStreakInfosFromRedis(game, sPin) {
    // Cargar streakinfos desde Redis para garantizar datos frescos en modo multi-worker.
    // En team mode, diferentes equipos pueden completar en diferentes workers, por lo que
    // la información de racha en memoria puede estar desactualizada.
    try {
        const redis = await getRedisClient();
        const streakInfoKey = game?.isTrivial ? `trivial:streakinfos:${sPin}` : `game:streakinfos:${sPin}`;
        const redisInfos = await redis.hGetAll(streakInfoKey);
        if (redisInfos && Object.keys(redisInfos).length > 0) {
            if (!game.playerStreakInfos) game.playerStreakInfos = {};
            for (const [nick, jsonStr] of Object.entries(redisInfos)) {
                try {
                    game.playerStreakInfos[nick] = JSON.parse(jsonStr);
                } catch (parseError) {
                    logger.debug('revealToUnrevealedTeams: racha malformada en Redis, se descarta', {
                        roomId: sPin,
                        nick,
                        error: parseError.message
                    });
                }
            }
        }
    } catch (err) {
        logger.warn('revealToUnrevealedTeams: could not load streakinfos from Redis', {
            roomId: sPin,
            error: err.message
        });
    }
}

/**
 * Revelar resultados a equipos que no han sido revelados (timeout)
 */
async function revealToUnrevealedTeams(game, teamConfig, currentQuestion, io, sPin) {
    const teamsRevealed =
        game.teamRevealed && game.teamRevealed[game.currentIndex] ? game.teamRevealed[game.currentIndex] : [];

    logger.debug(`Timer expirado en modo equipos. Equipos ya revelados: ${teamsRevealed.join(', ')}`);

    await refreshStreakInfosFromRedis(game, sPin);

    const playersRoom = `${sPin}:players`;
    const allSockets = await io.in(playersRoom).fetchSockets();

    for (const team of teamConfig.teams) {
        // El registro local no ve los equipos revelados en otros workers: se reclama en Redis
        if (await claimTeamReveal(game, sPin, team.name)) {
            logger.debug(`Revelando resultados al equipo ${team.name} por timeout`);

            for (const playerNick of team.players) {
                const playerSocket = allSockets.find(s => s.data?.nickname === playerNick);
                if (!playerSocket || !hasAnsweredCurrentRound(playerSocket, game)) {
                    continue;
                }

                const playerPayload = buildPlayerResultPayload({
                    currentQuestion,
                    playerAnswer: playerSocket.data.answers?.[game.currentIndex],
                    scores: game.scores,
                    game,
                    playerNick,
                    teamName: team.name
                });

                io.to(playerSocket.id).emit('answer-result', playerPayload);
            }
        }
    }
}

function resolveAnswerContext(currentQuestion, playerAnswer) {
    const isOrderQuestion = currentQuestion.question_type === 'order';
    const isSurveyQuestion = isSurveyType(currentQuestion.question_type);
    const isMultipleChoiceQuestion = currentQuestion.question_type === 'multiple_choice';
    const correctOption = isOrderQuestion ? null : currentQuestion.options.find(opt => opt.isCorrect);
    const playerOption =
        isOrderQuestion || isMultipleChoiceQuestion ? null : currentQuestion.options[playerAnswer?.index];

    return {
        isOrderQuestion,
        isSurveyQuestion,
        isMultipleChoiceQuestion,
        correctOption,
        playerOption
    };
}

function resolvePlayerJustification(ctx) {
    const { getJustification } = require('../../domain/services/ScoringService');
    if (ctx.isOrderQuestion) {
        return null;
    }

    if (ctx.isMultipleChoiceQuestion) {
        return getJustification(null, ctx.correctOption);
    }

    return ctx.playerOption?.justification || ctx.correctOption?.justification;
}

function buildNoAnswerPayload({ currentQuestion, scores, game, playerNick }) {
    const ctx = resolveAnswerContext(currentQuestion, null);
    return {
        correct: null,
        points: 0,
        correctAnswer: resolveTeamRevealCorrectAnswer(
            currentQuestion,
            ctx.correctOption,
            ctx.isOrderQuestion,
            ctx.isSurveyQuestion
        ),
        ranking: buildRanking(scores),
        streak: game && playerNick ? game.playerStreakInfos?.[playerNick] || null : null
    };
}

function appendOptionalPayloadFields(payload, context) {
    const { teamName, playerJustification } = context;
    if (teamName) {
        payload.teamName = teamName;
    }

    if (playerJustification) {
        payload.justification = playerJustification;
    }

    return payload;
}

function normalizePlayerPayloadInput(input, legacyArgs) {
    if (input && typeof input === 'object' && Object.prototype.hasOwnProperty.call(input, 'currentQuestion')) {
        return input;
    }

    return {
        currentQuestion: input,
        playerAnswer: legacyArgs[0],
        scores: legacyArgs[1],
        game: legacyArgs[2],
        playerNick: legacyArgs[3],
        teamName: legacyArgs[4] || null
    };
}

function buildAnsweredPayload({ currentQuestion, playerAnswer, scores, game, playerNick, teamName }) {
    const ctx = resolveAnswerContext(currentQuestion, playerAnswer);
    const isCorrect = resolveTeamRevealCorrectness(currentQuestion, playerAnswer);
    const playerPoints = playerAnswer.pointsEarned || 0;
    const playerJustification = resolvePlayerJustification(ctx);

    const payload = {
        correct: ctx.isSurveyQuestion ? null : isCorrect,
        points: ctx.isSurveyQuestion ? 0 : playerPoints,
        correctAnswer: resolveTeamRevealCorrectAnswer(
            currentQuestion,
            ctx.correctOption,
            ctx.isOrderQuestion,
            ctx.isSurveyQuestion
        ),
        ranking: buildRanking(scores),
        ...playerResultDetails(currentQuestion, playerAnswer),
        streak: game && playerNick ? game.playerStreakInfos?.[playerNick] || null : null
    };

    return appendOptionalPayloadFields(payload, { teamName, playerJustification });
}

/**
 * Construir payload de resultado para jugador
 */
function buildPlayerResultPayload(input, ...legacyArgs) {
    const normalizedInput = normalizePlayerPayloadInput(input, legacyArgs);

    const { currentQuestion, playerAnswer, scores, game, playerNick, teamName = null } = normalizedInput;

    if (!playerAnswer) {
        return appendOptionalPayloadFields(buildNoAnswerPayload({ currentQuestion, scores, game, playerNick }), {
            teamName,
            playerJustification: null
        });
    }

    return buildAnsweredPayload({
        currentQuestion,
        playerAnswer,
        scores,
        game,
        playerNick,
        teamName
    });
}

/**
 * Construir ranking formateado para answer-result
 * Consolida lógica duplicada en TeamRevealService y TeamManager
 */
function buildFormattedRanking(scores) {
    const { roundScore } = require('../../services/game.logic');

    return Object.entries(scores)
        .sort((a, b) => b[1] - a[1])
        .map(([nick, score], index) => ({
            position: index + 1,
            nickname: nick,
            score: roundScore(score),
            isTeam: false
        }));
}

/**
 * Construir ranking de jugadores a partir de las puntuaciones
 * @param {Object} scores - Objeto con scores {nickname: puntos}
 * @returns {Array} Ranking ordenado
 */
function buildRanking(scores) {
    return buildFormattedRanking(scores);
}

/**
 * Miembro del equipo que debe responder: conectado según la copia local o, si este worker no lo conoce (por ejemplo
 * tras reiniciarse), esperado según Redis.
 * @param {Object} options
 * @param {string} options.nickname - Apodo
 * @param {string} options.sPin - ID de sesión
 * @param {Map} options.players - Jugadores de este worker
 * @param {Set<string>} options.expectedSet - Esperados en Redis para la pregunta
 * @returns {boolean}
 */
function mustAnswerForTeam({ nickname, sPin, players, expectedSet }) {
    for (const player of players.values()) {
        if (player.nickname === nickname && player.roomId === sPin) {
            return player.status !== 'disconnected' && player.status !== 'presenter_disconnected';
        }
    }
    return expectedSet.has(nickname);
}

/**
 * Verificar si todos los equipos han completado sus respuestas
 */
async function checkAllTeamsCompleted(teamConfig, game, io, sPin, players = null) {
    if (players && typeof players.values === 'function') {
        let answeredNicknames = [];
        let expectedNicknames = [];
        try {
            const redis = await getRedisClient();
            const answeredKey =
                game?.isTrivial && game.trivialQuestionEpoch !== undefined
                    ? `game:answered:${sPin}:${game.trivialQuestionEpoch}`
                    : `game:answered:${sPin}`;
            const [answered, expected] = await Promise.all([
                redis.sMembers(answeredKey),
                redis.sMembers(`game:expected:${sPin}`)
            ]);
            answeredNicknames = answered || [];
            expectedNicknames = expected || [];
        } catch (err) {
            logger.warn('checkAllTeamsCompleted: failed to fetch from Redis, using game.answeredCurrent', {
                roomId: sPin,
                error: err.message
            });
            answeredNicknames = game.answeredCurrent ? Array.from(game.answeredCurrent) : [];
            expectedNicknames = [];
        }

        const answeredSet = new Set(answeredNicknames);
        const expectedSet = new Set(expectedNicknames);

        return teamConfig.teams.every(team => {
            const connectedTeamPlayers = team.players.filter(nickname =>
                mustAnswerForTeam({ nickname, sPin, players, expectedSet })
            );

            const teamAnswersCount = connectedTeamPlayers.filter(nickname => answeredSet.has(nickname)).length;
            return connectedTeamPlayers.length > 0 ? teamAnswersCount >= connectedTeamPlayers.length : true;
        });
    } else {
        const playersRoom = `${sPin}:players`;
        const allSockets = await io.in(playersRoom).fetchSockets();

        return teamConfig.teams.every(team => {
            const teamAnswersCount = team.players.filter(playerNick => {
                const playerSocket = allSockets.find(s => s.data?.nickname === playerNick);
                return hasAnsweredCurrentRound(playerSocket, game);
            }).length;
            return teamAnswersCount === team.players.length;
        });
    }
}

/**
 * Enviar estado de espera a miembros del equipo
 */
function notifyTeamWaiting(team, game, io, sPin, players = null) {
    if (players && typeof players.values === 'function') {
        return notifyTeamWaitingFastPath(team, game, io, sPin, players);
    }
    return notifyTeamWaitingFallback(team, game, io, sPin);
}

/**
 * Ruta rápida: usa el set de respondidos de Redis y el Map de players en proceso.
 * @private
 */
async function notifyTeamWaitingFastPath(team, game, io, sPin, players) {
    let answeredNicknames = [];
    try {
        const redis = await getRedisClient();
        const answeredKey =
            game?.isTrivial && game.trivialQuestionEpoch !== undefined
                ? `game:answered:${sPin}:${game.trivialQuestionEpoch}`
                : `game:answered:${sPin}`;
        answeredNicknames = (await redis.sMembers(answeredKey)) || [];
    } catch (err) {
        logger.warn('notifyTeamWaiting: failed to fetch from Redis, using game.answeredCurrent', {
            roomId: sPin,
            error: err.message
        });
        answeredNicknames = game.answeredCurrent ? Array.from(game.answeredCurrent) : [];
    }

    const answeredSet = new Set(answeredNicknames);

    const connectedTeamPlayers = [];
    const playerObjectsByNick = new Map();

    for (const player of players.values()) {
        if (player.roomId === sPin && team.players.includes(player.nickname)) {
            if (player.status !== 'disconnected' && player.status !== 'presenter_disconnected') {
                connectedTeamPlayers.push(player.nickname);
                playerObjectsByNick.set(player.nickname, player);
            }
        }
    }

    const teamAnswers = connectedTeamPlayers.filter(nickname => answeredSet.has(nickname));
    const connectedTeamLength = connectedTeamPlayers.length;

    logger.debug(`Equipo ${team.name} esperando (fast path): ${teamAnswers.length}/${connectedTeamLength}`);

    for (const teamMemberNick of team.players) {
        if (answeredSet.has(teamMemberNick)) {
            const playerObj = playerObjectsByNick.get(teamMemberNick);
            if (playerObj && playerObj.socketId) {
                io.to(playerObj.socketId).emit('answer-pending', {
                    answered: teamAnswers.length,
                    total: connectedTeamLength,
                    teamName: team.name
                });
                logger.debug(
                    `Actualizado contador de ${team.name} (fast path): ${teamAnswers.length}/${connectedTeamLength}`
                );
            }
        }
    }
}

/**
 * Ruta de respaldo: usa fetchSockets() cuando no hay Map de players disponible.
 * @private
 */
async function notifyTeamWaitingFallback(team, game, io, sPin) {
    const playersRoom = `${sPin}:players`;
    const allSockets = await io.in(playersRoom).fetchSockets();

    const socketByNickname = new Map();
    for (const s of allSockets) {
        if (s.data?.nickname) {
            socketByNickname.set(s.data.nickname, s);
        }
    }

    const teamAnswers = team.players.filter(playerNick => {
        const playerSocket = socketByNickname.get(playerNick);
        return playerSocket && hasAnsweredCurrentRound(playerSocket, game);
    });

    const connectedTeamLength = team.players.filter(playerNick => socketByNickname.has(playerNick)).length;

    logger.debug(`Equipo ${team.name} esperando (fallback): ${teamAnswers.length}/${connectedTeamLength}`);

    for (const teamMemberNick of team.players) {
        const memberSocket = socketByNickname.get(teamMemberNick);
        if (memberSocket && hasAnsweredCurrentRound(memberSocket, game)) {
            io.to(memberSocket.id).emit('answer-pending', {
                answered: teamAnswers.length,
                total: connectedTeamLength,
                teamName: team.name
            });
            logger.debug(
                `Actualizado contador de ${team.name} (fallback): ${teamAnswers.length}/${connectedTeamLength}`
            );
        }
    }
}

/**
 * Agregar puntajes de equipo al payload del presentador
 */
function addTeamScoresToPayload(payload, teamConfig, scores = {}) {
    if (!teamConfig) return;

    // Los equipos «Oyente» no compiten: fuera del marcador y de la media global
    const { teams, scores: competingScores } = competingScoreInputs(teamConfig.teams || [], scores);
    // Misma λ (la configurable del admin) que el podio final, para que el marcador
    // en vivo y el ranking final coincidan
    const { globalMean, lambda: effectiveLambda } = teamScoreParams(
        teams,
        competingScores,
        runtimeConfig.get('TEAM_SCORE_LAMBDA')
    );

    payload.teamScores = teams.map(team => ({
        name: team.name,
        score: calculateTeamScore(team, competingScores, globalMean, effectiveLambda),
        color: team.color
    }));
    logger.debug('Enviando puntajes de equipos al presentador:', payload.teamScores);
}

module.exports = {
    revealToUnrevealedTeams,
    buildPlayerResultPayload,
    buildRanking,
    buildFormattedRanking,
    checkAllTeamsCompleted,
    notifyTeamWaiting,
    addTeamScoresToPayload
};
