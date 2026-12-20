/* eslint-disable no-var -- ES5 a propósito: tv.html debe funcionar en WebOS 3.5 */
/**
 * @fileoverview Resumen del camino al final de un juego con decisiones (sustituye al podio), compartido por
 * presentador, TV, móvil y solitario. Cada parada se nombra con la pregunta o la diapositiva que se lanzó («Paso N»
 * si no tiene título) y la decisión tomada es su texto principal; la última parada es el final; el porcentaje de
 * votos sustituye a «por votación» y solo se
 * nombran las excepciones; cada parada lleva el color de la tecla elegida. Todo el texto entra con textContent:
 * lo escribe quien crea el juego. ES5 puro porque también lo carga tv.html.
 */
(function (root) {
    'use strict';

    var SUMMARY_ID = 'decision-path-summary';
    var COMPACT_FROM_STEPS = 5;
    var STAGGER_SECONDS = 0.35;
    var KEY_COLOR_COUNT = 6;
    var EXCEPTION_TEXT = {
        tie: ['how_tie', 'empate con el mismo destino'],
        'no-votes': ['how_no_votes', 'sin votos, con el mismo destino'],
        runoff: ['how_runoff', 'empate: segunda votación'],
        repeat: ['how_repeat', 'sin votos: se repitió'],
        presenter: ['how_presenter', 'eligió el presentador']
    };
    // En solitario no hay presentador ni público: el jugador elige y el texto le habla a él
    var SOLO_PRESENTER_TEXT = ['how_player', 'lo elegiste tú'];
    var ROUND_TEXT = { runoff: ['round_runoff', 'Desempate'], repeat: ['round_repeat', 'Repetición'] };

    function fillVars(text, vars) {
        if (!vars) return text;
        return String(text).replace(/\{(\w+)\}/g, function (match, name) {
            return Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match;
        });
    }

    function tr(key, fallback, vars) {
        var text = typeof root._t === 'function' ? root._t('common.decisions.' + key, vars || null, fallback) : null;
        return fillVars(text && text !== 'common.decisions.' + key ? text : fallback, vars);
    }

    function element(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function hasText(value) {
        return typeof value === 'string' && value !== '';
    }

    function stepLabel(step, isLast) {
        var title = typeof step.title === 'string' ? step.title.replace(/^\s+|\s+$/g, '') : '';
        var label = title || tr('step', 'Paso {n}', { n: step.number });
        var round = ROUND_TEXT[step.round];
        if (round) label += ' · ' + tr(round[0], round[1]);
        return isLast ? label + ' · ' + tr('final', 'Final') : label;
    }

    /** Cómo se decidió: la excepción (si la hay) y el porcentaje de votos (nunca en solitario). */
    function howText(step, isSolo) {
        var parts = [];
        var exception = isSolo && step.how === 'presenter' ? SOLO_PRESENTER_TEXT : EXCEPTION_TEXT[step.how];
        if (exception) parts.push(tr(exception[0], exception[1]));
        if (!isSolo && typeof step.percent === 'number') {
            parts.push(tr('how_percent', '{percent} % de los votos', { percent: step.percent }));
        }
        return parts.join(' · ');
    }

    // Gana si es la misma opción (por id: dos opciones pueden tener el mismo texto); sin id, por el texto
    function isWinningVote(step, vote) {
        if (step.optionId !== null && step.optionId !== undefined) return vote.optionId === step.optionId;
        return vote.label === step.choice;
    }

    function mineText(step, mine) {
        var vote = mine && mine[step.number];
        if (!vote || !hasText(vote.label) || !hasText(step.choice)) return '';
        if (isWinningVote(step, vote)) return tr('mine_won', 'Tu voto ganó');
        return tr('mine_other', 'Tu voto: {option}', { option: '«' + vote.label + '»' });
    }

    function itemClass(step, isLast) {
        var className = 'xds-summary__item';
        if (typeof step.option === 'number' && step.option % 1 === 0) {
            className += ' xds-summary__item--opt-' + (step.option % KEY_COLOR_COUNT);
        }
        return isLast ? className + ' xds-summary__item--end' : className;
    }

    function appendText(parent, className, text) {
        if (hasText(text)) parent.appendChild(element('span', className, text));
    }

    function summaryItem(step, index, isLast, settings) {
        var item = element('li', itemClass(step, isLast));
        var delay = Math.round(index * STAGGER_SECONDS * 100) / 100 + 's';
        item.style.webkitAnimationDelay = delay;
        item.style.animationDelay = delay;
        item.appendChild(element('span', 'xds-summary__step', stepLabel(step, isLast)));
        appendText(item, 'xds-summary__choice', step.choice);
        appendText(item, 'xds-summary__how', howText(step, settings.solo));
        appendText(item, 'xds-summary__mine', mineText(step, settings.mine));
        return item;
    }

    function boxClass(steps, summary, settings, container) {
        var className = 'xds-summary';
        if (container) className += ' xds-summary--inline';
        if (settings.stage) className += ' xds-summary--stage';
        if (steps.length >= COMPACT_FROM_STEPS) className += ' xds-summary--compact';
        if ((settings.tone || summary.tone) === 'celebrate') className += ' xds-summary--celebrate';
        return className;
    }

    /**
     * Pinta el resumen dentro del contenedor dado o, sin él, a pantalla completa.
     * @param {{steps: Array<Object>, title?: string, tone?: string}} summary - Del servidor
     * @param {HTMLElement} [container]
     * @param {{solo?: boolean, stage?: boolean, mine?: Object<number, {optionId: *, label: string}>, tone?: string}} [options]
     *   solo: partida en solitario · stage: panel para proyector (presentador y TV) · mine: voto del
     *   jugador por número de paso (móvil: id y texto de la opción) · tone: calm o celebrate (por defecto, el del juego)
     * @returns {HTMLElement}
     */
    function render(summary, container, options) {
        var existing = document.getElementById(SUMMARY_ID);
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        var data = summary || {};
        var settings = options || {};
        var steps = data.steps || [];
        var box = element('section', boxClass(steps, data, settings, container));
        box.id = SUMMARY_ID;
        var heading = settings.solo ? tr('summary_title_solo', 'Tu camino') : tr('summary_title', 'Vuestro camino');
        box.appendChild(element('h2', 'xds-summary__heading', heading));
        appendText(box, 'xds-summary__game', data.title);
        var list = element('ol', 'xds-summary__list');
        for (var i = 0; i < steps.length; i++) list.appendChild(summaryItem(steps[i], i, i === steps.length - 1, settings));
        box.appendChild(list);
        (container || document.body).appendChild(box);
        return box;
    }

    var api = { render: render };
    root.XiroDecisionSummary = api;
    if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
