/**
 * @fileoverview Piezas comunes para guardar una partida en game_sessions: el resumen de preguntas, las respuestas
 * que cada worker dejó en Redis y las puntuaciones canónicas. Las usan el autoguardado al revelar, el fin de
 * partida y el guardado de una partida cortada (abandono o presentador que no vuelve).
 */

const FB = require('../../public/js/core/fill-blanks-text.js');
const { roundScore } = require('../../domain/services/ScoringService');
const logger = require('../../config/logger');
const { buildPathSummary } = require('../../domain/services/DecisionPathSummary');

/**
 * Id de la pregunta del banco, o null en diapositivas y preguntas sin id válido. El visor de resultados
 * agrupa por él las apariciones de una pregunta repetida en un juego personalizado.
 * @param {*} id - `id` de la pregunta cargada para jugar
 * @returns {number|null}
 */
function snapshotQuestionId(id) {
    const numericId = Number(id);
    return Number.isInteger(numericId) && numericId > 0 ? numericId : null;
}

/** Datos del camino de un paso para el informe (historial, CSV e impresión). */
function snapshotDecision(entry) {
    return { step: entry.number, round: entry.round, how: entry.how, choice: entry.choice, percent: entry.percent };
}

/**
 * Resumen de preguntas para el informe. En Completa la frase, la frase con las palabras entre corchetes.
 * @param {Object} game - Partida activa
 * @returns {{question_text: string, correct_answer: string, question_type: string, question_id: number|null}[]}
 */
function buildQuestionsSnapshot(game) {
    // Juego con decisiones: cada paso guarda cómo siguió el camino (los lineales no llevan este campo)
    const pathSummary = buildPathSummary(game);
    return (game.questions || []).map((q, index) => ({
        question_text:
            q.question_type === 'fill_blanks'
                ? FB.toEditorText(q.question_text || '', q.fb_words || FB.wordsFromOptions(q.options))
                : q.question_text || q.text || '',
        correct_answer: q.correct_answer || q.correct_word || (q.ws_words || q.fb_words || []).join(', '),
        question_type: q.question_type || q.type || 'quiz',
        question_id: snapshotQuestionId(q.id),
        ...(pathSummary?.[index] && { decision: snapshotDecision(pathSummary[index]) })
    }));
}

/**
 * Añade a `mergedAnswers` las respuestas del hash `game:playeranswers:<sala>` (campo `<índice>:<nick>`).
 * Mantiene los detalles locales, pero los puntos de la respuesta en Redis tienen prioridad.
 * @param {Object} mergedAnswers - { [índice]: { [nick]: respuesta } }, se modifica
 * @param {Object<string, string>} entries - Resultado de HGETALL
 * @param {string} roomId - Sala, para el log
 * @returns {void}
 */
function mergeRedisPlayerAnswers(mergedAnswers, entries, roomId) {
    for (const [field, value] of Object.entries(entries || {})) {
        const colonIdx = field.indexOf(':');
        const qIdx = Number(field.substring(0, colonIdx));
        const nick = field.substring(colonIdx + 1);

        if (!mergedAnswers[qIdx]) mergedAnswers[qIdx] = {};
        try {
            const shared = JSON.parse(value);
            const local = mergedAnswers[qIdx][nick];
            if (!local) mergedAnswers[qIdx][nick] = shared;
            else if (Number.isFinite(shared?.pointsEarned)) {
                mergedAnswers[qIdx][nick] = { ...local, pointsEarned: shared.pointsEarned };
            }
        } catch (err) {
            logger.debug('SessionSnapshot: respuesta malformada en Redis, se descarta', {
                roomId,
                questionIndex: qIdx,
                error: err.name
            });
        }
    }
}

/**
 * Puntuaciones de la partida con las de Redis (`game:scores:<sala>`) por encima: cada worker solo ve en memoria
 * las respuestas de sus propios sockets.
 * @param {Object<string, number>} scores - Puntuaciones en memoria
 * @param {Object<string, string>} redisScores - Resultado de HGETALL
 * @returns {Object<string, number>} Copia fusionada
 */
function mergeCanonicalScores(scores, redisScores) {
    const merged = { ...(scores || {}) };
    for (const [nick, value] of Object.entries(redisScores || {})) {
        const num = Number(value);
        if (Number.isFinite(num)) merged[nick] = roundScore(num);
    }
    return merged;
}

module.exports = { buildQuestionsSnapshot, mergeRedisPlayerAnswers, mergeCanonicalScores };
