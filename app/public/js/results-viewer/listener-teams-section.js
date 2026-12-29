/**
 * @fileoverview Equipos «Oyente» en el visor de resultados (xiro-results-viewer.html): contestaron
 * pero no compiten, así que van aparte del podio y del ránking, sin posición y con sus puntos
 * (en el Trivial, sus insignias). Llegan del ránking guardado del JSON (filas con isListener, al
 * final) o de la sección «OYENTES (FUERA DEL RANKING)» del CSV exportado; las partidas sin
 * oyentes no tienen la sección. Se imprime con el resto de la página (PDF).
 * Expone window.XiroListenerTeamsSection y module.exports (Jest).
 */
(function (root) {
    'use strict';

    const P = 'xiro_results_viewer.listeners.';
    /** Mismo título que escribe services/results-csv.service.js. */
    const CSV_TITLE = 'OYENTES (FUERA DEL RANKING)';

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

    /**
     * Separa el ránking guardado: los equipos que compiten y los oyentes, cada uno en su orden.
     * @param {Array<Object>|null} savedRanking - final_ranking de la sesión
     * @returns {{ranked: Array<Object>, listeners: Array<Object>}}
     */
    function splitSavedRanking(savedRanking) {
        const rows = Array.isArray(savedRanking) ? savedRanking : [];
        return {
            ranked: rows.filter(row => !(row && row.isListener === true)),
            listeners: rows.filter(row => row && row.isListener === true)
        };
    }

    /**
     * @param {{name?: string, pts?: number, scoreLabel?: string}} row - Fila guardada de un oyente
     * @returns {{name: string, score: string}}
     */
    function fromSavedRow(row) {
        return { name: row.name || '', score: row.scoreLabel || String(row.pts != null ? row.pts : 0) };
    }

    /**
     * Una fila de la sección de oyentes del CSV (Equipo;Puntuación).
     * @param {string[]} cols
     * @returns {{name: string, score: string}}
     */
    function fromCsvRow(cols) {
        return { name: cols[0] || '', score: cols[1] || '' };
    }

    function rowHtml(listener) {
        return `<tr>
          <td>${escapeHtml(listener.name)}</td>
          <td>${escapeHtml(listener.score)}</td>
        </tr>`;
    }

    /**
     * @param {Array<{name: string, score: string}>} listeners - De fromSavedRow o fromCsvRow
     * @returns {HTMLElement} Sección lista para el cuerpo del visor
     */
    function renderSection(listeners) {
        const wrap = document.createElement('section');
        wrap.innerHTML = `
    <div class="section-title">
      <div class="icon" style="background:rgba(120,90,160,0.15)">🎧</div>
      <h2>${escapeHtml(label('title', 'Oyentes'))}</h2>
    </div>
    <p style="margin:0 0 12px; color:var(--text-muted); font-size:0.9rem">${escapeHtml(label('note', 'Contestaron, pero no compiten: fuera del ránking'))}</p>
    <div class="ranking-table card">
      <table>
        <thead><tr>
          <th>${escapeHtml(label('team', 'Equipo'))}</th>
          <th>${escapeHtml(label('score', 'Puntuación'))}</th>
        </tr></thead>
        <tbody>${listeners.map(rowHtml).join('')}</tbody>
      </table>
    </div>`;
        return wrap;
    }

    const api = { CSV_TITLE, splitSavedRanking, fromSavedRow, fromCsvRow, renderSection };
    root.XiroListenerTeamsSection = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
