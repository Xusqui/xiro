window.TVApp = window.TVApp || {};
window.TVApp.Teams = (function () {
    'use strict';

    var getEl = window.TVApp.Utils.getEl;
    var clearCache = window.TVApp.Utils.clearCache;
    var escapeHtml = window.TVApp.Utils.escapeHtml;
    var showTvModal = window.TVApp.Utils.showTvModal;
    var xhr = window.TVApp.Utils.xhr;

    var TEAM_COLORS = [
        { name: 'Rojo', value: 'red', bg: '#dc2626', border: '#b91c1c' },
        { name: 'Azul', value: 'blue', bg: '#2563eb', border: '#1d4ed8' },
        { name: 'Verde', value: 'green', bg: '#16a34a', border: '#15803d' },
        { name: 'Amarillo', value: 'yellow', bg: '#eab308', border: '#ca8a04' },
        { name: 'Morado', value: 'purple', bg: '#7c3aed', border: '#6d28d9' },
        { name: 'Rosa', value: 'pink', bg: '#ec4899', border: '#db2777' },
        { name: 'Naranja', value: 'orange', bg: '#ea580c', border: '#c2410c' },
        { name: 'Cian', value: 'cyan', bg: '#0891b2', border: '#0e7490' },
        { name: 'Lima', value: 'lime', bg: '#65a30d', border: '#4d7c0f' },
        { name: 'Marrón', value: 'brown', bg: '#8b5e34', border: '#74491f' }
    ];

    // Mismos nombres por defecto que el presentador y el admin (claves presenter.team.default.*)
    var DEFAULT_TEAM_NAMES = [
        _t('presenter.team.default.8', null, 'Relámpagos'),
        _t('presenter.team.default.1', null, 'Campeones'),
        _t('presenter.team.default.5', null, 'Halcones'),
        _t('presenter.team.default.9', null, 'Titanes'),
        _t('presenter.team.default.6', null, 'Invencibles'),
        _t('presenter.team.default.4', null, 'Guerreros'),
        _t('presenter.team.default.3', null, 'Fénix'),
        _t('presenter.team.default.2', null, 'Dragones'),
        _t('presenter.team.default.7', null, 'Leones'),
        _t('presenter.team.default.10', null, 'Lobos')
    ];

    // Nombres guardados en el admin (GET /api/ui-settings → teamNames); se piden al abrir la configuración
    var adminTeamNames = [];

    /**
     * Pide al servidor los nombres de equipo del admin. Si falla, se usan los nombres por defecto.
     */
    function loadAdminTeamNames() {
        xhr('GET', '/api/ui-settings?ts=' + Date.now(), function (err, settings) {
            if (err) {
                console.warn('TV: no se pudieron leer los nombres de equipo del admin:', err.message);
                adminTeamNames = [];
                return;
            }
            adminTeamNames = settings && Array.isArray(settings.teamNames) ? settings.teamNames : [];
        });
    }

    /**
     * Nombre sugerido para un equipo: el del admin si lo hay; si no, el de la lista por defecto.
     * @param {number} i - Índice del equipo (0-9)
     * @returns {string} Nombre sugerido
     */
    function suggestedTeamName(i) {
        var adminName = adminTeamNames[i];
        if (typeof adminName === 'string' && adminName.trim()) return adminName.trim();
        return DEFAULT_TEAM_NAMES[i] || 'Equipo ' + (i + 1);
    }

    function mostrarSeleccionModo(selectedPin) {
        getEl('main-container').innerHTML = _tHtml(
            '<div class="pin-selector"><h1 class="pin-selector-title">¿Cómo quieres jugar?</h1><p class="pin-selector-subtitle">PIN: <strong>' +
                selectedPin +
                '</strong></p><div class="mode-grid"><div class="mode-card" data-tv-action="teams-mode-individual" data-pin="' +
                selectedPin +
                '"><div class="mode-icon">👤</div><h2 class="mode-title">INDIVIDUAL</h2><p class="mode-desc">Cada jugador compite por su cuenta</p></div><div class="mode-card" data-tv-action="teams-mode-team" data-pin="' +
                selectedPin +
                '"><div class="mode-icon">👤👤</div><h2 class="mode-title">POR EQUIPOS</h2><p class="mode-desc">Los jugadores se unen en equipos</p></div></div><button data-tv-action="go-tv-home" class="btn btn-secondary">Volver</button></div>'
        );
        clearCache();
    }

    function configurarModoIndividual(selectedPin) {
        var state = window.TVApp.State;
        state.isTeamMode = false;
        state.teamConfig = null;
        window.location.href = '/tv.html?pin=' + selectedPin.toUpperCase();
    }

    function mostrarConfiguracionEquipos(selectedPin) {
        loadAdminTeamNames();
        var html =
            '<div class="pin-selector"><h1 class="pin-selector-title">Configurar Equipos</h1><p class="pin-selector-subtitle">PIN: <strong>' +
            selectedPin +
            '</strong></p>';
        html += '<p style="font-size:18px;margin:20px 0;color:#ccc">¿Cuántos equipos?</p>';
        html += '<div class="teams-number-grid">';
        for (var i = 2; i <= 10; i++) {
            html +=
                '<button class="team-number-btn" data-tv-action="teams-select-num" data-num-teams="' +
                i +
                '" data-pin="' +
                selectedPin +
                '">' +
                i +
                '</button>';
        }
        html +=
            '</div><button data-tv-action="teams-back-mode" data-pin="' +
            selectedPin +
            '" class="btn btn-secondary" style="margin-top:20px">Volver</button></div>';
        getEl('main-container').innerHTML = _tHtml(html);
        clearCache();
    }

    function seleccionarNumEquipos(numTeams, selectedPin) {
        var html =
            '<div class="pin-selector"><h1 class="pin-selector-title">Nombra los ' +
            numTeams +
            ' Equipos</h1><p class="pin-selector-subtitle">Asigna un nombre y color a cada equipo</p>';
        html += '<div class="teams-config-form">';
        for (var i = 0; i < numTeams; i++) {
            html += '<div class="team-config-row"><span class="team-number">#' + (i + 1) + '</span>';
            html +=
                '<input type="text" id="team-name-' +
                i +
                '" class="team-name-input" placeholder="Nombre equipo ' +
                (i + 1) +
                '" value="' +
                escapeHtml(suggestedTeamName(i)) +
                '">';
            html += '<select id="team-color-' + i + '" class="team-color-select">';
            for (var j = 0; j < TEAM_COLORS.length; j++) {
                var selected = j === i % TEAM_COLORS.length ? ' selected' : '';
                html +=
                    '<option value="' + TEAM_COLORS[j].value + '"' + selected + '>' + TEAM_COLORS[j].name + '</option>';
            }
            html += '</select>' + listenerCheckboxHtml(i) + '</div>';
        }
        html +=
            '</div><button data-tv-action="teams-confirm" data-num-teams="' +
            numTeams +
            '" data-pin="' +
            selectedPin +
            '" class="btn" style="margin-top:20px;padding:15px 40px;font-size:20px">✓ CONFIRMAR</button>';
        html +=
            '<button data-tv-action="teams-back-config" data-pin="' +
            selectedPin +
            '" class="btn btn-secondary" style="margin-left:10px">Volver</button></div>';
        getEl('main-container').innerHTML = _tHtml(html);
        clearCache();
    }

    /** Casilla «Oyente» (desmarcada): el equipo contesta, pero no entra en el ránking. */
    function listenerCheckboxHtml(i) {
        return (
            '<label for="team-listener-' +
            i +
            '" class="team-listener-option"><input type="checkbox" id="team-listener-' +
            i +
            '" class="team-listener-checkbox"><span>' +
            _t('presenter.team.listener', null, 'Oyente') +
            '</span></label>'
        );
    }

    function isListenerChecked(i) {
        var checkbox = getEl('team-listener-' + i);
        return !!checkbox && checkbox.checked === true;
    }

    function isValidTeamName(name, pattern, minLen, maxLen) {
        if (!name) return false;
        if (name.length < minLen || name.length > maxLen) return false;
        return pattern.test(name);
    }

    function confirmarEquipos(numTeams, selectedPin) {
        var state = window.TVApp.State;
        var teams = [];
        var teamNamePattern = /^[a-zA-Z0-9áéíóúÁÉÍÓÚüÜñÑ\s._-]+$/;
        for (var i = 0; i < numTeams; i++) {
            var nameInput = getEl('team-name-' + i);
            var colorSelect = getEl('team-color-' + i);
            var name = nameInput
                ? nameInput.value.trim() || suggestedTeamName(i)
                : 'Equipo ' + (i + 1);
            if (!isValidTeamName(name, teamNamePattern, 2, 30)) {
                showTvModal(
                    _t('presenter.team.name_invalid', null, 'Nombre inválido'),
                    _t(
                        'presenter.team.name_validation',
                        null,
                        'El nombre del equipo solo puede contener letras, números, espacios y guiones (2-30 caracteres).'
                    ),
                    'warning'
                );
                if (nameInput) {
                    nameInput.focus();
                    nameInput.select();
                }
                return;
            }
            var colorValue = colorSelect ? colorSelect.value : TEAM_COLORS[i % TEAM_COLORS.length].value;
            var colorObj = null;
            for (var j = 0; j < TEAM_COLORS.length; j++) {
                if (TEAM_COLORS[j].value === colorValue) {
                    colorObj = TEAM_COLORS[j];
                    break;
                }
            }
            if (!colorObj) colorObj = TEAM_COLORS[0];
            teams.push({
                name: name,
                color: colorValue,
                colorName: colorObj.name,
                bg: colorObj.bg,
                border: colorObj.border,
                isListener: isListenerChecked(i),
                players: [],
                score: 0
            });
        }
        // Sin core/listener-teams.js la TV no bloquea: el servidor ya rechaza que todos sean oyentes
        var listenerRules = window.XiroListenerTeams;
        if (listenerRules && !listenerRules.hasCompetingTeam(teams)) {
            showTvModal(
                _t('presenter.team.no_competing_title', null, 'Ningún equipo compite'),
                _t(
                    'presenter.team.no_competing_message',
                    null,
                    'Al menos un equipo debe competir: desmarca «Oyente» en alguno.'
                ),
                'warning'
            );
            return;
        }
        state.isTeamMode = true;
        state.teamConfig = { teams: teams };
        window.location.href =
            '/tv.html?pin=' +
            selectedPin.toUpperCase() +
            '&mode=teams&teams=' +
            encodeURIComponent(JSON.stringify(teams));
    }

    function listenerBadgeHtml(team) {
        if (team.isListener !== true) return '';
        return (
            '<span data-team-listener class="team-box-listener">' +
            _t('presenter.team.listener', null, 'Oyente') +
            '</span>'
        );
    }

    function renderTeamLobby() {
        var state = window.TVApp.State;
        if (!state.teamConfig || !state.isTeamMode) return;
        var pList = getEl('p-list');
        if (!pList) return;
        pList.className = 'teams-lobby-grid';
        var html = '';
        for (var i = 0; i < state.teamConfig.teams.length; i++) {
            var team = state.teamConfig.teams[i];
            html +=
                '<div class="team-box" style="background-color:' + team.bg + ';border:3px solid ' + team.border + '">';
            html += '<div class="team-box-header">' + escapeHtml(team.name) + listenerBadgeHtml(team) + '</div>';
            html += '<div class="team-box-players">';
            if (team.players && team.players.length > 0) {
                for (var j = 0; j < team.players.length; j++) {
                    html += '<div class="team-player-item">' + escapeHtml(team.players[j]) + '</div>';
                }
            } else {
                html +=
                    '<div style="color:rgba(255,255,255,0.5);font-style:italic;padding:10px;font-size:12px">Esperando jugadores...</div>';
            }
            html += '</div></div>';
        }
        pList.innerHTML = _tHtml(html);
    }

    return {
        mostrarSeleccionModo: mostrarSeleccionModo,
        configurarModoIndividual: configurarModoIndividual,
        mostrarConfiguracionEquipos: mostrarConfiguracionEquipos,
        seleccionarNumEquipos: seleccionarNumEquipos,
        confirmarEquipos: confirmarEquipos,
        renderTeamLobby: renderTeamLobby
    };
})();
