/**
 * @fileoverview Pantalla de «El Triángulo» en el móvil: el enunciado y el área para repartir.
 * Estilos en css/triangle.css.
 */

import { getNickname, setHaRespondido, setCanAnswer, setCurrentSlideType } from './player-state.js?v=20260922172926';
import { getResponsiveFontClass } from './player-question-utils.js?v=20260922172926';
import { escapeHtml } from '../core/sanitize.js?v=20260922172926';
import { t } from '../core/translate.js?v=20261105120000';
import { startTriangle, setTriangleMix } from './player-triangle-state.js?v=20261207120000';

/**
 * Pantalla de la pregunta «El Triángulo».
 * @param {Object} pregunta - Pregunta saneada (triangle_labels, sin la receta)
 */
export function renderizarPreguntaTriangle(pregunta) {
    setHaRespondido(false);
    setCanAnswer(true);
    setCurrentSlideType('triangle');
    startTriangle(pregunta.triangle_labels);

    document.body.innerHTML = _tHtml(`
        <div class="h-dvh w-screen flex flex-col bg-slate-900 overflow-hidden">
            <div class="bg-plum-600 relative px-3 py-2 text-center shrink-0" data-player-timer-slot>
                <p class="text-white font-black text-base uppercase">${escapeHtml(getNickname())}</p>
            </div>
            <div class="bg-white p-3 border-b-8 border-plum-600 text-slate-800 text-center max-h-[20vh] flex items-center justify-center shrink-0 overflow-y-auto">
                <h2 class="${getResponsiveFontClass(pregunta.question_text)} font-black italic hyphens-auto" lang="es">${escapeHtml(pregunta.question_text)}</h2>
            </div>
            <p class="text-center text-xs font-bold uppercase tracking-widest text-red-300 pt-2 shrink-0">${t('player.triangle.instructions', 'Coloca el punto: cuanto más cerca de un ingrediente, más tiene')}</p>
            <div class="flex-1 min-h-0 flex items-center justify-center p-3">
                <div id="tri-pad" class="tri-pad-box" tabindex="0" role="group" aria-label="${t('player.triangle.aria_label', 'Área para repartir ingredientes')}"></div>
            </div>
            <div class="p-3 bg-slate-900/60 border-t border-white/10 shrink-0">
                <button id="tri-submit" disabled class="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white py-4 rounded-2xl font-black uppercase text-xl shadow-lg transition active:scale-95">
                    <i class="fas fa-paper-plane mr-2" aria-hidden="true"></i>${t('player.triangle.submit', 'Enviar')}
                </button>
            </div>
        </div>
    `);

    const pad = document.getElementById('tri-pad');
    const submit = document.getElementById('tri-submit');
    window.XiroTriangleView.attachPad(pad, {
        labels: pregunta.triangle_labels,
        hint: t('player.triangle.touch', 'Toca dentro'),
        onMix: (mix) => {
            setTriangleMix(mix);
            submit.disabled = false;
        }
    });
    submit.addEventListener('click', () => window.enviarRespuestaTriangle());
}
