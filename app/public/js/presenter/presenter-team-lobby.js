/**
 * @fileoverview Lobby del presentador en modo equipos: rejilla de equipos que llena la
 * pantalla junto a la columna del QR (css/presenter-team-lobby.css) y chips de jugador
 * con la letra ajustada para que quepan todos los jugadores de cada equipo.
 */

import { escapeHtml } from '../core/sanitize.js?v=20260922172926';

const CHIP_MIN_PX = 11;
const CHIP_MAX_PX = 28;
const FIT_STEPS = 7;
const MAX_COLUMNS = 4;

// Columnas × filas por número de equipos, para el hueco junto a la columna del QR (16:9)
const GRID_SHAPES = [null, [1, 1], [2, 1], [3, 1], [2, 2], [3, 2], [3, 2], [4, 2], [4, 2], [3, 3], [4, 3]];

const TEAM_COLOR_CLASSES = {
    red: 'bg-red-600',
    blue: 'bg-blue-600',
    green: 'bg-green-600',
    yellow: 'bg-yellow-500',
    purple: 'bg-purple-600',
    pink: 'bg-pink-600',
    orange: 'bg-orange-600',
    cyan: 'bg-cyan-600',
    lime: 'bg-lime-500',
    brown: 'bg-brown-600'
};

let frame = 0;
let resizeTimer = 0;

/**
 * Columnas y filas de la rejilla de equipos.
 * @param {number} count - Número de equipos
 * @returns {{cols: number, rows: number}} Forma de la rejilla
 */
export function teamGridShape(count) {
    const teams = Math.max(1, Math.floor(Number(count) || 0));
    if (teams < GRID_SHAPES.length) {
        const [cols, rows] = GRID_SHAPES[teams];
        return { cols, rows };
    }
    return { cols: MAX_COLUMNS, rows: Math.ceil(teams / MAX_COLUMNS) };
}

/**
 * Mayor tamaño entre min y max para el que fitsAt(tamaño) es cierto (búsqueda binaria).
 * @param {number} min - Tamaño mínimo
 * @param {number} max - Tamaño máximo
 * @param {number} steps - Iteraciones de la búsqueda
 * @param {(size: number) => boolean} fitsAt - Cierto si con ese tamaño cabe todo
 * @returns {number} Tamaño redondeado hacia abajo; min si no cabe nunca
 */
export function largestFit(min, max, steps, fitsAt) {
    if (fitsAt(max)) return max;
    let low = min;
    let high = max;
    for (let i = 0; i < steps; i++) {
        const mid = (low + high) / 2;
        if (fitsAt(mid)) low = mid;
        else high = mid;
    }
    return Math.floor(low);
}

function playersLabel(count) {
    const word =
        count === 1
            ? _t('presenter.players_panel.player_word_single', null, 'jugador')
            : _t('presenter.players_panel.player_word_plural', null, 'jugadores');
    // Solo el número a la vista (cabe junto al nombre); la palabra, para lectores de pantalla
    return `${count}<span class="sr-only"> ${escapeHtml(word)}</span>`;
}

function playerChipHtml(nickname) {
    const safeNick = escapeHtml(nickname);
    return `<div class="avatar-card team-chip" data-nickname="${safeNick}"><div data-avatar-of="${safeNick}">${safeNick}</div></div>`;
}

// Equipo «Oyente»: contesta, pero no entra en el ránking
function listenerBadgeHtml(team) {
    if (!team || team.isListener !== true) return '';
    return `<span class="team-card-listener">${escapeHtml(_t('presenter.team.listener', null, 'Oyente'))}</span>`;
}

/**
 * HTML de la tarjeta de un equipo: nombre, etiqueta «Oyente» si lo es, número de jugadores y un chip por jugador.
 * @param {{name: string, color: string, players: string[]}} team - Equipo del teamConfig
 * @returns {string} HTML con todo el texto escapado
 */
export function teamCardHtml(team) {
    const players = Array.isArray(team.players) ? team.players : [];
    const colorClass = TEAM_COLOR_CLASSES[team.color] || 'bg-plum-600';
    const waiting = escapeHtml(_t('presenter.lobby.waiting', null, 'Esperando jugadores...'));
    const chips = players.length ? players.map(nick => playerChipHtml(nick)).join('') : `<p class="team-card-empty">${waiting}</p>`;
    return `<article class="team-card ${colorClass}">
        <header class="team-card-head">
            <h3 class="team-card-name">${escapeHtml(String(team.name || '').toUpperCase())}</h3>
            ${listenerBadgeHtml(team)}
            <span class="team-card-count">${playersLabel(players.length)}</span>
        </header>
        <div class="team-card-players">${chips}</div>
    </article>`;
}

/**
 * Marca #p-list como rejilla de equipos (el CSS reordena el lobby con :has) y fija
 * sus columnas y filas. Conserva la letra ya ajustada para no parpadear al repintar.
 * @param {HTMLElement} pList - Contenedor #p-list
 * @param {number} teamCount - Número de equipos
 */
export function applyTeamGrid(pList, teamCount) {
    const { cols, rows } = teamGridShape(teamCount);
    const chipSize = pList.style.getPropertyValue('--team-chip-size');
    pList.removeAttribute('style');
    pList.className = 'team-grid';
    pList.style.setProperty('--team-cols', String(cols));
    pList.style.setProperty('--team-rows', String(rows));
    if (chipSize) pList.style.setProperty('--team-chip-size', chipSize);
}

function anyListOverflows(pList) {
    return [...pList.querySelectorAll('.team-card-players')].some(list => list.scrollHeight > list.clientHeight + 1);
}

/**
 * Ajusta --team-chip-size al mayor tamaño con el que caben los jugadores de todos los equipos.
 * @param {HTMLElement} pList - Rejilla de equipos
 */
export function fitTeamChips(pList) {
    if (!pList || !pList.querySelector('.team-card-players')) return;
    const size = largestFit(CHIP_MIN_PX, CHIP_MAX_PX, FIT_STEPS, px => {
        pList.style.setProperty('--team-chip-size', `${px}px`);
        return !anyListOverflows(pList);
    });
    pList.style.setProperty('--team-chip-size', `${size}px`);
}

/** Un solo ajuste por fotograma aunque entren muchos jugadores seguidos. */
export function scheduleTeamChipsFit() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
        frame = 0;
        const pList = document.getElementById('p-list');
        if (pList && pList.classList.contains('team-grid')) fitTeamChips(pList);
    });
}

window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(scheduleTeamChipsFit, 150);
});
