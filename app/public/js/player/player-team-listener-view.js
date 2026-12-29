/**
 * @fileoverview Equipos «Oyente» en el móvil: etiqueta en el botón del equipo al elegirlo y aviso
 * al entrar en él (contestas, pero no participas en el ránking). Solo para equipos oyentes.
 * Sin imports: la traducción llega como parámetro (se prueba cargando el fuente).
 */

function isListener(team) {
    return !!team && team.isListener === true;
}

/**
 * Etiqueta del botón de un equipo oyente en la pantalla «Elige tu equipo».
 * @param {{isListener?: boolean}|null} team - Equipo
 * @param {function(string, Object|null, string): string} translate - Traducción (_t)
 * @returns {string} '' si el equipo compite
 */
export function listenerTagHtml(team, translate) {
    if (!isListener(team)) return '';
    return `<div class="team-listener-tag">${translate('player.team.listener_tag', null, 'Oyente · fuera del ránking')}</div>`;
}

/**
 * Aviso para quien entra en un equipo oyente.
 * @param {{isListener?: boolean}|null} team - Equipo
 * @param {function(string, Object|null, string): string} translate - Traducción (_t)
 * @returns {string} '' si el equipo compite
 */
export function listenerNoticeHtml(team, translate) {
    if (!isListener(team)) return '';
    return `<p class="team-listener-notice">${translate(
        'player.team.listener_notice',
        null,
        'Tu equipo es oyente: contestas las preguntas, pero no participas en el ránking.'
    )}</p>`;
}
