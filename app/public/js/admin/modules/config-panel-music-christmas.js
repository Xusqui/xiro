/**
 * @fileoverview Tarjeta «Música navideña» de la pestaña Música del admin: una casilla
 * que guarda musicSettings.christmas. Con ella, el tema A toca villancicos (si no hay
 * canción propia) y suenan glockenspiel y cascabeles (js/audio/music-carols.js y
 * music-festive.js). Solo pinta y lee; config-panel-music.js la monta.
 * Depende de: config-panel-music-controls.js (_musicT, _musicCardHead) y checkbox.js.
 */

/**
 * @param {boolean} christmas  Valor guardado
 * @returns {string} HTML de la tarjeta
 */
function renderMusicChristmas(christmas) {
    return `<section class="xm-card xm-christmas" aria-labelledby="xm-title-christmas">
        ${_musicCardHead('fa-snowflake', 'christmas')}
        ${renderCheckbox({ key: 'christmas', id: 'xm-christmas', checked: christmas, action: null, attrs: 'aria-labelledby="xm-title-christmas"' })}
    </section>`;
}

/**
 * @param {HTMLElement} root  #xm-root
 * @returns {boolean} si la casilla está marcada
 */
function musicChristmasSnapshot(root) {
    const box = root.querySelector('#xm-christmas');
    return Boolean(box && box.checked);
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { renderMusicChristmas, musicChristmasSnapshot };
}
