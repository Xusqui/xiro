/**
 * @fileoverview Post-game answer snapshot persistence.
 * @module application/commands/submit-answer/playerAnswerArchive
 *
 * Purpose:
 * - Build a human-readable answer record per player/question.
 * - Keep records in memory and in Redis for cross-worker reads.
 * - Preserve the existing export payload shape.
 */

const { computeEffectiveElapsedMs } = require('../../../domain/services/EffectiveTime');
const { getRedisClient } = require('../../../config/redis');
const OrderAnswerService = require('../../../domain/services/OrderAnswerService');
const FB = require('../../../public/js/core/fill-blanks-text.js');

function runWithRedisClient(action) {
    Promise.resolve()
        .then(() => getRedisClient())
        .then(action)
        .catch(() => {});
}

function ensurePlayerAnswerSlot(game) {
    const slot = game.isTrivial ? game.trivialQuestionEpoch || 0 : game.currentIndex;

    if (!game.playerAnswers) game.playerAnswers = {};
    if (!game.playerAnswers[slot]) game.playerAnswers[slot] = {};

    return slot;
}

function optionText(option, fallbackValue) {
    return option?.option_text || option?.optionText || option?.text || String(fallbackValue);
}

function buildOrderAnswer({ payload, options }) {
    if (!Array.isArray(payload.order)) {
        return { answerGiven: String(payload.order) };
    }

    const correctOrder = OrderAnswerService.buildCorrectOrderIndices(options);
    const orderItems = payload.order.map((optIdx, pos) => ({
        text: optionText(options[optIdx], optIdx),
        correct: optIdx === correctOrder[pos]
    }));

    return {
        answerGiven: orderItems.map(item => item.text).join(' → '),
        orderItems
    };
}

function buildMatchingAnswer({ payload, options }) {
    if (!Array.isArray(payload.matches)) {
        return { answerGiven: String(payload.matches) };
    }

    const matchingPairs = payload.matches.map((matchIdx, idx) => ({
        left: optionText(options[idx], idx),
        right: options[matchIdx]?.match_value || String(matchIdx),
        correct: matchIdx === idx
    }));

    return {
        answerGiven: matchingPairs.map(pair => `${pair.left} → ${pair.right}`).join(' | '),
        matchingPairs
    };
}

function buildMultipleChoiceAnswer({ payload, options }) {
    if (!Array.isArray(payload.selectedIndices)) {
        return { answerGiven: String(payload.selectedIndices) };
    }

    const correctSet = new Set(
        options.map((opt, idx) => (opt.is_correct || opt.isCorrect ? idx : null)).filter(idx => idx !== null)
    );

    const multipleChoiceItems = payload.selectedIndices.map(idx => ({
        text: optionText(options[idx], idx),
        correct: correctSet.has(idx)
    }));

    return {
        answerGiven: multipleChoiceItems.map(item => item.text).join(', '),
        multipleChoiceItems
    };
}

/** Encuesta de selección múltiple: las opciones marcadas, o «—» si envió sin marcar ninguna */
function buildSurveyMultipleAnswer(answerResult, options) {
    const selected = answerResult?.selectedIndices || [];
    const texts = selected.map(idx => optionText(options[idx], idx));
    return { answerGiven: texts.length > 0 ? texts.join(', ') : '—' };
}

function buildSingleIndexAnswer({ payload, options }) {
    const option = options[payload.index];
    return { answerGiven: optionText(option, payload.index) };
}

const buildTypedAnswer = ({ payload }) => ({ answerGiven: String(payload.playerAnswer) });

// Cómo se describe la respuesta en el informe. Quiz y encuesta (sin entrada): la opción elegida
const ANSWER_FORMATTERS = Object.freeze({
    order: buildOrderAnswer,
    matching: buildMatchingAnswer,
    numeric_approximation: buildTypedAnswer,
    word_scramble: buildTypedAnswer,
    multiple_choice: buildMultipleChoiceAnswer,
    survey_multiple: ({ answerResult, options }) => buildSurveyMultipleAnswer(answerResult, options),
    word_search: ({ answerResult }) => buildWordSearchAnswer(answerResult),
    fill_blanks: ({ answerResult }) => buildFillBlanksAnswer(answerResult),
    hotspot: ({ answerResult }) => buildHotspotAnswer(answerResult),
    triangle: ({ answerResult }) => buildTriangleAnswer(answerResult)
});

function buildAnswerDetails({ flags, payload, options, answerResult }) {
    const format = Object.prototype.hasOwnProperty.call(ANSWER_FORMATTERS, flags.questionType)
        ? ANSWER_FORMATTERS[flags.questionType]
        : buildSingleIndexAnswer;
    return format({ payload, options, answerResult });
}

/** Completa la frase: lo escrito en cada hueco con ✓/✗ y el recuento ("PYLORI ✓ | — ✗ (1/2)") */
function buildFillBlanksAnswer(answerResult) {
    const { given = [], blanksCorrect = [], correctCount = 0, totalBlanks = 0 } = answerResult?.details || {};
    const parts = given.map((word, i) => `${word || '—'} ${blanksCorrect[i] ? '✓' : '✗'}`);
    return { answerGiven: `${parts.join(' | ')} (${correctCount}/${totalBlanks})` };
}

/** Enunciado legible para el informe: en Completa la frase, con las palabras entre corchetes */
function snapshotQuestionText(question) {
    const text = question?.question_text || question?.text || null;
    if (question?.question_type !== 'fill_blanks' || !text) return text;
    return FB.toEditorText(text, question.fb_words || FB.wordsFromOptions(question.options));
}

/** Toca la imagen: ✓ dentro o ✗ y la distancia en % del ancho; el toque, para dibujarlo en informes */
function buildHotspotAnswer(answerResult) {
    const { tap, inside = false, distancePercent = null } = answerResult?.details || {};
    if (!tap) return { answerGiven: '—' };
    return {
        answerGiven: `${inside ? '✓' : '✗'} ${distancePercent} %`,
        hotspotTap: { x: tap.x, y: tap.y, inside, distancePercent }
    };
}

/** Triángulo: ✓ clavada o ✗, el reparto en el orden de la receta y su desviación */
function buildTriangleAnswer(answerResult) {
    const { mix, exact = false, deviation } = answerResult?.details || {};
    if (!mix) return { answerGiven: '—' };
    return { answerGiven: `${exact ? '✓' : '✗'} ${mix.join('/')} (${deviation})` };
}

function buildWordSearchAnswer(answerResult) {
    const { foundWords = [], totalWords = 0 } = answerResult?.details || {};
    return { answerGiven: `${foundWords.join(', ')} (${foundWords.length}/${totalWords})` };
}

function persistSnapshotToRedis({ sPin, slot, nickname, snapshot }) {
    const key = `game:playeranswers:${sPin}`;
    const field = `${slot}:${nickname}`;

    runWithRedisClient(redisClient =>
        Promise.all([redisClient.hSet(key, field, JSON.stringify(snapshot)), redisClient.expire(key, 7200)])
    );
}

function persistRawSocketAnswer({ sPin, slot, nickname, socketAnswer }) {
    const key = `game:rawsocketanswers:${sPin}:${slot}`;
    const field = nickname;

    runWithRedisClient(redisClient =>
        Promise.all([redisClient.hSet(key, field, JSON.stringify(socketAnswer)), redisClient.expire(key, 7200)])
    );
}

/**
 * Construye el registro que se guarda por jugador y pregunta.
 *
 * @param {Object} ctx
 * @returns {Object}
 */
function buildSnapshot(ctx) {
    const { game, currentQuestion, answerDetails, answerResult, finalPointsEarned, isCorrect, randomPoints } = ctx;

    return {
        answer: answerDetails.answerGiven,
        isCorrect: answerResult.isSurvey ? null : isCorrect,
        pointsEarned: answerResult.isSurvey ? 0 : finalPointsEarned,
        responseTimeMs: computeEffectiveElapsedMs(game),
        questionText: snapshotQuestionText(currentQuestion),
        categoryName: game.isTrivial ? game.trivialCategoryName || null : null,
        matchingPairs: answerDetails.matchingPairs || undefined,
        orderItems: answerDetails.orderItems || undefined,
        multipleChoiceItems: answerDetails.multipleChoiceItems || undefined,
        hotspotTap: answerDetails.hotspotTap || undefined,
        randomPoints: randomPoints ?? undefined
    };
}

/**
 * Persist answer details used by end-of-game exports.
 *
 * @param {Object} ctx - Archive context.
 * @returns {void}
 */
function persistPlayerAnswerSnapshot(ctx) {
    const {
        game,
        sPin,
        nickname,
        currentQuestion,
        payload,
        flags,
        answerResult,
        finalPointsEarned,
        isCorrect,
        randomPoints,
        socket
    } = ctx;

    const slot = ensurePlayerAnswerSlot(game);
    const options = currentQuestion.options || [];
    const answerDetails = buildAnswerDetails({ flags, payload, options, answerResult });

    const snapshot = buildSnapshot({
        game,
        currentQuestion,
        answerDetails,
        answerResult,
        finalPointsEarned,
        isCorrect,
        randomPoints
    });

    game.playerAnswers[slot][nickname] = snapshot;
    persistSnapshotToRedis({ sPin, slot, nickname, snapshot });

    if (socket && socket.data && socket.data.answers) {
        const socketAnswer = socket.data.answers[game.currentIndex];
        if (socketAnswer) {
            persistRawSocketAnswer({ sPin, slot, nickname, socketAnswer });
        }
    }
}

/**
 * Nube de palabras: guarda lo que escribió cada jugador (palabras aceptadas) como una respuesta de
 * encuesta sin puntos, para que el visor de resultados las muestre en el detalle del jugador.
 *
 * @param {Object} options
 * @param {Object} options.game - Partida activa (la pregunta en curso es la de la nube)
 * @param {string} options.sPin - Sesión
 * @param {string} options.nickname - Jugador
 * @param {Object} options.question - Pregunta de la nube
 * @param {string[]} options.words - Palabras aceptadas, tal como las escribió
 * @returns {void}
 */
function persistWordCloudAnswer({ game, sPin, nickname, question, words }) {
    const slot = ensurePlayerAnswerSlot(game);
    const snapshot = {
        answer: words.join(', '),
        isCorrect: null,
        pointsEarned: 0,
        responseTimeMs: game.questionStartTime ? computeEffectiveElapsedMs(game) : null,
        questionText: snapshotQuestionText(question)
    };
    game.playerAnswers[slot][nickname] = snapshot;
    persistSnapshotToRedis({ sPin, slot, nickname, snapshot });
}

module.exports = {
    persistPlayerAnswerSnapshot,
    persistWordCloudAnswer
};
