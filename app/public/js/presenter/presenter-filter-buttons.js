/**
 * @fileoverview Filtros del selector de juegos del presentador (Personalizados, Juegos, Bancos,
 * Trivial, Todos), cada uno con su explicación emergente.
 *
 * La explicación sale al instante al pasar el ratón o al llegar con el teclado, a diferencia del
 * atributo title, que tarda un segundo. Cumple WCAG 1.4.13: se puede pasar el ratón por encima
 * sin que se cierre y Escape la oculta. Si no cabe en la vista del selector, se desplaza hacia
 * dentro y la flecha sigue apuntando al botón.
 */

import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import { t } from '../core/translate.js?v=20261105120000';

const FILTER_SELECTOR = '.presenter-filter';
const TIP_SELECTOR = '.presenter-filter-tip';
const DISMISSED_CLASS = 'is-tip-dismissed';
const TIP_EDGE_MARGIN_PX = 12;
const INACTIVE_BUTTON_STYLE = 'background:rgb(15 23 42 / 0.6);color:#fff;';

/**
 * Orden y colores de los filtros: el orden es el de los tipos del Catálogo (Trivial, personalizados,
 * mezclas, bancos); el color es el del botón activo y el del borde de su explicación.
 */
const PRESENTER_FILTERS = [
    {
        filter: 'Trivial',
        key: 'trivial',
        icon: 'fa-dice',
        label: 'Trivial',
        color: '#b42d2c',
        activeText: '#fff',
        tipTitle: 'Trivial XiRo!',
        tipText: 'Tablero por equipos con hasta 6 categorías; cada acierto suma porciones.'
    },
    {
        filter: 'Juego Personalizado',
        key: 'custom',
        icon: 'fa-star',
        label: 'Personalizados',
        color: '#0f766e',
        activeText: '#fff',
        tipTitle: 'Juegos personalizados',
        tipText: 'Tú eliges cada pregunta y su orden, y puedes intercalar diapositivas.'
    },
    {
        filter: 'Juego',
        key: 'games',
        icon: 'fa-gamepad',
        label: 'Juegos',
        color: '#557400',
        activeText: '#fff',
        tipTitle: 'Mezclas',
        tipText: 'Preguntas al azar de varios bancos: cada partida sale distinta.'
    },
    {
        filter: 'Banco',
        key: 'banks',
        icon: 'fa-database',
        label: 'Bancos',
        color: '#f9b518',
        activeText: '#1a1a1a',
        tipTitle: 'Bancos de preguntas',
        tipText: 'Las preguntas de un solo banco, en orden o barajadas según sus ajustes.'
    },
    {
        filter: 'todos',
        key: 'all',
        icon: 'fa-th',
        label: 'Todos',
        color: '#f9b518',
        tipColor: '#0f172a',
        activeText: '#1a1a1a',
        tipTitle: 'Todo el catálogo',
        tipText: 'Personalizados, mezclas, bancos y Trivial juntos, sin filtrar.'
    }
];

/**
 * Un filtro con su botón y su explicación (hermana del botón, para no entrar en su nombre accesible).
 * @param {Object} spec - Entrada de PRESENTER_FILTERS
 * @param {boolean} isActive - Si es el filtro elegido
 * @returns {string} HTML
 */
function filterButtonHtml(spec, isActive) {
    const tipId = `presenter-filter-tip-${spec.key}`;
    const buttonStyle = isActive ? `background:${spec.color};color:${spec.activeText};` : INACTIVE_BUTTON_STYLE;
    const prefix = `presenter.selector.filter.${spec.key}`;
    return `
        <span class="presenter-filter" style="--filter-tip-color:${spec.tipColor || spec.color};">
            <button type="button" data-presenter-action="change-filter" data-filter="${escapeHtml(spec.filter)}"
                    aria-describedby="${tipId}" aria-pressed="${isActive}"
                    class="px-6 py-3 rounded-full font-bold uppercase transition shadow-md ${isActive ? 'scale-110 shadow-lg' : ''}"
                    style="${buttonStyle}">
                <i class="fas ${spec.icon} mr-2" aria-hidden="true"></i>${escapeHtml(t(prefix, spec.label))}
            </button>
            <span id="${tipId}" role="tooltip" class="presenter-filter-tip">
                <strong class="presenter-filter-tip-title">${escapeHtml(t(`${prefix}.tip_title`, spec.tipTitle))}</strong>
                ${escapeHtml(t(`${prefix}.tip`, spec.tipText))}
            </span>
        </span>`;
}

/**
 * Fila de filtros del selector de juegos.
 * @param {string} activeFilter - Valor de data-filter del filtro elegido
 * @returns {string} HTML
 */
export function filterButtonsHtml(activeFilter) {
    const buttons = PRESENTER_FILTERS.map(spec => filterButtonHtml(spec, spec.filter === activeFilter)).join('');
    return `<div class="presenter-filters flex gap-3 mb-8 flex-wrap justify-center">${buttons}</div>`;
}

/**
 * Desplaza la explicación para que no se corte contra los bordes de la vista del selector.
 * @param {HTMLElement} filterElement - Contenedor .presenter-filter
 */
function keepTipInsideView(filterElement) {
    const tip = filterElement.querySelector(TIP_SELECTOR);
    const view = filterElement.closest('[data-presenter-view]') || document.documentElement;
    if (!tip) return;
    filterElement.style.setProperty('--filter-tip-shift', '0px');
    const tipBox = tip.getBoundingClientRect();
    const viewBox = view.getBoundingClientRect();
    const overflowLeft = viewBox.left + TIP_EDGE_MARGIN_PX - tipBox.left;
    const overflowRight = tipBox.right - (viewBox.right - TIP_EDGE_MARGIN_PX);
    const shift = overflowLeft > 0 ? overflowLeft : overflowRight > 0 ? -overflowRight : 0;
    filterElement.style.setProperty('--filter-tip-shift', `${Math.round(shift)}px`);
}

let currentFilterElement = null;

/** Al entrar en otro filtro: recoloca su explicación y deja ver de nuevo la que se cerró con Escape. */
function handleFilterEnter(event) {
    const filterElement = event.target instanceof Element ? event.target.closest(FILTER_SELECTOR) : null;
    if (filterElement === currentFilterElement) return;
    currentFilterElement?.classList.remove(DISMISSED_CLASS);
    currentFilterElement = filterElement;
    if (filterElement) keepTipInsideView(filterElement);
}

/** Escape oculta la explicación abierta sin mover el ratón ni el foco. */
function handleEscape(event) {
    if (event.key === 'Escape' && currentFilterElement) currentFilterElement.classList.add(DISMISSED_CLASS);
}

let areFilterTipsInstalled = false;

/**
 * Activa el desplazamiento y el cierre con Escape de las explicaciones. Se puede llamar en cada
 * repintado: los escuchadores van en el documento y solo se ponen una vez.
 */
export function installFilterTips() {
    if (areFilterTipsInstalled) return;
    areFilterTipsInstalled = true;
    document.addEventListener('mouseover', handleFilterEnter);
    document.addEventListener('focusin', handleFilterEnter);
    document.addEventListener('keydown', handleEscape);
}
