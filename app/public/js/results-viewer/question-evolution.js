/**
 * @fileoverview Evolución de las preguntas que se hicieron varias veces en una partida (un juego
 * personalizado puede repetir la misma pregunta). Reglas puras sobre los datos del visor de
 * resultados: qué preguntas se repiten (mismo question_id), las cifras de cada aparición y cómo
 * cambia cada jugador de la primera a la última. Las partidas guardadas antes de question_id y el
 * Trivial no tienen evolución.
 * Expone window.XiroQuestionEvolution y module.exports (Jest).
 */
(function (root) {
    'use strict';

    const SCORED = new Set(['Sí', 'No']);

    function average(values) {
        return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    }

    /**
     * Preguntas que aparecen más de una vez, en el orden de su primera aparición.
     * @param {Array<{n: string, id: (number|string|null), type: string, text: string}>} questions
     * @returns {Array<{questionId: number, type: string, text: string, rounds: string[]}>}
     */
    function findRepeatedGroups(questions) {
        if (!Array.isArray(questions)) return [];
        const byId = new Map();
        questions.forEach(question => {
            if (question.id == null || question.id === '') return;
            const key = String(question.id);
            if (!byId.has(key)) {
                byId.set(key, { questionId: Number(question.id), type: question.type, text: question.text, rounds: [] });
            }
            byId.get(key).rounds.push(String(question.n));
        });
        return Array.from(byId.values()).filter(group => group.rounds.length > 1);
    }

    /**
     * Cifras de una aparición: aciertos (sin encuestas), puntos medios (1 decimal) y tiempo medio (ms).
     * @param {Array<Object>} answers - Filas del visor de esa aparición
     * @returns {{answered: number, scored: number, correct: number, correctPct: (number|null),
     *   avgPts: (number|null), avgTimeMs: (number|null)}}
     */
    function occurrenceStats(answers) {
        const rows = Array.isArray(answers) ? answers : [];
        const scored = rows.filter(row => SCORED.has(row.correct)).length;
        const correct = rows.filter(row => row.correct === 'Sí').length;
        const pts = average(rows.map(row => parseFloat(row.pts) || 0));
        const time = average(rows.map(row => parseFloat(row.time)).filter(value => !isNaN(value)));
        return {
            answered: rows.length,
            scored,
            correct,
            correctPct: scored ? Math.round((100 * correct) / scored) : null,
            avgPts: pts == null ? null : Math.round(pts * 10) / 10,
            avgTimeMs: time == null ? null : Math.round(time)
        };
    }

    // Primera frente a última respuesta: con acierto/fallo, mejora o empeora; en encuestas, si cambió
    function trendOf(steps) {
        const answered = steps.filter(step => step.correct != null);
        if (answered.length < 2) return null;
        const scored = answered.filter(step => SCORED.has(step.correct));
        if (scored.length >= 2) {
            const first = scored[0].correct;
            const last = scored[scored.length - 1].correct;
            if (first === last) return 'same';
            return last === 'Sí' ? 'improved' : 'worsened';
        }
        const answers = new Set(answered.map(step => step.answer));
        return answers.size > 1 ? 'changed' : 'kept';
    }

    function playerStep(rows, player, round) {
        const found = rows.find(row => row.player === player && String(row.round) === round);
        return found ? { round, correct: found.correct, answer: found.answer } : { round, correct: null, answer: null };
    }

    /**
     * Lo que hizo cada jugador en cada aparición y su tendencia.
     * @param {string[]} rounds - Números de las apariciones
     * @param {Array<Object>} answers - Todas las filas del visor
     * @returns {Array<{player: string, steps: Array<{round: string, correct: (string|null),
     *   answer: (string|null)}>, trend: (string|null)}>} Ordenado por nombre
     */
    function playerEvolution(rounds, answers) {
        const rows = (Array.isArray(answers) ? answers : []).filter(row => rounds.includes(String(row.round)));
        const players = Array.from(new Set(rows.map(row => row.player))).sort((a, b) => a.localeCompare(b));
        return players.map(player => {
            const steps = rounds.map(round => playerStep(rows, player, round));
            return { player, steps, trend: trendOf(steps) };
        });
    }

    function buildOccurrence(answers, round) {
        const rows = answers.filter(row => String(row.round) === round);
        return { round, stats: occurrenceStats(rows), answers: rows };
    }

    function buildGroup(group, answers) {
        const occurrences = group.rounds.map(round => buildOccurrence(answers, round));
        const answered = occurrences.some(occurrence => occurrence.stats.answered > 0);
        const scored = occurrences.some(occurrence => occurrence.stats.scored > 0);
        return Object.assign({}, group, {
            occurrences,
            players: playerEvolution(group.rounds, answers),
            isSurvey: answered && !scored
        });
    }

    /**
     * Evolución completa de cada pregunta repetida.
     * @param {{isTrivial: boolean, questions: Array<Object>, playerAnswers: Array<Object>}} data - Datos del visor
     * @returns {Array<Object>} Grupos con `occurrences` ({round, stats, answers}), `players` e `isSurvey`
     */
    function buildEvolution(data) {
        if (!data || data.isTrivial) return [];
        const answers = Array.isArray(data.playerAnswers) ? data.playerAnswers : [];
        return findRepeatedGroups(data.questions).map(group => buildGroup(group, answers));
    }

    /**
     * Si la pregunta de una ronda se repite, en qué apariciones se hizo.
     * @param {Array<{questionId: number, rounds: string[]}>} groups
     * @param {(string|number)} round
     * @returns {({questionId: number, rounds: string[]}|null)}
     */
    function repeatInfo(groups, round) {
        const group = (Array.isArray(groups) ? groups : []).find(entry => entry.rounds.includes(String(round)));
        return group ? { questionId: group.questionId, rounds: group.rounds } : null;
    }

    const api = { findRepeatedGroups, occurrenceStats, playerEvolution, buildEvolution, repeatInfo };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.XiroQuestionEvolution = api;
})(typeof window !== 'undefined' ? window : null);
