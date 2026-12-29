/**
 * @fileoverview Pantalla final del móvil para un jugador de un equipo «Oyente»: sin medalla ni
 * posición (el equipo no entra en el ránking), con el nombre del equipo y el porqué.
 * Sin imports: la traducción y el escape llegan como parámetros (se prueba cargando el fuente).
 */

/**
 * HTML de la pantalla final de un oyente.
 * @param {Object} options
 * @param {string} options.teamName - Nombre del equipo oyente (dato de usuario: se escapa)
 * @param {function(string, Object|null, string): string} options.translate - Traducción (_t)
 * @param {function(string): string} options.escapeHtml - Escape de HTML
 * @returns {string}
 */
export function listenerFinalScreenHtml({ teamName, translate, escapeHtml }) {
    return `
        <div class="h-dvh w-screen flex flex-col items-center justify-center bg-gradient-to-br from-plum-600 to-plum-800 text-white text-center p-4 overflow-hidden" data-listener-final>
            <div class="animate-fade-in flex flex-col items-center justify-center max-h-full">
                <div class="text-5xl mb-3"><i class="fas fa-headphones"></i></div>
                <h2 class="text-3xl font-black italic uppercase mb-3">${translate('player.results.game_over', null, '¡Juego Terminado!')}</h2>
                <div class="bg-black/30 rounded-2xl p-5 max-w-sm w-full mx-auto">
                    <p class="text-lg font-bold mb-1">${translate('player.results.listener_team', null, 'Tu equipo era oyente')}</p>
                    <p class="text-3xl font-black my-2">${escapeHtml(teamName)}</p>
                    <p class="text-base">${translate('player.results.listener_no_ranking', null, 'Habéis contestado, pero no participáis en el ránking.')}</p>
                </div>
            </div>
        </div>
    `;
}
