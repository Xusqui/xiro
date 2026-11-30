/**
 * @fileoverview Pregunta en curso según el servidor. Viaja en cada respuesta (questionIndex y, en
 * Trivial, questionEpoch) para que el servidor rechace las que llegan cuando la partida ya pasó a
 * otra pregunta.
 */

let currentQuestionIndex = null;
let currentQuestionEpoch = null;

const integerOrNull = value => (Number.isInteger(value) ? value : null);

function remember(value, epoch = null) {
    currentQuestionIndex = integerOrNull(value);
    currentQuestionEpoch = integerOrNull(epoch);
}

/**
 * Campos questionIndex y questionEpoch para el payload de submit-answer; sin los que no se conozcan.
 * @returns {{questionIndex?: number, questionEpoch?: number}}
 */
export function questionIndexField() {
    return {
        ...(currentQuestionIndex !== null && { questionIndex: currentQuestionIndex }),
        ...(currentQuestionEpoch !== null && { questionEpoch: currentQuestionEpoch })
    };
}

/**
 * Sigue la pregunta en curso con los eventos del servidor. En Trivial el índice es siempre 0 y
 * la ronda llega como questionEpoch con cada pregunta; un alta nueva aún no sabe en qué pregunta
 * está: entonces no se envía nada.
 * @param {Object} socket - Socket del jugador
 * @returns {void}
 */
export function trackQuestionIndex(socket) {
    socket.on('game-started', data => remember(data?.currentIndex));
    socket.on('new-question', data => remember(data?.currentIndex, data?.questionEpoch));
    socket.on('reconnected-success', data => remember(data?.gameState?.currentQuestionIndex));
    socket.on('trivial-game-started', () => remember(null));
    socket.on('join-success', () => remember(null));
}
