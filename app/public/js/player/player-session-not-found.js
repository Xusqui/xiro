/**
 * @fileoverview ID de sesión que no existe: el jugador vuelve al campo del ID con lo que escribió
 * y el aviso encima, para corregirlo sin salir. Antes veía una pantalla cuyo único botón recargaba
 * la página con el mismo ID y daba el mismo error.
 */

const ERROR_ID = 'session-error';
const HIDDEN_CLASS = 'hidden';

function hideStep(stepId) {
    const step = document.getElementById(stepId);
    if (step) step.classList.add(HIDDEN_CLASS);
}

/** Crea el aviso una sola vez, encima del campo, como el del PIN no válido de player-session.js. */
function ensureErrorBox(input) {
    let errorBox = document.getElementById(ERROR_ID);
    if (!errorBox) {
        errorBox = document.createElement('p');
        errorBox.id = ERROR_ID;
        errorBox.className = 'text-red-600 font-bold text-sm mb-3';
        errorBox.setAttribute('role', 'alert');
        input.insertAdjacentElement('beforebegin', errorBox);
    }
    return errorBox;
}

function describeInputBy(input, elementId) {
    const ids = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    if (!ids.includes(elementId)) ids.push(elementId);
    input.setAttribute('aria-describedby', ids.join(' '));
}

function clearErrorOnTyping(input, errorBox) {
    if (input.dataset.sessionErrorWatch) return;
    input.dataset.sessionErrorWatch = '1';
    input.addEventListener('input', () => {
        errorBox.hidden = true;
        input.removeAttribute('aria-invalid');
    });
}

/** Sin ?session= ni ?pin=: recargar la página ya no vuelve a probar el ID que no existe. */
function dropSessionFromUrl() {
    const url = new URL(window.location.href);
    url.searchParams.delete('session');
    url.searchParams.delete('pin');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Vuelve al paso del ID con el ID escrito y el aviso de que no existe.
 * @param {string} sessionId - ID que el servidor no encontró (se muestra como texto, nunca como HTML)
 * @returns {boolean} false si el formulario ya no está en pantalla: entonces toca la pantalla de error
 */
export function showSessionNotFoundInForm(sessionId) {
    const idStep = document.getElementById('step-1');
    const input = document.getElementById('session-input');
    if (!idStep || !input) return false;

    hideStep('step-loading');
    hideStep('step-2');
    idStep.classList.remove(HIDDEN_CLASS);

    const errorBox = ensureErrorBox(input);
    errorBox.textContent = _t(
        'player.session.not_found_inline',
        { sessionId },
        'No hay ninguna partida con el ID {sessionId}. Míralo en la pantalla del presentador.'
    );
    errorBox.hidden = false;
    input.value = sessionId;
    input.setAttribute('aria-invalid', 'true');
    describeInputBy(input, ERROR_ID);
    clearErrorOnTyping(input, errorBox);
    dropSessionFromUrl();
    input.focus();
    return true;
}
