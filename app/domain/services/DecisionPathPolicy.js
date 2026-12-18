/**
 * @fileoverview Cómo se resuelve una votación de un juego con decisiones.
 *
 * Con ganadora clara se sigue su destino. Empate en la primera votación: desempate solo con las
 * empatadas. Nadie vota en la primera: se repite la encuesta completa una vez. Empate o nadie vota
 * en el desempate o en la repetición: elige el presentador entre las opciones de esa votación
 * (las empatadas, si hubo empate). Si esas opciones llevan todas al mismo sitio, se avanza sin
 * más votaciones.
 *
 * ARQUITECTURA: Domain Service (funciones puras, sin I/O).
 *
 * @module domain/services/DecisionPathPolicy
 */

'use strict';

/** first: votación original · runoff: desempate · repeat: repetición por falta de votos. */
const ROUNDS = Object.freeze(['first', 'runoff', 'repeat']);

/** Votos como número: Redis los devuelve como texto, y un recuento roto cuenta como cero. */
function votesOf(entry) {
    const votes = Number(entry.votes);
    return Number.isFinite(votes) && votes > 0 ? votes : 0;
}

function assertBallot(round, ballot) {
    if (!ROUNDS.includes(round)) throw new TypeError(`Ronda de votación desconocida: ${round}`);
    if (!Array.isArray(ballot) || ballot.length === 0) throw new TypeError('La votación necesita al menos una opción');
    const options = ballot.map(entry => entry?.option);
    if (!options.every(Number.isInteger)) throw new TypeError('Cada opción de la votación necesita su índice entero');
    if (new Set(options).size !== options.length) throw new TypeError('Opción repetida en la votación');
}

const sameDestination = entries => entries.every(entry => entry.to === entries[0].to);
const optionsOf = entries => entries.map(entry => entry.option);

function resolveTie(round, tied) {
    if (sameDestination(tied)) return { kind: 'advance', to: tied[0].to, reason: 'tie' };
    return round === 'first' ? { kind: 'runoff', options: optionsOf(tied) } : { kind: 'manual', options: optionsOf(tied) };
}

function resolveNoVotes(round, ballot) {
    if (sameDestination(ballot)) return { kind: 'advance', to: ballot[0].to, reason: 'no-votes' };
    return round === 'first' ? { kind: 'repeat' } : { kind: 'manual', options: optionsOf(ballot) };
}

/**
 * Resuelve una votación ya cerrada.
 * @param {Object} params
 * @param {'first'|'runoff'|'repeat'} params.round - Qué votación es
 * @param {Array<{option: number, votes: (number|string), to: (string|null)}>} params.ballot - Opciones en
 *   juego, con su índice en la encuesta original, sus votos y su destino (null = fin de la partida)
 * @returns {{kind: 'winner', option: number, to: ?string}
 *   | {kind: 'runoff', options: number[]}
 *   | {kind: 'repeat'}
 *   | {kind: 'manual', options: number[]}
 *   | {kind: 'advance', to: ?string, reason: 'tie'|'no-votes'}}
 * @throws {TypeError} Si la ronda o la votación no son válidas
 */
function resolveBallot({ round, ballot } = {}) {
    assertBallot(round, ballot);
    const top = Math.max(...ballot.map(votesOf));
    if (top === 0) return resolveNoVotes(round, ballot);
    const leaders = ballot.filter(entry => votesOf(entry) === top);
    if (leaders.length > 1) return resolveTie(round, leaders);
    return { kind: 'winner', option: leaders[0].option, to: leaders[0].to };
}

module.exports = { ROUNDS, resolveBallot };
