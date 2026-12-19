const { roundScore } = require('../../domain/services/ScoringService');
const { sanitizeQuestionForPlayers } = require('../../services/payload.sanitizer');
const runtimeConfig = require('../../config/runtime-config');
const logger = require('../../config/logger');
const { buildReconnectRandomPointsState } = require('../utils/RandomPointsRevealManager');
const { buildReconnectIntroState } = require('../utils/GameIntroManager');
const { answerAvailability } = require('../../domain/services/AnswerAvailabilityPolicy');
const { canReact } = require('../../domain/services/ReactionPolicy');
const { resolveTeamDone } = require('../utils/ReactionTeamGate');
const { decisionStepState } = require('../utils/DecisionStepInfo');
const { getAdapterLazy } = require('./ReconnectPresenterSnapshot');
const { loadPlayerStreakInfo } = require('./ReconnectStreaks');
const { buildPlayerReviewState, loadPlayerReviewResult } = require('../utils/ReviewPlayerState');

function hasPlayerAnsweredCurrentQuestion(player, currentQuestionIndex) {
    const indexAsNumber = Number(currentQuestionIndex);
    const indexAsString = String(currentQuestionIndex);

    if (player.answers) {
        if (player.answers[currentQuestionIndex] !== undefined) {
            return true;
        }
        if (player.answers[indexAsString] !== undefined) {
            return true;
        }
    }

    const isTeamPlayer = (player.teamIndex !== undefined && player.teamIndex !== null) || !!player.teamName;
    if (isTeamPlayer) {
        return false;
    }

    if (player.answeredQuestions instanceof Set) {
        if (player.answeredQuestions.has(indexAsNumber) || player.answeredQuestions.has(indexAsString)) {
            return true;
        }
    }

    if (Array.isArray(player.answeredQuestions)) {
        if (player.answeredQuestions.includes(indexAsNumber) || player.answeredQuestions.includes(indexAsString)) {
            return true;
        }
    }

    return false;
}

// In Trivial every round reuses currentIndex=0. Use the epoch-based check to
// avoid a false positive where player.answers[0] from a previous round makes
// the system think the player already answered the current round's question.
function hasAnsweredCurrentRound(game, player, currentQuestionIndex) {
    if (game.isTrivial && game.trivialQuestionEpoch !== undefined) {
        return player.trivialAnswerEpoch === game.trivialQuestionEpoch;
    }
    return hasPlayerAnsweredCurrentQuestion(player, currentQuestionIndex);
}

/**
 * Construye snapshot de gameState para reconexión de jugador
 */
function buildGameStateSnapshot(game, player, roomId) {
    const adapter = getAdapterLazy(roomId);
    let currentQuestionIndex = game.currentIndex;

    if (adapter && typeof adapter.syncWithLegacy === 'function') {
        adapter.syncWithLegacy(game);
        const adapterIndex = adapter.getCurrentQuestionIndex();
        if (adapterIndex === game.currentIndex) {
            currentQuestionIndex = adapterIndex;
        }
    }
    const currentQuestion = game.questions[currentQuestionIndex];

    const hasAnswered = hasAnsweredCurrentRound(game, player, currentQuestionIndex);
    // La misma regla que el presentador y el mando: revelada, cerrada, en revisión o terminando, nadie responde
    const { canAcceptAnswers, canAnswer } = answerAvailability(game, { hasAnswered });

    logger.debug('[RECONNECT DEBUG BACKEND] buildGameStateSnapshot:', {
        roomId,
        nickname: player.nickname,
        currentIndex: currentQuestionIndex,
        hasAdapter: !!adapter,
        canAcceptAnswers: canAcceptAnswers,
        hasAnswered: hasAnswered,
        answeredQuestions:
            player.answeredQuestions instanceof Set ? Array.from(player.answeredQuestions) : player.answeredQuestions,
        canAnswer: canAnswer,
        gameCanAnswer: game.canAnswer,
        reasoning: hasAnswered ? 'player already answered' : 'player can answer (not answered yet)'
    });

    return {
        currentQuestionIndex: currentQuestionIndex,
        currentQuestion: sanitizeQuestionForPlayers(currentQuestion),
        totalQuestions: game.questions.length,
        canAnswer: canAnswer,
        reviewMode: Boolean(game.reviewMode),
        timeRemaining:
            // Pista del temporizador: solo con la cuenta atrás en marcha en este worker
            adapter?.canAcceptAnswers() && canAcceptAnswers
                ? Math.max(0, runtimeConfig.get('QUESTION_TIME_LIMIT') - (Date.now() - game.questionStartTime) / 1000)
                : null,
        ...buildReconnectIntroState(game),
        ...buildReconnectRandomPointsState(game),
        // Para recolocar la cuenta atrás y la música del presentador al reconectar
        questionStartedAt: game.questionStartTime || null,
        serverNow: Date.now(),
        // Juegos con decisiones: «Paso N» y el aviso de la decisión pendiente
        ...decisionStepState(game, currentQuestionIndex)
    };
}

/**
 * Construye ranking para snapshot
 */
function buildRankingSnapshot(game) {
    return Object.entries(game.scores || {})
        .map(([name, score]) => ({ nickname: name, score: roundScore(score) }))
        .sort((a, b) => b.score - a.score)
        .map((p, idx) => ({ position: idx + 1, ...p }));
}

// En modo equipos, enviar configuración
function appendTeamInfo(snapshot, player, teamConfig) {
    if (!teamConfig || !teamConfig.isTeamMode) return;

    snapshot.teamMode = teamConfig;
    if (player.teamIndex !== undefined && player.teamIndex !== null) {
        snapshot.playerTeam = {
            teamIndex: player.teamIndex,
            teamName: player.teamName
        };
    }
}


async function restoreTeamAnswer({ snapshot, game, roomId, teamDone }) {
    const { gameState, teamMode: teamConfig, nickname } = snapshot;
    if (!teamConfig || gameState.reviewMode || gameState.currentQuestion?.question_type !== 'fill_blanks') return;
    const index = gameState.currentQuestionIndex;
    if (game.revealedQuestions?.[index]) {
        const { result, reveal } = await buildPlayerReviewState({ roomId, game, nickname, teamConfig });
        gameState.teamResult = { result, reveal };
    } else if (teamDone && !gameState.canAnswer) {
        const result = await loadPlayerReviewResult({ roomId, index, nickname, teamConfig });
        gameState.teamResult = { result };
    }
}

/**
 * Construye snapshot completo para reconexión de jugador
 */
async function buildPlayerSnapshot(player, roomId, game, teamConfigs, trivialBoardInfo = null) {
    const snapshot = {
        playerId: player.id,
        nickname: player.nickname,
        roomId: roomId,
        score: roundScore(player.score)
    };

    // Trivial board phase (dice / cell / category): skip normal snapshot so the
    // "ya has contestado" path is never triggered. The UseCase re-emits the exact
    // board event immediately after reconnected-success.
    if (trivialBoardInfo?.isBoardPhase) {
        snapshot.gameState = { isTrivial: true, isTrivialBoardPhase: true };
        return snapshot;
    }

    appendTeamInfo(snapshot, player, teamConfigs?.get(roomId));
    const gameHasStarted = game?.questions?.length && game.questionStartTime;
    snapshot.gameState = null;
    if (!gameHasStarted) return snapshot;

    snapshot.gameState = buildGameStateSnapshot(game, player, roomId);
    const teamDone = await resolveTeamDone({ game, player, roomId });
    snapshot.gameState.reactionsOpen = canReact({ game, player, teamDone });
    snapshot.ranking = buildRankingSnapshot(game);
    await restoreTeamAnswer({ snapshot, game, roomId, teamDone });
    const streakInfo = await loadPlayerStreakInfo(game, player, roomId);
    if (streakInfo) snapshot.streakInfo = streakInfo;
    return snapshot;
}

module.exports = { buildPlayerSnapshot };
