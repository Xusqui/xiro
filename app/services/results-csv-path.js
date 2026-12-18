/**
 * @fileoverview Sección «CAMINO» del CSV de resultados de un juego con decisiones: un paso por posición
 * jugada, con la opción que siguió la partida, su porcentaje de votos y cómo se decidió. Las partidas
 * guardadas antes (sin `decision` en el resumen de preguntas) no tienen esta sección.
 */

'use strict';

const { escapeCsv } = require('./results-format');

const ROUND_LABELS = Object.freeze({ first: 'Primera', runoff: 'Desempate', repeat: 'Repetición' });
const HOW_LABELS = Object.freeze({
    votes: 'Votación',
    tie: 'Empate, mismo destino',
    'no-votes': 'Sin votos, mismo destino',
    runoff: 'Empate: segunda votación',
    repeat: 'Sin votos: se repitió',
    presenter: 'Presentador'
});

/**
 * @param {Array<Object>} questionsArray - questions_snapshot de la sesión
 * @returns {boolean} Si la partida guardó su camino (juego con decisiones)
 */
function hasDecisionPath(questionsArray) {
    return questionsArray.some(question => question?.decision);
}

function pathLine(question, index) {
    const decision = question.decision;
    const percent = Number.isFinite(decision.percent) ? `${decision.percent} %` : '';
    return [
        decision.step ?? index + 1,
        escapeCsv(ROUND_LABELS[decision.round] || ''),
        escapeCsv(question.question_text),
        escapeCsv(decision.choice),
        percent,
        escapeCsv(HOW_LABELS[decision.how] || '')
    ].join(';');
}

/**
 * Añade la sección del camino si la partida la tiene.
 * @param {string[]} lines - Líneas del CSV, se modifica
 * @param {Array<Object>} questionsArray - questions_snapshot de la sesión
 * @returns {void}
 */
function appendPathLines(lines, questionsArray) {
    if (!hasDecisionPath(questionsArray)) return;
    lines.push('CAMINO');
    lines.push('Paso;Ronda;Pregunta;Opción elegida;Porcentaje;Cómo se decidió');
    questionsArray.forEach((question, index) => {
        if (question?.decision) lines.push(pathLine(question, index));
    });
    lines.push('');
}

module.exports = { appendPathLines, hasDecisionPath };
