/**
 * @fileoverview Espera del equipo: un círculo por compañero conectado, relleno con ✓ cuando ese
 * compañero ya respondió. Sustituye a los puntos que latían sin parar: aquí solo hay movimiento
 * cuando llega una respuesta de verdad (los círculos recién rellenados llevan `is-new`).
 */

function toCount(value) {
    const number = Math.floor(Number(value));
    return Number.isFinite(number) && number > 0 ? number : 0;
}

function seatHtml(isAnswered, isNew) {
    const classes = `team-roster-seat${isAnswered ? ' is-answered' : ''}${isNew ? ' is-new' : ''}`;
    const check = isAnswered ? '<i class="fas fa-check"></i>' : '';
    return `<span class="${classes}">${check}</span>`;
}

/**
 * HTML de la fila de compañeros. Decorativa (aria-hidden): el contador en texto ya lo anuncia.
 * @param {Object} options
 * @param {number} options.answered - Compañeros que ya respondieron
 * @param {number} options.total - Compañeros conectados
 * @param {number} [options.previousAnswered] - Respuestas de la pantalla anterior; sin ella no se anima nada
 * @returns {string} HTML con `data-answered` para comparar en la siguiente actualización
 */
export function teamRosterHtml({ answered, total, previousAnswered }) {
    const seatCount = toCount(total);
    const answeredCount = Math.min(toCount(answered), seatCount);
    const hasPrevious = previousAnswered !== undefined && previousAnswered !== null;
    const firstNewSeat = hasPrevious ? toCount(previousAnswered) : answeredCount;
    let seats = '';
    for (let seatIndex = 0; seatIndex < seatCount; seatIndex++) {
        const isAnswered = seatIndex < answeredCount;
        seats += seatHtml(isAnswered, isAnswered && seatIndex >= firstNewSeat);
    }
    return `<div class="team-roster" aria-hidden="true" data-answered="${answeredCount}">${seats}</div>`;
}
