/**
 * @fileoverview Main submit-answer orchestration.
 * @module application/commands/submit-answer/executeSubmitAnswer
 *
 * Preserves legacy behavior while delegating each responsibility to focused modules.
 */

const { validateSubmitAnswerPayload } = require('./validatePayload');
const {
    resolveGameContext,
    buildQuestionContext,
    validateAnswerByType,
    applyTimerStateToLateWindow
} = require('./questionContext');
const { runEarlyChecks } = require('./earlyChecks');
const { submitWordCloudAnswer } = require('./wordCloudSubmit');
const { handleAutoRevealAfterAnswer } = require('./autoReveal');
const {
    buildValidationFailure,
    validatePlayerIdentity,
    buildAnswerValidationFailure,
    runAnswerPipeline,
    buildSuccessResponse
} = require('./submitAnswerFlow');
const { createQuestionView, checkQuestionGate } = require('./questionGate');
const { acknowledgeCountedRetry } = require('./decisionVote');

async function respondAndAutoReveal({ flowResult, game, isStale, nickname, sPin, io, players, clearGameTimer }) {
    const successResponse = buildSuccessResponse({
        answerResult: flowResult.answerResult,
        scoreContext: flowResult.scoreContext,
        game,
        nickname,
        modeResult: flowResult.modeResult
    });
    // La partida ya cambió de pregunta: no hay nada que revelar con esta respuesta
    if (isStale()) return successResponse;

    const revealResult = await handleAutoRevealAfterAnswer({
        sPin,
        game,
        io,
        players,
        clearGameTimer,
        isTeamMode: flowResult.isTeamMode,
        modeResult: flowResult.modeResult,
        atomicProgress: flowResult.atomicProgress,
        lockMissResponse: successResponse
    });

    return revealResult.shouldReturn ? revealResult.result : successResponse;
}

/** true si el cliente indica una pregunta (o, en Trivial, una ronda) distinta de la que está en curso. */
function targetsOtherQuestion(payload, game) {
    const otherRound =
        Boolean(game.isTrivial) &&
        payload.questionEpoch !== undefined &&
        payload.questionEpoch !== game.trivialQuestionEpoch;
    return otherRound || (payload.questionIndex !== undefined && payload.questionIndex !== game.currentIndex);
}

/**
 * Respuesta que puntúa: comprobaciones previas, puerta de la pregunta, puntuación y auto-reveal.
 * @param {Object} ctx - Contexto de la respuesta ya validada (game es la vista de la pregunta)
 * @returns {Promise<Object>} Resultado del comando
 */
async function submitScoredAnswer(ctx) {
    const { game, flags, sPin, isStale, nickname, io, players, clearGameTimer } = ctx;

    const earlyResult = await runEarlyChecks({ ...ctx, currentQuestion: flags.currentQuestion });
    if (earlyResult.shouldStop) {
        return earlyResult.result;
    }

    const rejection = await checkQuestionGate({ game, isStale, sPin, flags });
    // Un voto de un juego con decisiones que Redis ya contó (con la pregunta abierta) cuenta en la decisión:
    // si la pregunta cierra o avanza justo después, el jugador lo ve aceptado, sin guardar nada más
    if (rejection && earlyResult.isDecisionVoteCounted) return { success: true, late: true };
    if (rejection) return rejection;

    // Se guarda del jugador el voto que contó en Redis (un reintento o un envío a la vez puede traer otro)
    const pipelineCtx = earlyResult.countedSelection
        ? { ...ctx, payload: { ...ctx.payload, ...earlyResult.countedSelection } }
        : ctx;
    const flowResult = await runAnswerPipeline(pipelineCtx);

    return respondAndAutoReveal({
        flowResult,
        game: ctx.liveGame,
        isStale,
        nickname,
        sPin,
        io,
        players,
        clearGameTimer
    });
}

/**
 * Nube de palabras: varias palabras por jugador, así que no pasa por "ya respondió", cerrojo
 * ni puntuación. El resto de tipos puntúa.
 * @param {Object} ctx - Contexto de la respuesta ya validada
 * @returns {Promise<Object>} Resultado del comando
 */
async function submitByType(ctx) {
    const { payload, game, isStale, socket, nickname, sPin, flags, io, clearGameTimer } = ctx;
    if (flags.questionType !== 'word_cloud') return submitScoredAnswer(ctx);

    const closed = await checkQuestionGate({ game, isStale, sPin, flags });
    if (closed) return closed;
    return submitWordCloudAnswer({ payload, game, socket, nickname, sPin, flags, io, clearGameTimer });
}

/**
 * Execute the full submit-answer command flow.
 *
 * @param {Object} payload - Command payload.
 * @param {Object} dependencies - Runtime dependencies.
 * @returns {Promise<Object>} Command result.
 */
async function executeSubmitAnswer(payload, dependencies) {
    const validation = validateSubmitAnswerPayload(payload);
    if (!validation.valid) {
        return buildValidationFailure(validation);
    }

    const { activeGames, players, teamConfigs, io, syncBus, clearGameTimer, ackManager, presenterNotification } =
        dependencies;
    const { playerId, socket } = payload;
    const claimedNickname = payload.nickname;
    const { roomId, sPin, game: liveGame } = resolveGameContext(payload, activeGames);
    if (!liveGame) return { success: false, reason: 'game-not-found' };

    // Security hardening: authoritative identity comes from playerId/server state,
    // not from nickname sent by client payload.
    const identity = validatePlayerIdentity({ players, playerId, claimedNickname, socket, sPin });
    if (!identity.valid) {
        return { success: false, reason: identity.reason };
    }

    const { player, nickname } = identity;

    const acknowledgeRetry = (rejection) =>
        acknowledgeCountedRetry({ liveGame, payload, sPin, nickname, rejection });
    if (targetsOtherQuestion(payload, liveGame)) {
        return acknowledgeRetry({ success: false, reason: 'stale-question' });
    }
    const { view: game, isStale, loadPause } = createQuestionView(liveGame);
    await loadPause(sPin);

    const flags = await applyTimerStateToLateWindow(buildQuestionContext(game), sPin);
    const answerValidation = validateAnswerByType({ payload, question: flags.currentQuestion, flags });
    if (!answerValidation.valid) {
        return acknowledgeRetry(buildAnswerValidationFailure(answerValidation, sPin, game));
    }

    return submitByType({
        payload,
        game,
        liveGame,
        isStale,
        teamConfigs,
        io,
        ackManager,
        presenterNotification,
        syncBus,
        roomId,
        sPin,
        player,
        playerId,
        socket,
        nickname,
        flags,
        players,
        clearGameTimer
    });
}

module.exports = {
    executeSubmitAnswer,
    validateSubmitAnswerPayload
};
