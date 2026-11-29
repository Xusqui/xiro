/**
 * @fileoverview Lobby del presentador en modo individual: con muchos jugadores, el lobby
 * pasa a la columna del QR (#p-list.lobby-dense, css/presenter-team-lobby.css) y, si aun
 * así no caben, la letra de los chips baja hasta que caben todos en el cuadro de jugadores
 * (#players-zone). En modo equipos (#p-list.team-grid) manda presenter-team-lobby.js.
 */

import { largestFit } from './presenter-team-lobby.js?v=20261129120000';

const MIN_PX = 12;
const FIT_STEPS = 7;
let frame = 0;
let resizeTimer = 0;

function overflows(zone) {
    return zone.scrollHeight > zone.clientHeight + 1;
}

/**
 * Con pocos jugadores, la distribución de siempre. Si no caben, columna del QR
 * (lobby-dense) y, si tampoco, --lobby-chip-size al mayor tamaño con el que caben.
 */
export function fitLobbyChips() {
    const zone = document.getElementById('players-zone');
    const pList = document.getElementById('p-list');
    if (!zone || !pList || pList.classList.contains('team-grid')) return;

    pList.style.removeProperty('--lobby-chip-size');
    pList.classList.remove('lobby-dense');
    const firstChip = pList.querySelector('[data-nickname]');
    if (!firstChip || !overflows(zone)) return;

    // Sala llena: primero la columna del QR, que da a los jugadores toda la altura
    pList.classList.add('lobby-dense');
    if (!overflows(zone)) return;

    const cssSize = parseFloat(getComputedStyle(firstChip).fontSize) || 28;
    const size = largestFit(MIN_PX, Math.max(MIN_PX, cssSize), FIT_STEPS, px => {
        pList.style.setProperty('--lobby-chip-size', `${px}px`);
        return !overflows(zone);
    });
    pList.style.setProperty('--lobby-chip-size', `${size}px`);
}

/** Un solo ajuste por fotograma aunque entren muchos jugadores seguidos. */
export function scheduleLobbyChipsFit() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
        frame = 0;
        fitLobbyChips();
    });
}

window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(scheduleLobbyChipsFit, 150);
});
