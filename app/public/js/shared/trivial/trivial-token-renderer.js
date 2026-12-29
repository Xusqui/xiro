/**
 * trivial-token-renderer.js
 * Renderiza y anima los tokens de jugadores/equipos sobre el SVG del tablero.
 * Requiere: trivial-board-geometry.js cargado antes.
 * Sin sintaxis de módulos. Compatible Chrome 40+.
 * Namespace: window.TrivialShared
 */
window.TrivialShared = window.TrivialShared || {};

(function (ns) {
    'use strict';

    // ViewBox is "-22 -22 444 444". Using transform-box:view-box + percentage
    // translate means the browser handles all scaling automatically:
    //   translate(x/444*100%, y/444*100%) shifts from the element's natural
    //   SVG origin (user 0,0 = CSS 22/444*W from top-left) by x/444*W,
    //   landing at (22+x)/444*W CSS pixels from SVG origin. No DOM query needed.
    function toVBPct(coord) {
        return ((coord / 444) * 100).toFixed(3) + '%';
    }

    function animateBounce(inner) {
        if (!inner) return;
        var cls = inner.className.baseVal || '';
        inner.className.baseVal = cls.replace(' trivial-bounce', '');
        void inner.getBoundingClientRect();
        inner.className.baseVal += ' trivial-bounce';
    }

    function getTokenColorStyle(colorStr) {
        if (!colorStr) {
            return { bg: '#ffffff', stroke: '#1e293b', text: '#1e293b' };
        }
        var colorMap = {
            red: '#ef4444',
            blue: '#3b82f6',
            green: '#22c55e',
            yellow: '#eab308',
            purple: '#a855f7',
            pink: '#ec4899',
            orange: '#f97316',
            cyan: '#06b6d4',
            lime: '#84cc16',
            brown: '#a0703f'
        };
        var hex = colorMap[colorStr.toLowerCase()] || colorStr;
        hex = hex.replace('#', '');
        if (hex.length === 3) {
            hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
        }
        var r = parseInt(hex.substr(0, 2), 16);
        var g = parseInt(hex.substr(2, 2), 16);
        var b = parseInt(hex.substr(4, 2), 16);
        if (isNaN(r) || isNaN(g) || isNaN(b)) {
            return { bg: '#ffffff', stroke: '#1e293b', text: '#1e293b' };
        }

        // Blend 97% white and 3% base color to get a very pale tint background (almost white)
        var bgR = Math.round(255 * 0.97 + r * 0.03);
        var bgG = Math.round(255 * 0.97 + g * 0.03);
        var bgB = Math.round(255 * 0.97 + b * 0.03);

        var bgHex =
            '#' +
            ('0' + bgR.toString(16)).slice(-2) +
            ('0' + bgG.toString(16)).slice(-2) +
            ('0' + bgB.toString(16)).slice(-2);

        // Use the base color for stroke and text, but darken it if it's too light/bright (like yellow or lime)
        var brightness = (r * 299 + g * 587 + b * 114) / 1000;
        var strokeColor = '#' + hex;
        var textColor = '#' + hex;

        if (brightness > 165) {
            // Darken by 35% to make sure it is clearly visible on a pale background
            var darkR = Math.max(0, Math.round(r * 0.65));
            var darkG = Math.max(0, Math.round(g * 0.65));
            var darkB = Math.max(0, Math.round(b * 0.65));
            var darkHex =
                '#' +
                ('0' + darkR.toString(16)).slice(-2) +
                ('0' + darkG.toString(16)).slice(-2) +
                ('0' + darkB.toString(16)).slice(-2);
            strokeColor = darkHex;
            textColor = darkHex;
        }

        return {
            bg: bgHex,
            stroke: strokeColor,
            text: textColor
        };
    }

    function createTokenEl(token) {
        var safeId = token.safeId;
        var x = token.x;
        var y = token.y;
        var isActive = token.isActive;
        var color = token.color;
        var label = token.label;
        var fontSize = token.fontSize;
        var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.id = safeId;
        g.style.setProperty('transform-box', 'view-box');
        g.style.transform = 'translate(' + toVBPct(x) + ', ' + toVBPct(y) + ')';

        var style = getTokenColorStyle(color);
        console.log('createTokenEl:', { safeId: safeId, color: color, label: label, fontSize: fontSize, style: style });

        // Build SVG elements programmatically rather than innerHTML to ensure full compatibility with older Smart TV browser engines
        var ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        ring.setAttribute('class', 'trivial-active-ring');
        ring.setAttribute('r', '15');
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', '#FFD700');
        ring.setAttribute('stroke-width', '2.5');
        ring.setAttribute('visibility', isActive ? 'visible' : 'hidden');

        var anim1 = document.createElementNS('http://www.w3.org/2000/svg', 'animate');
        anim1.setAttribute('attributeName', 'r');
        anim1.setAttribute('values', '15;19;15');
        anim1.setAttribute('dur', '1.6s');
        anim1.setAttribute('repeatCount', 'indefinite');
        anim1.setAttribute('calcMode', 'spline');
        anim1.setAttribute('keySplines', '0.4 0 0.6 1;0.4 0 0.6 1');
        ring.appendChild(anim1);

        var anim2 = document.createElementNS('http://www.w3.org/2000/svg', 'animate');
        anim2.setAttribute('attributeName', 'stroke-opacity');
        anim2.setAttribute('values', '0.9;0.1;0.9');
        anim2.setAttribute('dur', '1.6s');
        anim2.setAttribute('repeatCount', 'indefinite');
        anim2.setAttribute('calcMode', 'spline');
        anim2.setAttribute('keySplines', '0.4 0 0.6 1;0.4 0 0.6 1');
        ring.appendChild(anim2);

        g.appendChild(ring);

        var inner = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        inner.setAttribute('class', 'trivial-inner');

        var circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('class', 'team-color-circle');
        circle.setAttribute('r', '11');
        circle.setAttribute('fill', style.bg);
        circle.setAttribute('stroke', style.stroke);
        circle.setAttribute('stroke-width', '2.5');
        inner.appendChild(circle);

        var text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', '0');
        text.setAttribute('y', '3.5');
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('font-size', fontSize);
        text.setAttribute('fill', style.text);
        text.setAttribute('font-weight', '900');
        text.setAttribute('font-family', 'sans-serif');
        text.textContent = label;
        inner.appendChild(text);

        g.appendChild(inner);
        return g;
    }

    function removeStale(layer, seen) {
        var tokens = layer.querySelectorAll('[id^="token-"]');
        for (var i = 0; i < tokens.length; i++) {
            if (!seen[tokens[i].id]) tokens[i].parentNode.removeChild(tokens[i]);
        }
    }

    // Paleta de colores para fichas individuales (por índice en turnOrder)
    var PLAYER_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#06b6d4', '#ec4899'];

    /** Dos iniciales (de las dos primeras palabras, o las dos primeras letras); '?' si no hay. */
    function tokenInitials(name) {
        var parts = name.trim().split(/[\s\-_.]+/);
        var initials;
        if (parts.length >= 2 && parts[0].length > 0 && parts[1].length > 0) {
            initials = (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        } else {
            initials = name.replace(/\s+/g, '').slice(0, 2).toUpperCase();
        }
        return initials || '?';
    }

    function refreshTokenAppearance(g, token) {
        var ring = g.querySelector('.trivial-active-ring');
        if (ring) ring.setAttribute('visibility', token.isActive ? 'visible' : 'hidden');

        var circle = g.querySelector('.team-color-circle');
        var text = g.querySelector('text');
        var style = getTokenColorStyle(token.color);

        if (circle) {
            circle.setAttribute('fill', style.bg);
            circle.setAttribute('stroke', style.stroke);
            circle.setAttribute('stroke-width', '2.5');
        }
        if (text) {
            text.textContent = token.label;
            text.setAttribute('x', '0');
            text.setAttribute('y', '3.5');
            text.setAttribute('text-anchor', 'middle');
            text.setAttribute('fill', style.text);
            text.setAttribute('font-size', token.fontSize);
        }
    }

    function moveToken(g, x, y) {
        var newT = 'translate(' + toVBPct(x) + ', ' + toVBPct(y) + ')';
        if (g.style.transform === newT) return;
        g.style.transform = newT;
        var inner = g.querySelector('.trivial-inner');
        if (inner) {
            setTimeout(
                (function (inn) {
                    return function () {
                        animateBounce(inn);
                    };
                })(inner),
                560
            );
        }
    }

    /** Crea la ficha si no existe; si existe, actualiza aspecto y posición (con rebote). */
    function upsertToken(layer, token) {
        var g = layer.querySelector('#' + token.safeId);
        if (!g) {
            g = createTokenEl(token);
            layer.appendChild(g);
            (function (el) {
                window.requestAnimationFrame(function () {
                    el.setAttribute('class', 'trivial-token');
                });
            })(g);
            return;
        }
        refreshTokenAppearance(g, token);
        moveToken(g, token.x, token.y);
    }

    /** Capa de fichas y tamaño del tablero, o null si el tablero no está pintado. */
    function boardTokenLayer() {
        var container = document.getElementById('trivial-board-svg');
        if (!container || !container._boardN) return null;
        var layer = document.getElementById('board-tokens');
        return layer ? { N: container._boardN, layer: layer } : null;
    }

    ns.updateBoardTokens = function (players, categories, M, currentTurnNick, turnOrder) {
        var board = boardTokenLayer();
        if (!board) return;

        var seen = {};
        turnOrder = turnOrder || [];
        var nickList = Object.keys(players);

        for (var nick in players) {
            var p = players[nick];
            if (!p) continue;
            var xy = ns.posToXY(p.position || 'center', board.N, M);
            var safeId = 'token-' + nick.replace(/[^a-zA-Z0-9]/g, '_');
            seen[safeId] = true;
            var isActive = nick === currentTurnNick;

            var orderIdx = turnOrder.indexOf(nick);
            var colorIdx = orderIdx >= 0 ? orderIdx : nickList.indexOf(nick);
            var color = PLAYER_COLORS[colorIdx % PLAYER_COLORS.length];

            var initials = tokenInitials(nick);
            var fontSize = initials.length > 1 ? '7.5' : '9.5';

            console.log('Token Render (player):', {
                nick: nick,
                initials: initials,
                fontSize: fontSize,
                safeId: safeId,
                isActive: isActive
            });
            upsertToken(board.layer, {
                safeId: safeId,
                x: xy.x,
                y: xy.y,
                isActive: isActive,
                color: color,
                label: initials,
                fontSize: fontSize
            });
        }
        removeStale(board.layer, seen);
    };

    /** Casilla del equipo: la del primer miembro presente en players, o el centro. */
    function teamPosition(team, players) {
        if (team.players && players) {
            for (var j = 0; j < team.players.length; j++) {
                var member = players[team.players[j]];
                if (member) return member.position || 'center';
            }
        }
        return 'center';
    }

    ns.updateBoardTokensTeam = function (players, teamConfig, M, currentTurn, _turnOrder) {
        var board = boardTokenLayer();
        if (!board) return;

        var teams = teamConfig && teamConfig.teams ? teamConfig.teams : [];
        var seen = {};

        for (var i = 0; i < teams.length; i++) {
            var team = teams[i];
            // Equipo «Oyente»: no tira el dado, no tiene ficha (removeStale quita la que hubiera)
            if (team.isListener === true) continue;
            var teamName = team.name;
            var color = team.color || '#888';
            var safeId = 'token-' + teamName.replace(/[^a-zA-Z0-9]/g, '_');
            seen[safeId] = true;

            var xy = ns.posToXY(teamPosition(team, players), board.N, M);
            var isActive = teamName === currentTurn;

            var teamInitials = tokenInitials(teamName);
            var label = teamInitials;
            var fontSize = label.length > 1 ? '7.5' : '9.5';
            console.log('Token Render (team):', {
                teamName: teamName,
                initials: teamInitials,
                label: label,
                fontSize: fontSize,
                safeId: safeId,
                isActive: isActive
            });

            upsertToken(board.layer, {
                safeId: safeId,
                x: xy.x,
                y: xy.y,
                isActive: isActive,
                color: color,
                label: label,
                fontSize: fontSize
            });
        }
        removeStale(board.layer, seen);
    };
})(window.TrivialShared);
