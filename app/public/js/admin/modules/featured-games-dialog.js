/**
 * @fileoverview Diálogo «Ya hay 4 destacados»: el admin elige cuál de los 4 sale para que entre el nuevo,
 * o cancela. Lo abre la casilla «Destacar» de la cabecera de los editores (featured-games-editor-row.js).
 * Estilos en css/admin-featured-games.css.
 */

'use strict';

globalThis.XiroFeaturedGamesDialog = (() => {
    function _choiceHtml(item, index) {
        const label = `${escapeHtml(item.name)} · ${escapeHtml(item.pin)}`;
        return `<li><button type="button" class="featured-dialog__choice" data-featured-replace="${index}">${label}</button></li>`;
    }

    function _dialogHtml(items, newGameName) {
        const message = _t(
            'admin.featured.dialog_message',
            { game: escapeHtml(newGameName) },
            'Para destacar «{game}», elige cuál de los 4 deja de estar destacado:'
        );
        return `
            <h2 class="featured-dialog__title">${_t('admin.featured.dialog_title', null, 'Ya hay 4 juegos destacados')}</h2>
            <p class="featured-dialog__message">${message}</p>
            <ul class="featured-dialog__choices">${items.map(_choiceHtml).join('')}</ul>
            <div class="featured-dialog__actions">
                <button type="button" class="featured-dialog__cancel" data-featured-cancel>${_t('admin.featured.dialog_cancel', null, 'Cancelar')}</button>
            </div>`;
    }

    function _open(dialog) {
        document.body.appendChild(dialog);
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
    }

    /**
     * @param {{name: string, pin: string}[]} items - Los destacados actuales, en orden
     * @param {string} newGameName - Juego que se quiere destacar
     * @returns {Promise<Object|null>} El destacado que sale, o null si se cancela
     */
    function chooseGameToReplace(items, newGameName) {
        return new Promise(resolve => {
            const dialog = document.createElement('dialog');
            dialog.className = 'featured-dialog';
            dialog.setAttribute('aria-labelledby', 'featured-dialog-title');
            dialog.innerHTML = _dialogHtml(items, newGameName);
            dialog.querySelector('.featured-dialog__title').id = 'featured-dialog-title';
            let chosen = null;
            const finish = () => {
                dialog.remove();
                resolve(chosen);
            };
            dialog.addEventListener('click', event => {
                const choice = event.target.closest('[data-featured-replace]');
                if (choice) chosen = items[Number(choice.dataset.featuredReplace)] || null;
                if (choice || event.target.closest('[data-featured-cancel]')) finish();
            });
            // Escape cierra el <dialog> nativo: cuenta como cancelar
            dialog.addEventListener('cancel', event => {
                event.preventDefault();
                finish();
            });
            _open(dialog);
        });
    }

    return { chooseGameToReplace };
})();
