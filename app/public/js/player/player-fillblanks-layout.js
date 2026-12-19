import { getNickname } from './player-state.js?v=20260922172926';
import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import * as state from './player-fillblanks-state.js?v=20260922172926';
import { isTeamFillBlanks } from './player-fillblanks-team.js?v=20260922172926';

const HINT_COSTS = [30, 30, 15];
const MAX_HINTS = 3;

function fb() {
    return window.XiroFillBlanks;
}

function blankStates() {
    const s = state.getFillBlanksState();
    return s.lengths.map((_, i) => (state.isLocked(i) ? 'fb-blank--ok fb-blank--locked' : ''));
}

export function hintButtonHtml(i) {
    const used = state.getFillBlanksState().hints[i];
    const locked = state.isLocked(i);
    const cost = HINT_COSTS[Math.min(used, MAX_HINTS - 1)];
    const exhausted = used >= MAX_HINTS;
    const label = exhausted
        ? _t('player.fillblanks.hint_none', null, 'Sin pistas')
        : _t('player.fillblanks.hint_cost', { pct: cost }, 'Pista −{pct} %');
    return `<button type="button" class="fb-hint-btn" data-hint="${i}" ${locked || exhausted ? 'disabled' : ''}
                aria-label="${escapeHtml(_t('player.fillblanks.hint_aria', { n: i + 1 }, 'Pista para el hueco {n}'))}">
                <span class="fb-hint-btn__num">${i + 1}</span>
                <span class="${exhausted ? '' : 'fb-hint-btn__cost'}">${escapeHtml(label)}</span>
            </button>`;
}

export function layoutHtml(pregunta) {
    const s = state.getFillBlanksState();
    const letters = s.lengths.map((_, i) => state.mergedWord(i));
    return `
        <div class="h-dvh w-screen flex flex-col bg-slate-900 overflow-hidden">
            <div class="bg-plum-600 relative px-3 py-2 text-center shrink-0" data-player-timer-slot>
                <p class="text-white font-black text-base uppercase">${escapeHtml(getNickname())}</p>
            </div>
            <div class="fb-play">
                <div class="fb-play__card">
                    ${fb().sanitizeSentenceHtml(pregunta.question_text, s.lengths, { letters, states: blankStates(), sizeClass: 'fb-sentence--player' })}
                </div>
                <p class="fb-play__help">${
    isTeamFillBlanks()
        ? _t(
            'player.fillblanks.help_team',
            null,
            'Toca un hueco y escribe. Cada palabra se comprueba al completarla y vale para todo el equipo.'
        )
        : _t(
            'player.fillblanks.help',
            null,
            'Toca un hueco y escribe la palabra. Envía cuando tengas todas las que sepas.'
        )
}</p>
                <div class="fb-hints">${s.lengths.map((_, i) => hintButtonHtml(i)).join('')}</div>
            </div>
            <div class="px-3 py-2 bg-slate-900/60 border-t border-white/10">
                <button id="fb-submit" class="w-full bg-emerald-500 hover:bg-emerald-600 text-white py-3 rounded-xl font-black uppercase text-base shadow-lg transition active:scale-95">
                    <i class="fas fa-paper-plane mr-2"></i>${_t('player.fillblanks.submit', null, 'Enviar')}
                </button>
            </div>
        </div>
    `;
}

