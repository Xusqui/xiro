/* eslint-disable no-var -- ES5 a propósito: tv.html debe funcionar en WebOS 3.5 */
/**
 * @fileoverview Vista compartida de los juegos con decisiones (presentador, mando, TV y jugador):
 * «Paso N», el aviso de lo que decidió la votación (con los botones del presentador cuando le toca
 * elegir) y el resumen del camino al final. Todo el texto entra con textContent, nunca como HTML: las
 * opciones las escribe quien crea el juego. ES5 puro porque también lo carga tv.html.
 */
(function (root) {
    'use strict';

    var BADGE_ID = 'decision-step-badge';
    var PANEL_ID = 'decision-step-panel';
    var SUMMARY_ID = 'decision-path-summary';
    var ROUND_TEXT = { runoff: ['round_runoff', 'Desempate'], repeat: ['round_repeat', 'Repetición'] };
    // Juego con decisiones en pantalla: la columna de puntos se oculta (estos juegos no dan puntos)
    var DECISION_GAME_CLASS = 'xds-decision-game';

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

    function removeById(id) {
        var node = document.getElementById(id);
        if (node && node.parentNode) node.parentNode.removeChild(node);
    }

    function element(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function stepLabel(info) {
        var label = tr('step', 'Paso {n}', { n: info.number });
        var round = ROUND_TEXT[info.round];
        return round ? label + ' · ' + tr(round[0], round[1]) : label;
    }

    /** Pone o quita la marca de juego con decisiones en body (className: tv.html no tiene classList fiable). */
    function markDecisionGame(isDecisionGame) {
        var classes = (document.body.className || '').split(/\s+/);
        var kept = [];
        for (var i = 0; i < classes.length; i++) {
            if (classes[i] && classes[i] !== DECISION_GAME_CLASS) kept.push(classes[i]);
        }
        if (isDecisionGame) kept.push(DECISION_GAME_CLASS);
        document.body.className = kept.join(' ');
    }

    /** Muestra «Paso N» (y la ronda); sin datos de paso (juego lineal) lo quita. */
    function showStep(info) {
        if (!info || !info.number) {
            removeById(BADGE_ID);
            markDecisionGame(false);
            return;
        }
        markDecisionGame(true);
        var badge = document.getElementById(BADGE_ID);
        if (!badge) {
            badge = element('div', 'xds-badge');
            badge.id = BADGE_ID;
            document.body.appendChild(badge);
        }
        badge.textContent = stepLabel(info);
    }

    function quoted(labels, index) {
        return '«' + (labels[index] !== undefined ? labels[index] : String(index + 1)) + '»';
    }

    function joinOptions(labels, indexes) {
        var parts = [];
        for (var i = 0; i < indexes.length; i++) parts.push(quoted(labels, indexes[i]));
        if (parts.length < 2) return parts.join('');
        return parts.slice(0, -1).join(', ') + ' ' + tr('and', 'y') + ' ' + parts[parts.length - 1];
    }

    function decisionText(decision, labels, canChoose) {
        if (decision.kind === 'winner') return tr('winner', 'Gana {option}', { option: quoted(labels, decision.option) });
        if (decision.kind === 'runoff') {
            return tr('runoff', 'Empate entre {options}: habrá segunda votación', {
                options: joinOptions(labels, decision.options || [])
            });
        }
        if (decision.kind === 'repeat') return tr('repeat', 'Nadie ha votado: se repite la votación');
        if (decision.kind === 'advance' && decision.reason === 'no-votes') {
            return tr('advance_no_votes', 'Nadie ha votado, pero todas llevan al mismo sitio');
        }
        if (decision.kind === 'advance') return tr('advance_tie', 'Empate, pero todas llevan al mismo sitio');
        if (isChosen(decision)) return tr('manual_chosen', 'El presentador eligió {option}', { option: quoted(labels, decision.chosen) });
        if (canChoose) return tr('manual_choose', 'Sigue sin decidirse: elige tú el camino');
        return tr('manual_waiting', 'El presentador está eligiendo el camino');
    }

    /** Empate que el presentador ya resolvió (revisión): se muestra lo elegido, sin botones. */
    function isChosen(decision) {
        return decision.kind === 'manual' && typeof decision.chosen === 'number' && decision.chosen % 1 === 0;
    }

    function chooseOnce(buttons, option, onChoose) {
        return function () {
            if (buttons[0].disabled) return;
            for (var i = 0; i < buttons.length; i++) buttons[i].disabled = true;
            onChoose(option);
        };
    }

    function appendChoices(panel, decision, labels, onChoose) {
        var options = decision.options || [];
        var box = element('div', 'xds-panel__choices');
        var buttons = [];
        for (var i = 0; i < options.length; i++) {
            var button = element('button', 'xds-panel__choice xds-panel__choice--' + (options[i] % 6), labels[options[i]]);
            button.type = 'button';
            buttons.push(button);
            box.appendChild(button);
        }
        for (var j = 0; j < buttons.length; j++) buttons[j].onclick = chooseOnce(buttons, options[j], onChoose);
        panel.appendChild(box);
    }

    /**
     * Aviso de lo que decidió la votación. Con onChoose y decisión «manual», un botón por opción
     * permitida que elige una sola vez (índice original). Sin decisión, quita el aviso.
     * @param {?Object} decision - Decisión del servidor
     * @param {{labels?: string[], onChoose?: Function}} [options]
     */
    function showDecision(decision, options) {
        removeById(PANEL_ID);
        if (!decision || !decision.kind) return;
        var settings = options || {};
        var labels = settings.labels || [];
        var canChoose = decision.kind === 'manual' && !isChosen(decision) && typeof settings.onChoose === 'function';
        var panel = element('div', 'xds-panel xds-panel--' + decision.kind);
        panel.id = PANEL_ID;
        panel.setAttribute('role', 'status');
        panel.appendChild(element('p', 'xds-panel__text', decisionText(decision, labels, canChoose)));
        if (canChoose) appendChoices(panel, decision, labels, settings.onChoose);
        document.body.appendChild(panel);
    }

    function hideDecision() {
        removeById(PANEL_ID);
    }

    /**
     * Móvil y solitario: aviso al empezar una segunda votación o una repetición; en una ronda normal lo quita.
     * @param {string} round - first, runoff o repeat
     * @param {{solo?: boolean}} [options] - solo: partida en solitario (texto para un jugador)
     */
    function showRoundNotice(round, options) {
        removeById(PANEL_ID);
        var isSolo = Boolean(options && options.solo);
        var texts = {
            runoff: ['player_runoff', 'Segunda votación: solo entre las empatadas'],
            repeat: isSolo ? ['solo_repeat', 'No has votado: vota otra vez'] : ['player_repeat', 'Nadie ha votado: votad otra vez']
        };
        if (!texts[round]) return;
        var panel = element('div', 'xds-panel xds-panel--notice');
        panel.id = PANEL_ID;
        panel.setAttribute('role', 'status');
        panel.appendChild(element('p', 'xds-panel__text', tr(texts[round][0], texts[round][1])));
        document.body.appendChild(panel);
    }

    /** El servidor ha rechazado avanzar porque falta elegir: resalta el aviso. */
    function notifyPending() {
        var panel = document.getElementById(PANEL_ID);
        if (panel && panel.className.indexOf('xds-panel--attention') === -1) panel.className += ' xds-panel--attention';
    }

    /** La elección no pudo confirmarse. Solo se habilitan los botones del aviso actual. */
    function retryChoice() {
        var panel = document.getElementById(PANEL_ID);
        if (!panel) return;
        var buttons = panel.querySelectorAll('.xds-panel__choice');
        if (!buttons.length) return;
        for (var i = 0; i < buttons.length; i++) buttons[i].disabled = false;
        notifyPending();
    }

    /** Qué hace el botón «Siguiente» tras esta decisión: runoff, repeat, choose o next. */
    function nextAction(decision) {
        var kind = decision && decision.kind;
        if (kind === 'runoff' || kind === 'repeat') return kind;
        return kind === 'manual' && !isChosen(decision) ? 'choose' : 'next';
    }

    /** Texto del botón «Siguiente» según la decisión (null = el texto de siempre). */
    function nextLabel(decision) {
        var action = nextAction(decision);
        if (action === 'runoff') return tr('next_runoff', 'Desempatar');
        if (action === 'repeat') return tr('next_repeat', 'Repetir votación');
        return null;
    }

    /**
     * Resumen del camino (en lugar del podio): dentro del contenedor dado o, sin él, a pantalla completa.
     * Lo pinta core/decision-summary-view.js; ver allí las opciones (solo, stage, mine, tone).
     * @param {{steps: Array<Object>, title?: string, tone?: string}} summary
     * @param {HTMLElement} [container]
     * @param {Object} [options]
     * @returns {?HTMLElement}
     */
    function showSummary(summary, container, options) {
        // core/decision-summary-view.js se carga antes que este script en cada página
        var view = root.XiroDecisionSummary;
        return view ? view.render(summary, container, options) : null;
    }

    function clear() {
        removeById(BADGE_ID);
        removeById(PANEL_ID);
        removeById(SUMMARY_ID);
    }

    var api = {
        showStep: showStep,
        showDecision: showDecision,
        hideDecision: hideDecision,
        showRoundNotice: showRoundNotice,
        notifyPending: notifyPending,
        retryChoice: retryChoice,
        nextAction: nextAction,
        nextLabel: nextLabel,
        showSummary: showSummary,
        clear: clear
    };
    root.XiroDecisionStep = api;
    if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
