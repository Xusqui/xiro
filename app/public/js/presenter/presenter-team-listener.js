/**
 * @fileoverview Casilla «Oyente» de la pantalla de nombres y colores de equipos: un equipo oyente
 * contesta pero no cuenta para el ránking (en Trivial tampoco tira el dado). Desmarcada por defecto.
 * La regla «al menos un equipo compite» es la de core/listener-teams.js (window.XiroListenerTeams).
 */

/**
 * HTML de la casilla «Oyente» de un equipo: la casilla animada del panel admin
 * (renderCheckbox, admin/modules/checkbox.js) con su texto visible al lado.
 * @param {number} index - Posición del equipo en el formulario
 * @returns {string}
 */
export function listenerCheckboxHtml(index) {
    const id = `team-listener-${Number(index)}`;
    const checkbox = window.renderCheckbox({ id, action: null, attrs: 'class="team-listener-checkbox"' });
    return `<div class="team-listener-option" title="${_t('presenter.team.listener_hint', null, 'Contesta, pero no entra en el ránking')}">
        ${checkbox}
        <label for="${id}" class="team-listener-label">${_t('presenter.team.listener', null, 'Oyente')}</label>
    </div>`;
}

/**
 * Indica si la casilla «Oyente» de un equipo está marcada.
 * @param {number} index - Posición del equipo en el formulario
 * @returns {boolean} false si la casilla no existe
 */
export function readListenerFlag(index) {
    const checkbox = document.getElementById(`team-listener-${Number(index)}`);
    return !!checkbox && checkbox.checked === true;
}

/**
 * Aviso para no confirmar si todos los equipos son oyentes (no habría ránking ni ganador).
 * @param {Array<{isListener?: boolean}>} teams - Equipos del formulario
 * @returns {{title: string, message: string}|null} null si al menos un equipo compite
 */
export function noCompetingTeamWarning(teams) {
    if (window.XiroListenerTeams.hasCompetingTeam(teams)) return null;
    return {
        title: _t('presenter.team.no_competing_title', null, 'Ningún equipo compite'),
        message: _t(
            'presenter.team.no_competing_message',
            null,
            'Al menos un equipo debe competir: desmarca «Oyente» en alguno.'
        )
    };
}
