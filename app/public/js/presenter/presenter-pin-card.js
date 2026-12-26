/**
 * @fileoverview Tarjeta de juego del selector de PINs del presentador. Los juegos con contraseña de
 * lanzamiento llevan la pastilla del candado junto al PIN y, al elegirlos, la tarjeta se abre en su
 * sitio para pedirla (core/launch-card-form.js, window.XiroLaunchCardForm): solo se pasa a elegir el
 * modo con el juego desbloqueado. Las tarjetas son botones: también se eligen con Enter o espacio.
 */

import { escapeHtml, sanitizeResourceUrl } from '../core/sanitize.js?v=20260922172926';
import { t } from '../core/translate.js?v=20261105120000';

// Bancos y mezclas llevan texto blanco a 5:1 o más sobre los dos extremos del degradado
const CARD_COLORS = {
    'Juego Personalizado': { from: '#0d9488', to: '#044f49', border: '#033b36', text: '#ccfbf1' },
    Juego: { from: '#4d7c0f', to: '#3f6212', border: '#365314', text: '#ffffff' },
    Banco: { from: '#b45309', to: '#92400e', border: '#78350f', text: '#ffffff' },
    Trivial: { from: '#e65453', to: '#b91c1c', border: '#7f1d1d', text: '#fecaca' }
};
const DEFAULT_CARD_COLORS = { from: '#f9b518', to: '#d49500', border: '#a37200', text: '#fef9c3' };
const IMAGE_TEXT_SHADOW = 'text-shadow:0 1px 4px rgba(0,0,0,.7);';
const CARD_CLASSES =
    'launch-card-focusable p-6 rounded-3xl cursor-pointer transition shadow-2xl flex flex-col justify-between ' +
    'min-h-[180px] w-full md:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)] xl:w-[calc(25%-18px)]';
const FLAG_STYLE =
    'position:absolute;bottom:12px;right:12px;width:34px;height:24px;object-fit:cover;border-radius:4px;' +
    'border:2px solid rgba(255,255,255,.85);box-shadow:0 3px 8px rgba(0,0,0,.35);transform:rotate(-9deg);' +
    'pointer-events:none;';

// Tiñe el color del tipo sobre la imagen de portada, para que el texto siga siendo legible
function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function cardBackground(colors, imageUrl) {
    if (!imageUrl) return `linear-gradient(135deg,${colors.from},${colors.to})`;
    const tint = `linear-gradient(135deg, ${hexToRgba(colors.from, 0.4)}, ${hexToRgba(colors.to, 0.4)})`;
    return `${tint}, url('${imageUrl}') center/cover no-repeat`;
}

function lockPillHtml(isProtected) {
    const cardForm = window.XiroLaunchCardForm;
    if (!isProtected || !cardForm) return '';
    return cardForm.lockPillHtml(t('presenter.selector.card.lock_label', 'Contraseña'));
}

function footerHtml(isProtected) {
    const cardForm = window.XiroLaunchCardForm;
    if (isProtected && cardForm) {
        const label = escapeHtml(t('presenter.selector.card.enter_password', 'Introduce la contraseña'));
        return `<span>${cardForm.lockIconHtml()} ${label}</span>`;
    }
    const label = escapeHtml(t('presenter.selector.card.play', 'Clic para jugar'));
    return `<span><i class="fas fa-play-circle mr-1"></i> ${label}</span>`;
}

function questionCountHtml(game, textStyle) {
    if (game.question_count === undefined) return '';
    const label = escapeHtml(t('presenter.selector.card.questions', 'preguntas'));
    return `<p class="text-xs mt-1" style="${textStyle}">${escapeHtml(String(game.question_count))} ${label}</p>`;
}

/** Insignia de «Destacados» (estrella) o de «Más jugados» (posición y partidas); el catálogo no lleva. */
function sectionBadgeHtml(game) {
    if (game.section === 'featured') {
        const label = escapeHtml(t('presenter.selector.badge.featured', 'Destacado'));
        return `<span class="game-card-badge game-card-badge--featured" data-card-badge="featured"><i class="fas fa-star" aria-hidden="true"></i> ${label}</span>`;
    }
    if (game.section !== 'popular') return '';
    const playsText =
        game.playCount === 1
            ? t('presenter.selector.badge.play_one', '1 partida')
            : t('presenter.selector.badge.plays', '{count} partidas', { count: game.playCount });
    const rankText = t('presenter.selector.badge.rank', 'n.º {rank}', { rank: game.popularRank });
    return `<span class="game-card-badge game-card-badge--popular" data-card-badge="popular">${escapeHtml(rankText)} · ${escapeHtml(playsText)}</span>`;
}

function flagHtml(language) {
    if (!language) return '';
    return `<img src="/images/flags/${escapeHtml(language)}.svg" alt="" style="${FLAG_STYLE}">`;
}

/**
 * @param {{pin: string, name: string, type: string, image_url?: string, language?: string,
 *   question_count?: number, isLaunchProtected?: boolean, section?: string, popularRank?: number,
 *   playCount?: number}} game - Entrada de la lista de PINs
 * @param {string} typeLabel - Tipo traducido
 * @returns {string} HTML de la tarjeta
 */
export function pinCardHtml(game, typeLabel) {
    const colors = CARD_COLORS[game.type] || DEFAULT_CARD_COLORS;
    const imageUrl = sanitizeResourceUrl(game.image_url || '');
    const shadow = imageUrl ? IMAGE_TEXT_SHADOW : '';
    const textStyle = `color:${colors.text};${shadow}`;
    const isProtected = Boolean(game.isLaunchProtected);
    return `
        <div data-presenter-action="select-pin" data-pin="${escapeHtml(game.pin)}" data-launch-protected="${isProtected}"
             data-has-decisions="${game.hasDecisions === true}"
             role="button" tabindex="0" class="${CARD_CLASSES}"
             style="background:${cardBackground(colors, imageUrl)};border-bottom:4px solid ${colors.border};position:relative;">
            ${sectionBadgeHtml(game)}
            <div class="mb-4">
                <div class="launch-card-type bg-white/30 backdrop-blur-sm px-4 py-2 rounded-full mb-3">
                    <span class="text-white font-bold text-xs uppercase" style="${shadow}">${escapeHtml(typeLabel)}</span>
                </div>
                <h3 class="launch-card-title text-2xl font-black italic text-white mb-2" title="${escapeHtml(game.name)}" style="${shadow}">${escapeHtml(game.name)}</h3>
                <div class="launch-card-pin-row launch-card-pin-small">
                    <p class="text-sm font-bold tracking-wide" style="color:#ffffff;${shadow}">${escapeHtml(game.pin)}</p>
                    ${lockPillHtml(isProtected)}
                </div>
                ${questionCountHtml(game, textStyle)}
            </div>
            <div class="launch-card-footer flex items-center justify-between text-xs" style="${textStyle}">${footerHtml(isProtected)}</div>
            ${flagHtml(game.language)}
        </div>`;
}

function launchCardTexts() {
    return {
        hint: t('presenter.selector.card.password_hint', 'Pídela a quien creó el juego.'),
        placeholder: t('presenter.launch_password.placeholder', 'Contraseña'),
        submit: t('presenter.launch_password.confirm', 'Lanzar'),
        checking: t('presenter.selector.card.password_checking', 'Comprobando…'),
        close: t('presenter.selector.card.password_close', 'Cerrar'),
        emptyPassword: t('presenter.selector.card.password_empty', 'Escribe la contraseña.'),
        wrongPassword: t('presenter.launch_password.wrong', 'Contraseña incorrecta.'),
        tooManyAttempts: t(
            'presenter.selector.card.password_too_many',
            'Demasiados intentos. Vuelve a probar en {time}.'
        ),
        unlockFailed: t('presenter.launch_password.failed', 'No se ha podido comprobar la contraseña.')
    };
}

/**
 * Elige una tarjeta: sin contraseña pasa a elegir el modo; con contraseña abre la tarjeta para pedirla.
 * @param {HTMLElement} card - Tarjeta [data-presenter-action="select-pin"]
 * @param {function(string): void} selectPin - Siguiente paso con el PIN (elegir el modo)
 */
export function selectPinCard(card, selectPin) {
    const pin = card.dataset.pin;
    if (!pin) return;
    const cardForm = window.XiroLaunchCardForm;
    // Juego con decisiones: se juega solo en individual, sin pantalla de modo
    const choose = () => (card.dataset.hasDecisions === 'true' ? selectPin(pin, { hasDecisions: true }) : selectPin(pin));
    // Sin el formulario de tarjeta, el servidor la pedirá al crear la sala (ventana de respaldo)
    if (card.dataset.launchProtected !== 'true' || !cardForm) {
        choose();
        return;
    }
    // Ya abierta: un clic fuera del formulario no borra lo escrito
    if (card.classList.contains('launch-card-open')) return;
    cardForm.open({ card, pin, role: 'presenter', texts: launchCardTexts(), onUnlocked: choose });
}

/**
 * Enter o espacio sobre una tarjeta-botón la eligen, como un clic. Abierta deja de ser botón.
 * @param {KeyboardEvent} event - keydown del documento
 */
export function activateCardWithKeyboard(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = event.target;
    if (!card?.matches?.('[data-presenter-action="select-pin"][role="button"]')) return;
    event.preventDefault();
    card.click();
}
