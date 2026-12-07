/**
 * @fileoverview Pantalla de reconexión del jugador: una tarjeta con el camaleón de cada estado.
 * La comparten la recarga en mitad de la partida, la conexión perdida, el servidor reiniciando
 * y la respuesta que no llegó, para que el móvil cuente lo mismo con la misma forma.
 */

import { escapeHtml } from '../core/sanitize.js?v=20260922172926';

/** Camaleón de cada estado: vuelve corriendo, busca la conexión, arregla el servidor o se marea. */
const MASCOT_BY_STATE = Object.freeze({
    resuming: 'running.svg',
    offline: 'searching.svg',
    server: 'worker.svg',
    retry: 'dizzy.svg'
});

const FALLBACK_STATE = 'offline';

/** Los identificadores de acción son literales de player-main.js; nada más entra en el atributo. */
const ACTION_ID_PATTERN = /^[a-z][a-z-]{0,39}$/;

/**
 * @param {string} state
 * @returns {string} Estado conocido; cualquier otro se pinta como conexión perdida
 */
function knownState(state) {
    return Object.prototype.hasOwnProperty.call(MASCOT_BY_STATE, state) ? state : FALLBACK_STATE;
}

/**
 * @param {string} className
 * @param {string} safeHtml - Texto ya escapado por quien llama (el escáner de sinks lo comprueba ahí)
 * @returns {string} Párrafo con el texto, o nada si no hay texto
 */
function optionalLine(className, safeHtml) {
    return safeHtml ? `<p class="${className}">${safeHtml}</p>` : '';
}

/**
 * @param {{id: string, label: string}|undefined} action
 * @returns {string} Botón de la acción, o nada si falta o su identificador no es válido
 */
function actionButton(action) {
    if (!action || !ACTION_ID_PATTERN.test(String(action.id))) return '';
    return `<button type="button" class="rc-action" data-player-action="${action.id}">
                    <i class="fas fa-redo" aria-hidden="true"></i>${escapeHtml(action.label)}
                </button>`;
}

/**
 * HTML de la pantalla de reconexión. Todos los textos llegan ya traducidos y se escapan aquí.
 * Con acción, la espera depende del jugador: se quita el carril de progreso y se pinta el botón.
 * @param {object} options
 * @param {'resuming'|'offline'|'server'|'retry'} options.state - Qué ha pasado
 * @param {string} options.title - Titular
 * @param {string} [options.status] - Lo que está ocurriendo ahora
 * @param {string} [options.nickname] - Apodo del jugador, si el titular no lo nombra ya
 * @param {string} [options.note] - Aclaración para el jugador
 * @param {{id: string, label: string}} [options.action] - Botón (data-player-action) y su texto
 * @returns {string} HTML de la pantalla
 */
export function reconnectScreenHtml({ state, title, status = '', nickname = '', note = '', action }) {
    const screenState = knownState(state);
    const button = actionButton(action);
    const lane = button ? '' : '<div class="rc-lane" aria-hidden="true"></div>';
    return `
        <section class="rc rc--${screenState}" role="alert">
            <div class="rc-card">
                <img class="rc-mascot" src="/images/chamaleon/${MASCOT_BY_STATE[screenState]}" alt="" width="168" height="168">
                <h2 class="rc-title">${escapeHtml(title)}</h2>
                ${optionalLine('rc-who', escapeHtml(nickname))}
                ${lane}
                ${optionalLine('rc-status', escapeHtml(status))}
                ${optionalLine('rc-note', escapeHtml(note))}
                ${button}
            </div>
        </section>
    `;
}
