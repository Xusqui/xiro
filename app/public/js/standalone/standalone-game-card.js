/**
 * @fileoverview Tarjeta de juego del lobby standalone. Los juegos con contraseña de lanzamiento llevan
 * la pastilla del candado y, al elegirlos, la tarjeta se abre en su sitio para pedirla
 * (core/launch-card-form.js, window.XiroLaunchCardForm) y sube para que el teclado del móvil no tape el
 * campo: la partida solo empieza con el juego desbloqueado. Las tarjetas también se eligen con Enter o
 * espacio. standalone.html lo carga tras standalone-question-common.js y antes de standalone-lobby.js.
 */

'use strict';

globalThis.StandaloneGameCard = (() => {
    const { escapeHtml } = StandaloneQuestionCommon;

    // Misma paleta por tipo que el selector del presentador (presenter-pin-card.js): los bancos llevan
    // texto blanco a 5:1 o más sobre los dos extremos del degradado
    const CARD_COLORS = {
        custom: { from: '#0d9488', to: '#044f49', border: '#033b36', text: '#ccfbf1' },
        bank: { from: '#b45309', to: '#92400e', border: '#78350f', text: '#ffffff' }
    };
    const CARD_CLASSES =
        'launch-card-focusable p-6 rounded-3xl cursor-pointer transition shadow-2xl flex flex-col justify-between min-h-[180px]';
    const FLAG_STYLE =
        'position:absolute;bottom:12px;right:12px;width:34px;height:24px;object-fit:cover;border-radius:4px;' +
        'border:2px solid rgba(255,255,255,.85);box-shadow:0 3px 8px rgba(0,0,0,.35);transform:rotate(-9deg);' +
        'pointer-events:none;';

    function _t(key, fallback) {
        return window.XiroI18n?.t(key) || fallback;
    }

    // Tiñe el color del tipo sobre la imagen de portada, para que el texto siga siendo legible
    function _hexToRgba(hex, alpha) {
        const clean = hex.replace('#', '');
        const r = parseInt(clean.substring(0, 2), 16);
        const g = parseInt(clean.substring(2, 4), 16);
        const b = parseInt(clean.substring(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    function _background(colors, imageUrl) {
        if (!imageUrl) return `linear-gradient(135deg,${colors.from},${colors.to})`;
        const tint = `linear-gradient(135deg, ${_hexToRgba(colors.from, 0.8)}, ${_hexToRgba(colors.to, 0.8)})`;
        return `${tint}, url('${imageUrl}') center/cover no-repeat`;
    }

    function _typeLabel(type) {
        return type === 'custom'
            ? _t('standalone.lobby.filter.custom', 'Personalizados')
            : _t('standalone.lobby.filter.banks', 'Bancos de preguntas');
    }

    function _lockPill(isProtected) {
        const cardForm = window.XiroLaunchCardForm;
        if (!isProtected || !cardForm) return '';
        return cardForm.lockPillHtml(_t('standalone.lobby.lock_label', 'Contraseña'));
    }

    function _footer(isProtected) {
        const cardForm = window.XiroLaunchCardForm;
        if (isProtected && cardForm) {
            const label = escapeHtml(_t('standalone.lobby.enter_password', 'Introduce la contraseña'));
            return `<span>${cardForm.lockIconHtml()} ${label}</span>`;
        }
        const label = escapeHtml(_t('standalone.lobby.btn_select', 'Seleccionar'));
        return `<span><i class="fas fa-play-circle mr-1"></i> ${label}</span>`;
    }

    /** Insignia de «Destacados» (estrella) o de «Más jugados» (posición y partidas); el catálogo no lleva. */
    function _sectionBadge(game) {
        if (game.section === 'featured') {
            const label = escapeHtml(_t('standalone.lobby.badge.featured', 'Destacado'));
            return `<span class="game-card-badge game-card-badge--featured" data-card-badge="featured"><i class="fas fa-star" aria-hidden="true"></i> ${label}</span>`;
        }
        if (game.section !== 'popular') return '';
        const plays = Number(game.playCount) || 0;
        const playsText =
            plays === 1
                ? _t('standalone.lobby.badge.play_one', '1 partida')
                : _t('standalone.lobby.badge.plays', '{count} partidas').replace('{count}', String(plays));
        const rankText = _t('standalone.lobby.badge.rank', 'n.º {rank}').replace('{rank}', String(Number(game.popularRank) || 0));
        return `<span class="game-card-badge game-card-badge--popular" data-card-badge="popular">${escapeHtml(rankText)} · ${escapeHtml(playsText)}</span>`;
    }

    function _flag(language) {
        if (!language) return '';
        return `<img src="/images/flags/${escapeHtml(language)}.svg" alt="" style="${FLAG_STYLE}">`;
    }

    /**
     * @param {{pin: string, name: string, type: string, questionCount?: number, language?: string,
     *   imageUrl?: string, isLaunchProtected?: boolean, section?: string, popularRank?: number,
     *   playCount?: number}} game - Juego ya normalizado (type custom o bank)
     * @returns {string} HTML de la tarjeta
     */
    function html(game) {
        const colors = CARD_COLORS[game.type] || CARD_COLORS.bank;
        const imageUrl = game.imageUrl ? escapeHtml(game.imageUrl) : '';
        const isProtected = Boolean(game.isLaunchProtected);
        const questions = `${Number(game.questionCount) || 0} ${escapeHtml(_t('standalone.lobby.questions', 'preguntas'))}`;
        return `
            <div data-standalone-action="select-game" data-pin="${escapeHtml(String(game.pin || ''))}"
                 data-launch-protected="${isProtected}" role="button" tabindex="0" class="${CARD_CLASSES}"
                 style="background:${_background(colors, imageUrl)};border-bottom:4px solid ${colors.border};position:relative;">
                ${_sectionBadge(game)}
                <div class="mb-4">
                    <div class="launch-card-pin-row mb-1">
                        <div class="launch-card-type bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full mb-2">
                            <span class="text-white font-bold text-xs uppercase">${escapeHtml(_typeLabel(game.type))}</span>
                        </div>
                        ${_lockPill(isProtected)}
                    </div>
                    <h3 class="text-2xl font-black italic text-white mb-2 line-clamp-2">${escapeHtml(game.name)}</h3>
                    <p class="text-sm" style="color:${colors.text};">${questions}</p>
                </div>
                <div class="launch-card-footer flex items-center text-xs" style="color:${colors.text};">${_footer(isProtected)}</div>
                ${_flag(game.language)}
            </div>`;
    }

    function _launchCardTexts() {
        return {
            hint: _t('standalone.lobby.password_hint', 'Pídela a quien creó el juego.'),
            placeholder: _t('standalone.launch_password.placeholder', 'Contraseña'),
            submit: _t('standalone.launch_password.confirm', 'Jugar'),
            checking: _t('standalone.lobby.password_checking', 'Comprobando…'),
            close: _t('standalone.lobby.password_close', 'Cerrar'),
            emptyPassword: _t('standalone.lobby.password_empty', 'Escribe la contraseña.'),
            wrongPassword: _t('standalone.launch_password.wrong', 'Contraseña incorrecta.'),
            tooManyAttempts: _t(
                'standalone.lobby.password_too_many',
                'Demasiados intentos. Vuelve a probar en {time}.'
            ),
            unlockFailed: _t('standalone.launch_password.failed', 'No se ha podido comprobar la contraseña.')
        };
    }

    /**
     * Elige una tarjeta: sin contraseña empieza; con contraseña abre la tarjeta y empieza al desbloquearla.
     * @param {HTMLElement} card - Tarjeta [data-standalone-action="select-game"]
     * @param {function(string): void} startGame - Empieza la partida con el PIN
     */
    function select(card, startGame) {
        const pin = card.getAttribute('data-pin');
        if (!pin) return;
        const cardForm = window.XiroLaunchCardForm;
        // Sin el formulario de tarjeta, el servidor la pedirá al crear la partida (ventana de respaldo)
        if (card.getAttribute('data-launch-protected') !== 'true' || !cardForm) {
            startGame(pin);
            return;
        }
        // Ya abierta: un clic fuera del formulario no borra lo escrito
        if (card.classList.contains('launch-card-open')) return;
        cardForm.open({
            card,
            pin,
            role: 'standalone',
            alignTop: true,
            texts: _launchCardTexts(),
            onUnlocked: () => startGame(pin)
        });
    }

    /**
     * Enter o espacio sobre una tarjeta-botón la eligen, como un clic. Abierta deja de ser botón.
     * @param {KeyboardEvent} event - keydown de la lista de juegos
     */
    function activateWithKeyboard(event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const card = event.target;
        if (!card?.matches?.('[data-standalone-action="select-game"][role="button"]')) return;
        event.preventDefault();
        card.click();
    }

    return { html, select, activateWithKeyboard };
})();
