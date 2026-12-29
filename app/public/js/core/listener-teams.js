/**
 * @fileoverview Reglas de los equipos «Oyente»: un equipo oyente contesta las preguntas, pero
 * no cuenta para el ránking, el podio ni para ganar (en Trivial tampoco tira el dado).
 * Lo comparten servidor (ránking, turnos, ganador), presentador y TV (pantalla de equipos).
 *
 * Para webOS 3.5 (tv.html): ES5 puro, sin =>, let/const, plantillas, ?., ?? ni spread.
 * Expone window.XiroListenerTeams y module.exports (Node/Jest).
 */
/* eslint-disable no-var -- ES5 para la TV webOS 3.5 */
(function (root) {
    'use strict';

    /**
     * Indica si un equipo es oyente. Solo cuenta la marca booleana exacta, para que un valor
     * mal formado (por ejemplo el texto 'true') nunca saque a un equipo del ránking.
     * @param {Object|null|undefined} team - Equipo de la configuración
     * @returns {boolean}
     */
    function isListenerTeam(team) {
        return !!team && team.isListener === true;
    }

    function filterTeams(teams, wantListeners) {
        var selected = [];
        if (!Array.isArray(teams)) return selected;
        for (var index = 0; index < teams.length; index++) {
            if (isListenerTeam(teams[index]) === wantListeners) selected.push(teams[index]);
        }
        return selected;
    }

    /**
     * Equipos que compiten (no oyentes), en su orden original. No modifica la lista.
     * @param {Array<Object>} teams - Equipos de la configuración
     * @returns {Array<Object>} [] si no recibe una lista
     */
    function competingTeams(teams) {
        return filterTeams(teams, false);
    }

    /**
     * Equipos oyentes, en su orden original. No modifica la lista.
     * @param {Array<Object>} teams - Equipos de la configuración
     * @returns {Array<Object>} [] si no recibe una lista
     */
    function listenerTeams(teams) {
        return filterTeams(teams, true);
    }

    /**
     * Indica si al menos un equipo compite: sin ninguno no habría ránking ni ganador posible.
     * @param {Array<Object>} teams - Equipos de la configuración
     * @returns {boolean}
     */
    function hasCompetingTeam(teams) {
        return competingTeams(teams).length > 0;
    }

    /**
     * Nombres de los equipos que compiten (orden de turnos del Trivial).
     * @param {Array<Object>} teams - Equipos de la configuración
     * @returns {Array<string>}
     */
    function competingTeamNames(teams) {
        var competing = competingTeams(teams);
        var names = [];
        for (var index = 0; index < competing.length; index++) {
            names.push(competing[index].name);
        }
        return names;
    }

    var api = Object.freeze({
        isListenerTeam: isListenerTeam,
        competingTeams: competingTeams,
        listenerTeams: listenerTeams,
        hasCompetingTeam: hasCompetingTeam,
        competingTeamNames: competingTeamNames
    });

    root.XiroListenerTeams = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
