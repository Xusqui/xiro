window.TVApp = window.TVApp || {};
/**
 * Pintado del "reveal" de la TV según el tipo de pregunta: numérica, anagrama
 * o de opciones (quiz, encuesta, múltiple…). Lo usa tv-socket-answers.js.
 */
window.TVApp.RevealRenderers = (function () {
    'use strict';

    var getEl = window.TVApp.Utils.getEl;
    var escapeHtml = window.TVApp.Utils.escapeHtml;
    var formatToleranceLabel = window.TVApp.Tolerance.formatToleranceLabel;

    var TOP_N = 5;

    /**
     * Sustituye el placeholder de la respuesta por `html` o, si no existe,
     * lo inserta antes del botón "siguiente".
     */
    function insertRevealBlock(placeholder, html) {
        if (placeholder) {
            placeholder.outerHTML = html;
            return;
        }
        var nextBtn = getEl('btn-next');
        if (nextBtn) nextBtn.insertAdjacentHTML('beforebegin', _tHtml(html));
    }

    function pointsColor(pts, positiveHex) {
        return pts > 0 ? positiveHex : 'ef4444';
    }

    /** Primer valor que no sea null/undefined (equivale a `a ?? b ?? c`, sin ES2020). */
    function firstDefined() {
        for (var i = 0; i < arguments.length; i++) {
            if (arguments[i] !== null && arguments[i] !== undefined) return arguments[i];
        }
        return undefined;
    }

    function numericRankingHtml(ranking) {
        if (!ranking || ranking.length === 0) return '';
        var html = '<div style="margin-top:25px;border-top:2px solid rgba(34,197,94,0.3);padding-top:20px">';
        html +=
            '<div style="font-size:14px;color:rgba(255,255,255,0.7);margin-bottom:10px">📊 RESPUESTAS REGISTRADAS</div>';
        ranking.slice(0, TOP_N).forEach(function (p, i) {
            var pts = p.pts || 0;
            html +=
                '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(34,197,94,0.2)">';
            html +=
                '<span style="font-size:14px">' +
                (i + 1) +
                '. ' +
                escapeHtml(p.name) +
                '</span><span style="font-size:14px;font-weight:bold;color:#' +
                pointsColor(pts, '22c55e') +
                '">' +
                pts +
                ' pts</span></div>';
        });
        return html + '</div>';
    }

    function renderNumericReveal(data, question) {
        var correctAnswer = firstDefined(question.correct_answer, data.correctAnswer, '?');
        var maxPoints = firstDefined(question.max_points, data.maxPoints, 0);

        var html =
            '<div style="background:rgba(34,197,94,0.15);padding:30px 20px;border-radius:15px;margin:20px 0;border:3px solid #22c55e">';
        html +=
            '<div style="text-align:center"><div style="font-size:16px;color:rgba(255,255,255,0.7);margin-bottom:15px">✅ RESPUESTA CORRECTA</div>';
        html +=
            '<div style="font-size:56px;font-weight:bold;color:#22c55e;margin:15px 0">' +
            escapeHtml(correctAnswer) +
            '</div>';
        if (data.stats) {
            var toleranceLabel = formatToleranceLabel(correctAnswer, question, data);
            html +=
                '<div style="font-size:14px;color:rgba(255,255,255,0.6);margin-top:15px">Rango de tolerancia: ' +
                escapeHtml(toleranceLabel) +
                '</div>';
            html +=
                '<div style="font-size:14px;color:rgba(255,255,255,0.6);margin-top:6px">Puntos máximos: ' +
                escapeHtml(maxPoints) +
                '</div>';
        }
        html += numericRankingHtml(data.ranking) + '</div></div>';

        var main = getEl('main-container');
        if (main) insertRevealBlock(main.querySelector('#numeric-placeholder'), html);
    }

    function wordScrambleRankingHtml(ranking) {
        if (!ranking || ranking.length === 0) return '';
        var html = '<div style="margin-top:20px;border-top:2px solid rgba(245,158,11,0.3);padding-top:15px">';
        ranking.slice(0, TOP_N).forEach(function (p, i) {
            var pts = p.pts || 0;
            html +=
                '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(245,158,11,0.2)">';
            html +=
                '<span>' +
                (i + 1) +
                '. ' +
                escapeHtml(p.name) +
                '</span><span style="font-weight:bold;color:#' +
                pointsColor(pts, 'fbbf24') +
                '">' +
                pts +
                ' pts</span></div>';
        });
        return html + '</div>';
    }

    function renderWordScrambleReveal(data, question) {
        var main = getEl('main-container');
        if (!main) return;
        var word = (data.correctWord || question.correct_word || '').toUpperCase();

        var html =
            '<div style="background:rgba(245,158,11,0.15);padding:30px 20px;border-radius:15px;margin:20px 0;border:3px solid #f59e0b;text-align:center">';
        html +=
            '<div style="font-size:16px;color:rgba(255,255,255,0.7);margin-bottom:15px">✅ RESPUESTA CORRECTA</div>';
        html +=
            '<div style="font-size:52px;font-weight:bold;color:#fbbf24;letter-spacing:0.2em;margin:15px 0">' +
            escapeHtml(word) +
            '</div>';
        html += wordScrambleRankingHtml(data.ranking) + '</div>';

        insertRevealBlock(main.querySelector('#word-scramble-placeholder') || main.querySelector('#ws-tv-boxes'), html);
    }

    /** Sopa de letras: pinta cada palabra en su sitio y añade el ranking debajo. */
    function renderWordSearchReveal(data) {
        var WS = window.XiroWordSearch;
        var stage = getEl('ws-stage');
        var info = data.wordSearch;
        if (!stage || !WS || !info) return;

        var words = info.words || [];
        var placements = info.placements || [];
        var stats = info.foundStats || { answers: 0, counts: [] };
        for (var i = 0; i < placements.length; i++) {
            var index = words.indexOf(placements[i].word);
            if (index === -1) continue;
            WS.paintCells(stage, WS.placementCells(placements[i]), WS.colorFor(index));
            WS.paintChip(stage, index);
            var chip = stage.querySelector('.ws-word[data-word-index="' + index + '"]');
            if (chip && stats.answers > 0) {
                var percent = Math.round(((stats.counts[index] || 0) / stats.answers) * 100);
                chip.insertAdjacentHTML('beforeend', '<span class="ws-word-stat">' + percent + '%</span>');
            }
        }
        stage.insertAdjacentHTML('afterend', _tHtml(wordScrambleRankingHtml(data.ranking)));
    }

    /** Completa la frase: escribe cada palabra en sus casillas y el porcentaje que la acertó. */
    function renderFillBlanksReveal(data) {
        var stage = getEl('fb-tv-stage');
        var info = data.fillBlanks;
        if (!stage || !info || !info.words) return;

        var stats = info.stats || { answers: 0, counts: [] };
        var sentence = stage.querySelector('.fb-sentence');
        if (sentence && stats.answers > 0) sentence.className += ' fb-sentence--revealed';

        for (var i = 0; i < info.words.length; i++) {
            var blank = stage.querySelector('.fb-blank[data-blank="' + i + '"]');
            if (!blank) continue;
            var cells = blank.querySelectorAll('.fb-cell');
            for (var pos = 0; pos < cells.length; pos++) {
                cells[pos].textContent = info.words[i].charAt(pos);
            }
            blank.className += ' fb-blank--ok';
            if (stats.answers > 0) {
                var percent = Math.round(((stats.counts[i] || 0) / stats.answers) * 100);
                blank.insertAdjacentHTML('beforeend', '<span class="fb-stat">' + percent + '%</span>');
            }
        }
        stage.insertAdjacentHTML('afterend', _tHtml(wordScrambleRankingHtml(data.ranking)));
    }

    /** Marca la tarjeta de la opción `k` como correcta (con ✓) o incorrecta. */
    function markOptionCorrectness(tarjeta, k, data) {
        var isCorrect;
        if (Array.isArray(data.correctIndices)) isCorrect = data.correctIndices.indexOf(k) !== -1;
        else if (data.correctIndex !== undefined) isCorrect = k === data.correctIndex;
        else return;

        if (!isCorrect) {
            tarjeta.className += ' option-incorrect';
            return;
        }
        tarjeta.className += ' option-correct';
        var check = document.createElement('div');
        check.className = 'option-check';
        check.textContent = _t('✓');
        tarjeta.appendChild(check);
    }

    function addOptionVotes(tarjeta, k, data) {
        var votes = document.createElement('div');
        votes.className = 'option-votes';
        if (data.percentages) {
            votes.textContent = _t('📊 ' + (data.percentages[k] ? data.percentages[k].percentage : 0) + '%');
        } else {
            votes.textContent = _t('👤👤 ' + ((data.stats && data.stats[k]) || 0));
            markOptionCorrectness(tarjeta, k, data);
        }
        tarjeta.appendChild(votes);
    }

    function optionsRankingHtml(data) {
        if (!data.ranking || data.ranking.length === 0 || data.percentages || data.isSurvey) return '';
        var html = '<div class="ranking-box"><div class="ranking-title">🏆 TOP 5</div>';
        data.ranking.slice(0, TOP_N).forEach(function (p, i) {
            html +=
                '<div class="ranking-item ' +
                (i === 0 ? 'ranking-item-first' : '') +
                '"><table><tr><td><strong>' +
                (i + 1) +
                '. ' +
                escapeHtml(p.name) +
                '</strong></td><td>' +
                escapeHtml(p.pts) +
                '</td></tr></table></div>';
        });
        return html + '</div>';
    }

    /** Encuesta de selección múltiple: cuántos respondieron (los % pueden sumar más de 100). */
    function surveyMultipleCaptionHtml(survey) {
        if (!survey) return '';
        var count = survey.respondents || 0;
        var text =
            count === 1
                ? _t('presenter.reveal.survey_multiple_caption_one', null, '1 respuesta · cada jugador podía elegir varias')
                : _t(
                    'presenter.reveal.survey_multiple_caption_other',
                    { count: count },
                    '{count} respuestas · cada jugador podía elegir varias'
                );
        return '<div class="survey-caption">' + escapeHtml(text) + '</div>';
    }

    function renderOptionsReveal(data) {
        var optCount = document.querySelectorAll('#options-grid > div').length;
        for (var k = 0; k < optCount; k++) {
            var tarjeta = getEl('opt-' + k);
            if (tarjeta) addOptionVotes(tarjeta, k, data);
        }

        var afterHtml = surveyMultipleCaptionHtml(data.surveyMultiple);
        if (data.justification && data.justification.trim()) {
            afterHtml +=
                '<div class="justification"><div class="justification-title">💡 ¿Por qué es correcta?</div><div class="justification-text">' +
                escapeHtml(data.justification) +
                '</div></div>';
        }
        afterHtml += optionsRankingHtml(data);

        var optGrid = getEl('options-grid');
        if (optGrid) optGrid.insertAdjacentHTML('afterend', _tHtml(afterHtml));
    }

    return {
        renderNumericReveal: renderNumericReveal,
        renderWordScrambleReveal: renderWordScrambleReveal,
        renderWordSearchReveal: renderWordSearchReveal,
        renderFillBlanksReveal: renderFillBlanksReveal,
        renderOptionsReveal: renderOptionsReveal
    };
})();
