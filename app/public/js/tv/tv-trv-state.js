window.TVApp = window.TVApp || {};
window.TVApp.TrvState = (function () {
    'use strict';

    var state = null;

    function setTrivialGameState(data) {
        state = data;
    }

    function getTrivialGameState() {
        return state;
    }

    function clearTrivialGameState() {
        state = null;
    }

    function updateTrivialPlayers(players) {
        if (!state) return;
        state.players = players;
    }

    function updateTrivialTurn(currentTurn, phase) {
        if (!state) return;
        state.currentTurn = currentTurn;
        state.phase = phase;
    }

    function updateTrivialTokens(teamTokens, players) {
        if (!state) return;
        if (teamTokens) state.teamTokens = teamTokens;
        if (players) state.players = players;
    }

    // Jugador que entra con la partida empezada: va al final del orden de turnos
    function addTrivialPlayer(data) {
        if (!state) return;
        if (!state.players[data.nickname]) state.players[data.nickname] = data.player;
        state.turnOrder = data.turnOrder;
    }

    return {
        setTrivialGameState: setTrivialGameState,
        getTrivialGameState: getTrivialGameState,
        clearTrivialGameState: clearTrivialGameState,
        updateTrivialPlayers: updateTrivialPlayers,
        updateTrivialTurn: updateTrivialTurn,
        updateTrivialTokens: updateTrivialTokens,
        addTrivialPlayer: addTrivialPlayer
    };
})();
