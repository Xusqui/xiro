window.TVApp = window.TVApp || {};
window.TVApp.TrvLayout = (function () {
    'use strict';

    var getEl = window.TVApp.Utils.getEl;
    var clearCache = window.TVApp.Utils.clearCache;
    var escapeHtml = window.TVApp.Utils.escapeHtml;

    function buildTrivialLayout() {
        var html = '<div style="display:flex;flex-direction:column;height:100%;width:100%;overflow:hidden">';

        // Status bar
        html += '<div id="trv-status" style="flex-shrink:0;background:rgba(15,23,42,0.92);border-radius:12px;';
        html += 'padding:8px 16px;display:flex;align-items:center;justify-content:center;text-align:center">';
        html += '<div id="trv-turn" style="color:#fbbf24;font-size:1.4rem;font-weight:900;letter-spacing:.5px"></div>';
        html += '<div id="trv-phase" style="color:#94a3b8;font-size:1rem;padding-left:12px"></div>';
        html += '</div>';

        // Main content row
        html += '<div style="flex:1;min-height:0;display:flex;align-items:stretch;margin-top:10px">';

        // Panel Izquierdo: Leyenda de Bancos (Categorías)
        html +=
            '<div id="trv-category-legend" style="width:230px;flex-shrink:0;display:flex;flex-direction:column;padding:14px;background:rgba(15,23,42,0.6);border-radius:10px;overflow-y:auto;margin-right:12px"></div>';

        // Panel Central: Tablero SVG (con el ancho que antes ocupaba el panel
        // de jugadores, que ahora va en la columna lateral)
        html +=
            '<div style="flex:1;display:flex;align-items:center;justify-content:center;position:relative;min-width:0">';
        html +=
            '<div id="trivial-board-svg" style="height:100%;width:100%;max-width:calc(100vh - 120px);aspect-ratio:1/1;position:relative;display:flex;align-items:center;justify-content:center"></div>';
        html += '</div>';
        html += '</div>'; // End Main Row

        html += '</div>'; // End Outer Flex

        getEl('main-container').innerHTML = _tHtml(html);
        clearCache();
        ensureSidebarStandings();
    }

    /**
     * Clasificación del Trivial en la columna lateral (#sidebar), en lugar de
     * la lista de jugadores con puntos (que en el Trivial no cuentan). Se marca
     * con una clase (.trv-active) porque los navegadores de TV no tienen :has().
     */
    function ensureSidebarStandings() {
        var sidebar = document.getElementById('sidebar');
        if (!sidebar) return;
        if (!document.getElementById('trv-player-scores')) {
            var panel = document.createElement('div');
            panel.id = 'trv-player-scores';
            panel.className = 'trv-standings';
            sidebar.appendChild(panel);
        }
        if ((' ' + sidebar.className + ' ').indexOf(' trv-active ') === -1) {
            sidebar.className += ' trv-active';
        }
    }

    /** Al terminar el Trivial vuelve la lista normal de jugadores. */
    function removeSidebarStandings() {
        var panel = document.getElementById('trv-player-scores');
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        var sidebar = document.getElementById('sidebar');
        if (sidebar) sidebar.className = sidebar.className.replace(/\s*\btrv-active\b/g, '');
        clearCache();
    }

    function buildCategoryLegend(state) {
        var el = getEl('trv-category-legend');
        if (!el || !state || !state.categories || !state.categories.length) return;

        var html =
            '<div style="font-size:18px;color:#94a3b8;font-weight:700;text-transform:uppercase;letter-spacing:.6px;padding:2px 4px 4px">BANCOS</div>';

        for (var i = 0; i < state.categories.length; i++) {
            var c = state.categories[i];
            var col = c.color || '#888';
            var name = c.bank_name || c.category_name || 'Desconocido';

            html +=
                '<div style="display:flex;align-items:center;padding:12px 14px;background:rgba(30,41,59,0.85);border-radius:8px;margin-bottom:14px">';
            html +=
                '<span style="width:18px;height:18px;border-radius:50%;flex-shrink:0;background:' +
                col +
                ';box-shadow:0 0 8px ' +
                col +
                ';margin-right:14px"></span>';
            html +=
                '<span style="font-size:18px;color:#fff;font-weight:700;line-height:1.2;word-break:break-word">' +
                escapeHtml(name) +
                '</span></div>';
        }
        el.innerHTML = _tHtml(html);
    }

    /** Fichas (quesitos) conseguidas: una bolita por categoría, apagada si no se tiene. */
    function wedgesHtml(tokens, categories) {
        var html = '';
        for (var w = 0; w < tokens.length; w++) {
            var filled = tokens[w];
            var col = categories[w] ? categories[w].color : '#888';
            var op = filled ? 1 : 0.2;
            var sh = filled ? '0 0 6px 2px ' + col : 'none';
            var bdr = '1.5px solid rgba(255,255,255,' + (filled ? '0.9' : '0.2') + ')';
            html +=
                '<span style="display:inline-block;width:22px;height:22px;border-radius:50%;background:' +
                col +
                ';opacity:' +
                op +
                ';box-shadow:' +
                sh +
                ';border:' +
                bdr +
                ';margin:2px 3px"></span>';
        }
        return html;
    }

    /** Tarjeta de un jugador o equipo; resaltada si tiene el turno. */
    function scoreCardHtml(card) {
        var bg = card.active ? 'rgba(234,179,8,0.18)' : 'rgba(51,65,85,0.5)';
        var border = card.active ? 'rgba(234,179,8,0.5)' : 'transparent';
        var html =
            '<div data-trv-card="' +
            escapeHtml(card.name) +
            '" style="border-radius:10px;padding:10px 12px;background:' +
            bg +
            ';border:2px solid ' +
            border +
            ';margin-bottom:10px">';
        html += '<div style="display:flex;align-items:center;margin-bottom:8px">';
        // Equipo oyente: fuera del ránking, sin número de posición
        if (card.position !== null) {
            html +=
                '<span data-trv-position style="width:28px;height:28px;border-radius:50%;background:' +
                card.badgeBg +
                ';color:' +
                card.badgeColor +
                ';font-size:15px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;margin-right:8px">' +
                card.position +
                '</span>';
        }
        html +=
            '<span style="color:#fff;font-size:20px;font-weight:700;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0">' +
            escapeHtml(card.name) +
            '</span></div>';
        html += '<div style="display:flex;flex-wrap:wrap">' + card.wedges + '</div>';
        if (card.members)
            html +=
                '<div style="color:#94a3b8;font-size:14px;margin-top:6px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
                card.members +
                '</div>';
        return html + '</div>';
    }

    function isTeamGame(state, players) {
        if (state.teamMode) return true;
        for (var nick in players) {
            if (players[nick].teamName) return true;
        }
        return false;
    }

    /** Equipos de la partida; si el estado no trae teamConfig, se reconstruyen desde los jugadores. */
    function resolveTeams(state, players) {
        if (state.teamConfig && state.teamConfig.teams && state.teamConfig.teams.length) {
            return state.teamConfig.teams;
        }
        var teamMap = {};
        var teams = [];
        for (var nick in players) {
            var teamName = players[nick].teamName;
            if (!teamName) continue;
            if (!teamMap[teamName]) {
                teamMap[teamName] = { name: teamName, color: '#888', players: [] };
                teams.push(teamMap[teamName]);
            }
            teamMap[teamName].players.push(nick);
        }
        return teams;
    }

    /** Fichas del equipo; si no hay, las del primer jugador (forma antigua del estado). */
    function teamTokens(state, team, players) {
        var tokens = state.teamTokens && state.teamTokens[team.name] ? state.teamTokens[team.name] : [];
        if (tokens.length === 0 && team.players && team.players[0] && players[team.players[0]]) {
            return players[team.players[0]].token || [];
        }
        return tokens;
    }

    function teamCardHtml(state, players, categories, team, position) {
        return scoreCardHtml({
            active: team.name === state.currentTurn,
            badgeBg: team.color || '#888',
            badgeColor: '#fff',
            position: position,
            name: team.name,
            wedges: wedgesHtml(teamTokens(state, team, players), categories),
            members: (team.players || [])
                .map(function (member) {
                    return escapeHtml(member);
                })
                .join(', ')
        });
    }

    /** Apartado «Oyentes»: equipos que contestan, con sus insignias, pero fuera del ránking. */
    function listenerCardsHtml(state, players, categories, teams) {
        if (teams.length === 0) return '';
        var html =
            '<div data-trv-listeners style="margin-top:6px;padding-top:8px;border-top:2px solid rgba(255,255,255,0.2)">';
        html +=
            '<div style="color:#cbd5e1;font-size:16px;font-weight:800;text-transform:uppercase;margin-bottom:8px">' +
            _t('presenter.trivial.listeners_title', null, 'Oyentes') +
            '</div>';
        for (var i = 0; i < teams.length; i++) {
            html += teamCardHtml(state, players, categories, teams[i], null);
        }
        return html + '</div>';
    }

    /** Equipos oyentes (wantListeners) o los que compiten; sin depender de core/listener-teams.js. */
    function teamsByListener(teams, wantListeners) {
        var picked = [];
        for (var i = 0; i < teams.length; i++) {
            if ((teams[i].isListener === true) === wantListeners) picked.push(teams[i]);
        }
        return picked;
    }

    function teamCardsHtml(state, players, categories, turnOrder) {
        var teams = resolveTeams(state, players);
        var competing = teamsByListener(teams, false);
        var html = '';
        for (var i = 0; i < competing.length; i++) {
            var position = turnOrder.indexOf(competing[i].name) + 1;
            if (position <= 0) position = i + 1;
            html += teamCardHtml(state, players, categories, competing[i], position);
        }
        return html + listenerCardsHtml(state, players, categories, teamsByListener(teams, true));
    }

    function playerCardsHtml(state, players, categories, turnOrder) {
        var ordered = turnOrder.length ? turnOrder : Object.keys(players);
        var html = '';
        for (var j = 0; j < ordered.length; j++) {
            var nick = ordered[j];
            if (!players[nick]) continue;
            html += scoreCardHtml({
                active: nick === state.currentTurn,
                badgeBg: '#fbbf24',
                badgeColor: '#1e293b',
                position: j + 1,
                name: nick,
                wedges: wedgesHtml(players[nick].token || [], categories)
            });
        }
        return html;
    }

    function refreshPlayerScores(state) {
        var panel = getEl('trv-player-scores');
        if (!panel || !state) return;

        var players = state.players || {};
        var categories = state.categories || [];
        var turnOrder = state.turnOrder || [];

        if (isTeamGame(state, players)) {
            // Sin equipos aún: se deja el panel como está (igual que antes)
            if (resolveTeams(state, players).length === 0) return;
            panel.innerHTML = _tHtml(teamCardsHtml(state, players, categories, turnOrder));
            return;
        }
        panel.innerHTML = _tHtml(playerCardsHtml(state, players, categories, turnOrder));
    }

    function setStatus(turn, phase) {
        var t = getEl('trv-turn');
        var p = getEl('trv-phase');
        if (t) t.textContent = _t(turn ? '🎲 TURNO: ' + turn : '');
        if (p) p.textContent = _t(phase || '');
    }

    return {
        buildTrivialLayout: buildTrivialLayout,
        buildCategoryLegend: buildCategoryLegend,
        refreshPlayerScores: refreshPlayerScores,
        removeSidebarStandings: removeSidebarStandings,
        setStatus: setStatus
    };
})();
