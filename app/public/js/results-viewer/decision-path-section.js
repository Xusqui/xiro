/**
 * @fileoverview «Camino» en el visor de resultados (xiro-results-viewer.html) de un juego con decisiones:
 * un paso por posición jugada con su ronda, la opción que siguió la partida, su porcentaje de votos y
 * cómo se decidió. Sustituye al podio (estos juegos no dan puntos). Los pasos llegan del resumen de
 * preguntas del JSON (`decision` en cada entrada) o de la sección CAMINO del CSV exportado; las
 * partidas sin camino no tienen la sección. Se imprime con el resto de la página (PDF).
 * Expone window.XiroDecisionPathSection y module.exports (Jest).
 */
(function (root) {
    'use strict';

    const P = 'xiro_results_viewer.decisions.';
    const ROUNDS = { first: 'Primera', runoff: 'Desempate', repeat: 'Repetición' };
    const HOWS = {
        votes: ['how_votes', 'Votación'],
        tie: ['how_tie', 'Empate, mismo destino'],
        'no-votes': ['how_no_votes', 'Sin votos, mismo destino'],
        runoff: ['how_runoff', 'Empate: segunda votación'],
        repeat: ['how_repeat', 'Sin votos: se repitió'],
        presenter: ['how_presenter', 'Presentador']
    };

    function label(key, fallback) {
        const text = root && typeof root._t === 'function' ? root._t(P + key, null, fallback) : fallback;
        return text && text !== P + key ? String(text) : fallback;
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function stepFromSnapshot(question, index) {
        const decision = question.decision;
        const how = HOWS[decision.how];
        return {
            step: String(decision.step || index + 1),
            round: ROUNDS[decision.round] ? label('round_' + decision.round, ROUNDS[decision.round]) : '',
            title: question.question_text || '',
            choice: decision.choice || '',
            percent: Number.isFinite(decision.percent) ? decision.percent + ' %' : '',
            how: how ? label(how[0], how[1]) : ''
        };
    }

    /**
     * Pasos del camino guardados en el resumen de preguntas.
     * @param {Array<Object>} questionsSnapshot - questions_snapshot de la sesión
     * @returns {Array<Object>|null} null si la partida no tiene camino
     */
    function fromSnapshot(questionsSnapshot) {
        if (!Array.isArray(questionsSnapshot)) return null;
        const steps = [];
        questionsSnapshot.forEach((question, index) => {
            if (question && question.decision) steps.push(stepFromSnapshot(question, index));
        });
        return steps.length ? steps : null;
    }

    /**
     * Un paso de la sección CAMINO del CSV (Paso;Ronda;Pregunta;Opción elegida;Porcentaje;Cómo se decidió).
     * @param {string[]} cols
     * @returns {Object}
     */
    function fromCsvRow(cols) {
        const [step, round, title, choice, percent, how] = cols.map(value => value || '');
        return { step, round, title, choice, percent, how };
    }

    function rowHtml(step) {
        return `<tr>
          <td>${escapeHtml(step.step)}</td>
          <td>${escapeHtml(step.round)}</td>
          <td>${escapeHtml(step.title)}</td>
          <td>${escapeHtml(step.choice)}</td>
          <td>${escapeHtml(step.percent)}</td>
          <td>${escapeHtml(step.how)}</td>
        </tr>`;
    }

    /**
     * @param {Array<Object>} steps - Pasos de fromSnapshot o fromCsvRow
     * @returns {HTMLElement} Sección lista para el cuerpo del visor
     */
    function renderSection(steps) {
        const wrap = document.createElement('section');
        wrap.innerHTML = `
    <div class="section-title">
      <div class="icon" style="background:rgba(249,181,24,0.15)">🧭</div>
      <h2>${escapeHtml(label('title', 'Camino'))}</h2>
    </div>
    <div class="ranking-table card">
      <table>
        <thead><tr>
          <th style="width:60px">${escapeHtml(label('step', 'Paso'))}</th>
          <th>${escapeHtml(label('round', 'Ronda'))}</th>
          <th>${escapeHtml(label('question', 'Pregunta'))}</th>
          <th>${escapeHtml(label('choice', 'Opción elegida'))}</th>
          <th>${escapeHtml(label('percent', 'Porcentaje'))}</th>
          <th>${escapeHtml(label('how', 'Cómo se decidió'))}</th>
        </tr></thead>
        <tbody>${steps.map(rowHtml).join('')}</tbody>
      </table>
    </div>`;
        return wrap;
    }

    const api = { fromSnapshot, fromCsvRow, renderSection };
    root.XiroDecisionPathSection = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
