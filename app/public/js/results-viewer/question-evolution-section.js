/**
 * @fileoverview HTML de «Evolución de preguntas» en el visor de resultados (xiro-results-viewer.html):
 * una columna por aparición de cada pregunta repetida (aciertos, puntos y tiempo medios, reparto de
 * votos) y una tabla por jugador con una marca por aparición y su tendencia. También el aviso y la
 * etiqueta de cada aparición en «Detalle por pregunta», con enlace a su evolución.
 * Usa XiroQuestionEvolution (datos) y XiroVoteDistribution (reparto de votos).
 * Expone window.XiroQuestionEvolutionSection y module.exports (Jest).
 */
(function (root) {
    'use strict';

    const isCommonJs = typeof module !== 'undefined' && module.exports;
    const evolution = isCommonJs ? module.require('./question-evolution') : root.XiroQuestionEvolution;
    const votes = isCommonJs ? module.require('./vote-distribution') : root.XiroVoteDistribution;
    const P = 'xiro_results_viewer.evolution.';
    const MARKS = { 'Sí': ['yes', '✓', 'mark.correct', 'Acertó'], No: ['no', '✗', 'mark.wrong', 'Falló'] };
    const TRENDS = {
        improved: 'Mejora',
        worsened: 'Empeora',
        same: 'Igual',
        changed: 'Cambió de opinión',
        kept: 'Mantuvo'
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function label(key, params, fallback) {
        const text = root && typeof root._t === 'function' ? root._t(key, params || null, fallback) : fallback;
        return String(text).replace(/\{(\w+)\}/g, (all, name) =>
            params && params[name] != null ? String(params[name]) : all
        );
    }

    function lang() {
        return (root && root.document && root.document.documentElement.lang) || undefined;
    }

    function formatNumber(value) {
        return value == null ? '—' : Number(value).toLocaleString(lang());
    }

    // Sin datos del idioma, Intl.ListFormat responde en inglés («1, 3, and 4»): mejor solo comas.
    function formatRounds(rounds) {
        const locale = lang();
        const ListFormat = typeof Intl !== 'undefined' ? Intl.ListFormat : undefined;
        if (locale && ListFormat && ListFormat.supportedLocalesOf(locale).length > 0) {
            return new ListFormat(locale, { type: 'conjunction' }).format(rounds);
        }
        return rounds.join(', ');
    }

    function roundLabel(round) {
        return label(P + 'round', { n: round }, 'N.º {n}');
    }

    function stat(name, title, value) {
        return `<div data-evo-stat="${name}"><dt>${escapeHtml(title)}</dt><dd>${escapeHtml(value)}</dd></div>`;
    }

    // Las encuestas no dan puntos: sin «Puntos medios» (siempre sería 0)
    function renderOccurrence(occurrence, group) {
        const s = occurrence.stats;
        const time = s.avgTimeMs == null ? '—' : formatNumber(Math.round(s.avgTimeMs / 100) / 10) + ' s';
        const correct = s.correctPct == null ? '' : stat('correct', label(P + 'correct_pct', null, 'Aciertos'), s.correctPct + '%');
        const pts = group.isSurvey ? '' : stat('pts', label(P + 'avg_pts', null, 'Puntos medios'), formatNumber(s.avgPts));
        const distribution = votes.renderVoteDistribution(occurrence.answers, group.type,
            label('xiro_results_viewer.detail.votes_title', null, 'Votos por respuesta'));
        return `<div class="evo-occ"><div class="evo-occ-title">${escapeHtml(roundLabel(occurrence.round))}</div>` +
            `<dl class="evo-stats">${correct}${pts}` +
            stat('time', label(P + 'avg_time', null, 'Tiempo medio'), time) +
            `</dl>${distribution}</div>`;
    }

    function renderStep(step, isSurvey) {
        if (isSurvey && step.correct != null) return `<span class="evo-answer">${escapeHtml(step.answer)}</span>`;
        const mark = MARKS[step.correct] || ['none', '—', 'mark.none', 'No respondió'];
        const text = escapeHtml(label(P + mark[2], null, mark[3]));
        return `<span class="evo-mark evo-mark--${mark[0]}" role="img" aria-label="${text}" title="${text}">${mark[1]}</span>`;
    }

    function renderTrend(trend) {
        if (!trend) return '<span class="evo-trend evo-trend--none">—</span>';
        return `<span class="evo-trend evo-trend--${trend}">${escapeHtml(label(P + 'trend.' + trend, null, TRENDS[trend]))}</span>`;
    }

    function renderPlayers(group) {
        const head = group.rounds.map(round => `<th>${escapeHtml(roundLabel(round))}</th>`).join('');
        const rows = group.players.map(entry =>
            `<tr><td><strong>${escapeHtml(entry.player)}</strong></td>` +
            entry.steps.map(step => `<td>${renderStep(step, group.isSurvey)}</td>`).join('') +
            `<td>${renderTrend(entry.trend)}</td></tr>`
        ).join('');
        return `<div class="card evo-players-wrap"><table class="evo-players"><thead><tr>` +
            `<th>${escapeHtml(label('xiro_results_viewer.table.player', null, 'Jugador'))}</th>${head}` +
            `<th>${escapeHtml(label(P + 'trend_column', null, 'Evolución'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }

    function askedTimes(rounds) {
        return label(P + 'asked_times', { count: rounds.length, rounds: formatRounds(rounds) }, 'Se hizo {count} veces: n.º {rounds}');
    }

    function renderGroup(group) {
        return `<article class="evo-item" id="evo-q-${escapeHtml(group.questionId)}">` +
            `<h3 class="evo-question">${escapeHtml(group.text)}</h3>` +
            `<p class="evo-asked">${escapeHtml(askedTimes(group.rounds))}</p>` +
            `<div class="evo-occs">${group.occurrences.map(occurrence => renderOccurrence(occurrence, group)).join('')}</div>` +
            `${renderPlayers(group)}</article>`;
    }

    /**
     * Sección completa (título y un bloque por pregunta repetida).
     * @param {Array<Object>} groups - Resultado de XiroQuestionEvolution.buildEvolution
     * @returns {string} HTML escapado, o '' si no hay preguntas repetidas
     */
    function renderEvolutionSection(groups) {
        if (!Array.isArray(groups) || !groups.length) return '';
        return `<div class="section-title"><div class="icon evo-icon" aria-hidden="true">↻</div>` +
            `<h2>${escapeHtml(label(P + 'title', null, 'Evolución de preguntas'))}</h2>` +
            '<img class="mascot-inline" src="/images/chamaleon/detective.svg" alt=""></div>' +
            `<div class="evo-list">${groups.map(renderGroup).join('')}</div>`;
    }

    /**
     * Aviso dentro del detalle de una pregunta repetida, con enlace a su evolución.
     * @param {Array<Object>} groups - Resultado de buildEvolution
     * @param {(string|number)} round - Número de la pregunta en el detalle
     * @returns {string} HTML, o '' si la pregunta no se repite
     */
    function renderRepeatNotice(groups, round) {
        const info = evolution.repeatInfo(groups, round);
        if (!info) return '';
        return `<p class="evo-notice"><span>${escapeHtml(askedTimes(info.rounds))}</span> · ` +
            `<a class="evo-link" href="#evo-q-${escapeHtml(info.questionId)}" data-evolution-link>` +
            `${escapeHtml(label(P + 'see', null, 'Ver evolución'))}</a></p>`;
    }

    /**
     * Etiqueta de la cabecera de una pregunta repetida («↻ 3 veces»).
     * @param {Array<Object>} groups - Resultado de buildEvolution
     * @param {(string|number)} round - Número de la pregunta en el detalle
     * @returns {string} HTML, o '' si la pregunta no se repite
     */
    function renderRepeatBadge(groups, round) {
        const info = evolution.repeatInfo(groups, round);
        if (!info) return '';
        return `<span class="badge evo-badge">↻ ${escapeHtml(label(P + 'times_badge', { count: info.rounds.length }, '{count} veces'))}</span>`;
    }

    // El enlace va dentro de la pregunta plegable: el clic no debe llegar a su manejador
    function stopToggleOnLink(event) {
        const target = event.target;
        if (target && typeof target.closest === 'function' && target.closest('[data-evolution-link]')) {
            event.stopPropagation();
        }
    }

    if (root && root.document) root.document.addEventListener('click', stopToggleOnLink, true);

    const api = { renderEvolutionSection, renderRepeatNotice, renderRepeatBadge };
    if (isCommonJs) module.exports = api;
    if (root) root.XiroQuestionEvolutionSection = api;
})(typeof window !== 'undefined' ? window : null);
