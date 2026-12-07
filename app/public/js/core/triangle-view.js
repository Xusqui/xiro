/**
 * @fileoverview Dibujo compartido de «El Triángulo» (opción Áreas): el mando del móvil, el
 * escenario de la pantalla grande y la tabla «tú / real».
 *
 * ES5 a propósito (webOS 3.5): nada de =>, plantillas, ?., ?? ni spread.
 * Expone window.XiroTriangleView y module.exports (Node/Jest).
 */
(function (root) {
    'use strict';

    // En el navegador, el global de triangle-recipe.js; en Node (tests), el módulo
    var T = root.XiroTriangle || (typeof module !== 'undefined' && module.require ? module.require('./triangle-recipe') : null);
    var Label = root.XiroTriangleLabel || (typeof module !== 'undefined' && module.require ? module.require('./triangle-label') : null);
    var COL = ['#3b82f6', '#d97706', '#db2777'];
    var escapeHtml = Label.escapeHtml;

    /**
     * Coordenadas de un triángulo: vértices y funciones para convertir entre coordenadas
     * @param {number} x - coordenada x del vértice superior
     * @param {number} y - coordenada y del vértice superior
     * @param {number} side - longitud del lado
     * @returns {{v: Array, at: Function, to: Function}}
     */
    function triGeom(x, y, side) {
        var h = side * 0.866;
        return {
            v: [[x + side / 2, y], [x, y + h], [x + side, y + h]],
            at: function (m) {
                var p = T.mixToPoint(m);
                return [x + p.x * side, y + p.y * h];
            },
            to: function (px, py) {
                return T.pointToMix({ x: (px - x) / side, y: (py - y) / h });
            }
        };
    }

    /**
     * SVG del mando del móvil
     * @param {Object} options
     * @param {Array<string>} options.labels - Nombres de los ingredientes
     * @param {Array<number>|null} options.mix - Reparto actual o null si no hay todavía
     * @param {string} [options.hint] - Texto del hint (por defecto 'Toca dentro')
     * @returns {string}
     */
    function padSvg(options) {
        var labels = options.labels;
        var mix = options.mix;
        var hint = options.hint || 'Toca dentro';
        var g = triGeom(30, 70, 300);
        var html = '<svg class="tri-pad" viewBox="0 0 360 400" aria-hidden="true">';
        var shape;
        if (mix) {
            var p = g.at(mix);
            shape = '';
            for (var i = 0; i < 3; i++) {
                var j = (i + 1) % 3;
                var k = (i + 2) % 3;
                shape += '<polygon class="tri-area" points="' + [p, g.v[j], g.v[k]].join(' ') + '" fill="' + COL[i] + '"/>';
            }
            shape += '<polygon class="tri-outline" points="' + g.v.join(' ') + '" fill="none" stroke="#fff" stroke-width="3"/>';
            shape += '<circle class="tri-handle" cx="' + p[0] + '" cy="' + p[1] + '" r="17" fill="#fff" stroke="#0f172a" stroke-width="5"/>';
        } else {
            shape = '<polygon class="tri-outline" points="' + g.v.join(' ') + '" fill="rgba(255,255,255,.08)" stroke="#fff" stroke-width="3" stroke-dasharray="10 8"/>';
            shape += '<text x="180" y="250" font-size="20" text-anchor="middle" fill="#fff">' + escapeHtml(hint) + '</text>';
        }
        html += shape;
        for (i = 0; i < 3; i++) {
            html += Label.padLabelSvg({ index: i, text: labels[i], value: mix ? mix[i] + ' %' : '?', color: COL[i] });
        }
        html += '</svg>';
        return html;
    }

    /**
     * Convierte coordenadas del cliente a un reparto
     * @param {{left: number, top: number, width: number, height: number}} rect - Caja del SVG
     * @param {number} clientX
     * @param {number} clientY
     * @returns {Array<number>|null}
     */
    function mixFromClient(rect, clientX, clientY) {
        if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
        var scale = Math.min(rect.width / 360, rect.height / 400);
        var vx = (clientX - rect.left - (rect.width - 360 * scale) / 2) / scale;
        var vy = (clientY - rect.top - (rect.height - 400 * scale) / 2) / scale;
        var g = triGeom(30, 70, 300);
        return g.to(vx, vy);
    }

    /**
     * Mueve un reparto con las flechas
     * @param {Array<number>|null} mix - Reparto actual o null para empezar desde [34,33,33]
     * @param {string} keyName - Nombre de la tecla pulsada
     * @returns {Array<number>|null}
     */
    function nudge(mix, keyName) {
        var deltas = {
            ArrowUp: [2, -1, -1],
            ArrowDown: [-2, 1, 1],
            ArrowLeft: [0, 2, -2],
            ArrowRight: [0, -2, 2]
        };
        var delta = deltas[keyName];
        if (!delta) return null;
        var from = mix || [34, 33, 33];
        return T.fromWeights(from.map(function (value, i) {
            return Math.max(0, value + delta[i]);
        }));
    }

    function starPoints(center, radius) {
        var points = [];
        for (var i = 0; i < 10; i++) {
            var angle = -Math.PI / 2 + i * Math.PI / 5;
            var length = i % 2 ? radius * 0.45 : radius;
            points.push((center[0] + length * Math.cos(angle)) + ',' + (center[1] + length * Math.sin(angle)));
        }
        return points.join(' ');
    }

    /**
     * SVG del escenario de la pantalla grande
     * @param {Object} options
     * @param {Array<string>} options.labels - Nombres de los ingredientes
     * @param {Object} [options.reveal] - Datos revelados o null para no mostrar nada
     * @param {Object} [options.texts] - Textos traducidos (room, real)
     * @param {boolean} [options.centered] - Sin datos revelados, encuadra solo el triángulo
     * @returns {string}
     */
    function stageSvg(options) {
        var labels = options.labels;
        var reveal = options.reveal;
        var texts = options.texts || {};
        var g = triGeom(150, 130, 720);
        var viewBox = options.centered && !reveal ? '0 40 1020 860' : '0 0 1600 900';
        var html = '<svg class="tri-stage" viewBox="' + viewBox + '">';
        html += '<polygon points="' + g.v.join(' ') + '" fill="rgba(255,255,255,.06)" stroke="#fff" stroke-width="4"/>';
        for (var i = 0; i < 3; i++) {
            html += Label.vertexLabelSvg(i, labels[i]);
        }

        if (reveal) {
            // Puntos de los repartos
            for (i = 0; i < reveal.mixes.length; i++) {
                var mix = reveal.mixes[i];
                var p = g.at(mix.mix);
                var r = Math.min(34, 13 * Math.sqrt(mix.count));
                html += '<circle class="tri-dot" cx="' + p[0] + '" cy="' + p[1] + '" r="' + r.toFixed(1) + '" fill="#e9d5e8" fill-opacity="0.8"/>';
            }

            // Punto medio
            if (reveal.average) {
                p = g.at(reveal.average);
                html += '<circle class="tri-average" cx="' + p[0] + '" cy="' + p[1] + '" r="36" fill="none" stroke="#fff" stroke-width="10"/>';
            }

            // Punto real
            if (reveal.parts) {
                p = g.at(reveal.parts);
                html += '<polygon class="tri-truth" points="' + starPoints(p, 46) + '" fill="#fbbf24" stroke="#fff" stroke-width="5"/>';
            }

            // Textos de sala y real
            if (reveal.average) {
                html += '<text x="1370" y="200" font-size="40" text-anchor="middle" fill="#e9d5e8">' + escapeHtml(texts.room || 'Sala') + '</text>';
            }
            if (reveal.parts) {
                html += '<text x="1510" y="200" font-size="40" text-anchor="middle" fill="#fbbf24">' + escapeHtml(texts.real || 'Real') + '</text>';
            }

            // Números de los ingredientes
            for (i = 0; i < 3; i++) {
                var y = 320 + i * 130;
                html += '<circle cx="1000" cy="' + (y - 46 / 3) + '" r="' + (46 * 0.4) + '" fill="' + COL[i] + '"/>';
                var name = Label.fitted(labels[i], { maxWidth: 260, size: 46, minSize: 24, twoLineSize: 34 });
                var rows = name.lines.length > 1 ? [y - 20, y + 18] : [y];
                html += Label.labelSvg(name, { x: 1046, rows: rows, anchor: 'start', fill: '#fff' });
                if (reveal.average) {
                    html += '<text x="1370" y="' + y + '" font-size="60" text-anchor="middle" fill="#e9d5e8">' + reveal.average[i] + '</text>';
                }
                if (reveal.parts) {
                    html += '<text x="1510" y="' + y + '" font-size="72" text-anchor="middle" fill="#fbbf24">' + reveal.parts[i] + '</text>';
                }
            }

            // Fuente
            if (reveal.source) {
                // Bajo la leyenda: al pie chocaba con los nombres de dos líneas
                var source = Label.fitted(reveal.source, { maxWidth: 560, size: 32, minSize: 22 });
                html += Label.labelSvg(source, { x: 1290, rows: [720, 762], anchor: 'middle', fill: '#fff' });
            }
        }
        html += '</svg>';
        return html;
    }

    /**
     * Tabla del jugador
     * @param {Object} options
     * @param {Array<string>} options.labels - Nombres de los ingredientes
     * @param {Array<number>|null} [options.mine] - Reparto del jugador o null
     * @param {Array<number>|null} [options.parts] - Reparto real o null
     * @param {string} options.youText - Texto de la columna "tú"
     * @param {string} options.realText - Texto de la columna "real"
     * @returns {string}
     */
    function tableHtml(options) {
        var labels = options.labels;
        var mine = options.mine;
        var parts = options.parts;
        var youText = options.youText;
        var realText = options.realText;
        var html = '<table class="tri-table"><tr><th></th>';
        if (mine) html += '<th>' + escapeHtml(youText) + '</th>';
        if (parts) html += '<th>' + escapeHtml(realText) + '</th>';
        html += '</tr>';
        for (var i = 0; i < 3; i++) {
            html += '<tr><td><span class="tri-dot-key" style="background:' + COL[i] + '"></span> ' + escapeHtml(labels[i]) + '</td>';
            if (mine) html += '<td>' + mine[i] + ' %</td>';
            if (parts) html += '<td class="tri-real">' + parts[i] + ' %</td>';
            html += '</tr>';
        }
        html += '</table>';
        return html;
    }

    /**
     * Mando táctil y de teclado sobre un contenedor que no cambia (así conserva el foco).
     * @param {Element} element - Contenedor del mando
     * @param {{labels: Array<string>, hint: (string|undefined), onMix: function(Array<number>)}} options
     */
    function attachPad(element, options) {
        var current = null;
        var touching = false;
        function draw() {
            element.innerHTML = padSvg({ labels: options.labels, mix: current, hint: options.hint });
        }
        function apply(mix) {
            if (!mix) return;
            current = mix;
            draw();
            options.onMix(mix);
        }
        function fromEvent(event) {
            apply(mixFromClient(element.getBoundingClientRect(), event.clientX, event.clientY));
        }
        function release() {
            touching = false;
        }
        element.addEventListener('pointerdown', function (event) {
            touching = true;
            if (element.setPointerCapture) element.setPointerCapture(event.pointerId);
            fromEvent(event);
        });
        element.addEventListener('pointermove', function (event) {
            if (touching) fromEvent(event);
        });
        element.addEventListener('pointerup', release);
        element.addEventListener('pointercancel', release);
        element.addEventListener('keydown', function (event) {
            var next = nudge(current, event.key);
            if (!next) return;
            event.preventDefault();
            apply(next);
        });
        draw();
    }

    var api = {
        padSvg: padSvg,
        attachPad: attachPad,
        mixFromClient: mixFromClient,
        nudge: nudge,
        stageSvg: stageSvg,
        tableHtml: tableHtml
    };

    root.XiroTriangleView = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
