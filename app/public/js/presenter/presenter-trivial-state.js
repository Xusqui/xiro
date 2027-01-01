/**
 * @fileoverview Presenter - Estado del juego Trivial en el frontend
 */

let _trivialState = null;

export function setTrivialGameState(state) {
    _trivialState = state;
}

export function getTrivialGameState() {
    return _trivialState;
}

export function updateTrivialPlayers(players) {
    if (!_trivialState) return;
    _trivialState.players = players;
}

export function updateTrivialTurn(currentTurn, phase) {
    if (!_trivialState) return;
    _trivialState.currentTurn = currentTurn;
    _trivialState.phase = phase;
}

export function updateTrivialTokens(teamTokens, players) {
    if (!_trivialState) return;
    if (teamTokens) _trivialState.teamTokens = teamTokens;
    if (players) _trivialState.players = players;
}

/**
 * Jugador que entra con la partida empezada: va al final del orden de turnos.
 * @param {{nickname: string, player: Object, turnOrder: string[]}} data - Evento `trivial-player-added`
 */
export function addTrivialPlayer({ nickname, player, turnOrder }) {
    if (!_trivialState) return;
    if (!_trivialState.players[nickname]) _trivialState.players[nickname] = player;
    _trivialState.turnOrder = turnOrder;
}

export function clearTrivialGameState() {
    _trivialState = null;
}
