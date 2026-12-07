/**
 * @fileoverview HTML de una pregunta en la pantalla del presentador, por secciones.
 * Lo usa renderPregunta (presenter-game-ui.js).
 */

import { renderWordScramblePresenter } from './presenter-wordscramble-layout.js?v=20260922172926';
import { renderMatchingPresenter } from './presenter-matching-layout.js?v=20260922172926';
import { renderWordSearchPresenter } from './presenter-wordsearch-layout.js?v=20260922172926';
import { renderFillBlanksPresenter } from './presenter-fillblanks-layout.js?v=20260922172926';
import { renderWordCloudPresenter } from './presenter-wordcloud-layout.js?v=20260922172926';
import { nextButtonLabel } from './presenter-reveal.js?v=20260922172926';
import { numericHintOf } from './presenter-numeric-layout.js?v=20260922172926';
import { hotspotMediaHtml, hotspotDevicesNoteHtml } from './presenter-hotspot.js?v=20261119180000';
import { triangleMediaHtml, triangleDevicesNoteHtml } from './presenter-triangle.js?v=20261207120000';
import { escapeHtml, sanitizeResourceUrl } from '../core/sanitize.js?v=20260922172926';

const OPTION_COLORS = ['bg-red-500', 'bg-blue-500', 'bg-yellow-500', 'bg-green-500', 'bg-plum-500', 'bg-pink-500'];

/** Qué muestra la pregunta según su tipo y su contenido multimedia. */
export function describeQuestion(q) {
    const tipoContenido = q.tipo_contenido || 'texto';
    const urlRecurso = q.url_recurso || null;
    const tieneImagen = Boolean(tipoContenido === 'imagen' && urlRecurso);
    const esNumerica = q.question_type === 'numeric_approximation';
    const esWordScramble = q.question_type === 'word_scramble';
    const esWordSearch = q.question_type === 'word_search';
    const esFillBlanks = q.question_type === 'fill_blanks';
    const esWordCloud = q.question_type === 'word_cloud';
    // Con imagen principal, matching sigue la regla general: opciones en los móviles
    const esMatching = q.question_type === 'matching' && !tieneImagen;
    return {
        urlRecurso,
        questionImageUrl: q.question_image_url || null,
        tieneImagen,
        tieneAudio: Boolean(tipoContenido === 'audio' && urlRecurso),
        tieneImagenEnunciado: Boolean(!tieneImagen && q.question_image_url),
        esNumerica,
        esWordScramble,
        esWordSearch,
        esFillBlanks,
        esWordCloud,
        esMultipleChoice: q.question_type === 'multiple_choice',
        esSurveyMultiple: q.question_type === 'survey_multiple',
        esHotspot: q.question_type === 'hotspot',
        esTriangle: q.question_type === 'triangle',
        esMatching,
        mostrarOpciones:
            !tieneImagen &&
            !esNumerica &&
            !esWordScramble &&
            !esWordSearch &&
            !esFillBlanks &&
            !esWordCloud &&
            !esMatching &&
            q.question_type !== 'triangle'
    };
}

function headerHtml(q, totalPlayers) {
    return `
            <div class="grid items-center mb-6" style="grid-template-columns: 1fr auto 1fr;">
                <div class="flex items-center gap-3 justify-self-start">
                    <img src="/images/minilogo.svg" alt="XiRo!" class="w-16">
                </div>
                <div class="flex items-center gap-3 justify-self-center">
                    <div id="timer" data-presenter-action="toggle-timer" class="stage-timer w-16 h-16 rounded-full border-4 border-red-800 flex items-center justify-center text-3xl font-black italic cursor-pointer" title="Clic para pausar/reanudar">${Number(q.time_limit) || 20}</div>
                    <button id="btn-reveal-answer" data-presenter-action="reveal-answer" class="stage-reveal-btn rounded-2xl px-5 py-3 font-black text-white uppercase shadow-xl">
                        ${_t('presenter.game.reveal_answer', null, 'Revelar respuesta')}
                    </button>
                </div>
                <div class="stage-answer-count jungle-veil text-2xl font-black italic justify-self-end" style="margin-right: 7rem;">${_t('presenter.game.answers_label', null, 'RESPUESTAS:')} <span id="ans-count">0</span> / <span id="ans-total">${totalPlayers}</span></div>
            </div>`;
}

function multipleChoiceBadgeHtml() {
    return `
                <div class="flex justify-center mb-4">
                    <div class="bg-plum-600 text-white px-6 py-2 rounded-full font-bold text-lg uppercase tracking-wide shadow-lg border-2 border-white/30">
                        ${_t('presenter.game.multiple_choice_label', null, 'Selección múltiple')}
                    </div>
                </div>`;
}

/** Encuesta de selección múltiple: al revelar se añade a su lado cuántos respondieron. */
function surveyMultipleBadgeHtml() {
    return `
                <div id="sm-badge-row" class="flex justify-center items-center gap-3 mb-4">
                    <div class="bg-blue-600 text-white px-6 py-2 rounded-full font-bold text-lg uppercase tracking-wide shadow-lg border-2 border-white/30">
                        <i class="fas fa-square-poll-horizontal mr-2" aria-hidden="true"></i>${_t('presenter.game.survey_multiple_label', null, 'Encuesta de selección múltiple')}
                    </div>
                </div>`;
}

/** Imagen principal o reproductor de audio de la pregunta. */
function mediaHtml(view, q) {
    // Toca la imagen: la imagen en su escenario, donde se dibujan el área y los toques al revelar
    if (view.esHotspot && view.tieneImagen) return hotspotMediaHtml(q);
    // El Triángulo: su hueco siempre está; la imagen lo ocupa mientras se responde y el audio va debajo
    if (view.esTriangle) {
        const image = view.tieneImagen ? sanitizeResourceUrl(view.urlRecurso) : null;
        return triangleMediaHtml(q, image) + audioHtml(view);
    }
    if (view.tieneImagen && !view.esWordScramble) {
        return `
                <div class="stage-question-media flex-1 flex items-center justify-center mb-6 px-6">
                    <img src="${sanitizeResourceUrl(view.urlRecurso)}" alt="Pregunta" class="stage-question-image max-w-full max-h-full object-contain rounded-3xl shadow-2xl">
                </div>`;
    }
    return audioHtml(view);
}

/** Reproductor de audio de la pregunta, o '' si no tiene. */
function audioHtml(view) {
    if (!view.tieneAudio) return '';
    return `
                <div class="flex justify-center mb-6">
                    <div class="bg-plum-600/20 backdrop-blur-lg rounded-3xl p-8 border-2 border-red-800 shadow-2xl">
                        <div class="flex items-center gap-4 mb-4">
                            <i class="fas fa-volume-up text-6xl text-plum-400"></i>
                            <div class="text-white">
                                <p class="text-2xl font-black italic">${_t('presenter.game.audio_playing', null, 'AUDIO EN REPRODUCCIÓN')}</p>
                                <p class="text-sm text-plum-300">${_t('presenter.game.listen_carefully', null, 'Escucha atentamente')}</p>
                            </div>
                        </div>
                        <audio id="question-audio" autoplay controls class="w-full">
                            <source src="${sanitizeResourceUrl(view.urlRecurso)}" type="audio/mpeg">
                            ${_t('presenter.game.no_audio_support', null, 'Tu navegador no soporta audio.')}
                        </audio>
                    </div>
                </div>`;
}

function statementImageHtml(view) {
    if (!view.tieneImagenEnunciado) return '';
    return `
                <div class="flex justify-center mb-4">
                    <img src="${sanitizeResourceUrl(view.questionImageUrl)}" alt="Imagen enunciado" class="max-h-52 object-contain rounded-2xl shadow-xl border-2 border-white/20">
                </div>`;
}

function optionsGridHtml(q, view) {
    const options = (q.options || [])
        .map(
            (opt, i) => `
                    <div id="opt-${i}" class="${OPTION_COLORS[i]} relative rounded-[30px] p-6 flex items-center shadow-2xl border-b-8 border-black/20 h-full transition duration-500">
                        <span class="bg-black/20 w-16 h-16 rounded-xl flex items-center justify-center text-4xl font-black mr-6 border-2 border-white/20 italic text-white">${i + 1}</span>
                        ${opt.option_image_url ? `<img src="${sanitizeResourceUrl(opt.option_image_url)}" alt="" class="max-h-[120px] max-w-[120px] object-contain rounded-xl mr-3 shrink-0">` : ''}
                        <span class="option-text font-black text-white break-words" style="flex: 1; overflow-wrap: break-word; hyphens: auto; line-height: 1.1;">${escapeHtml(opt.optionText)}</span>
                    </div>`
        )
        .join('');
    return `
            <div id="options-grid" class="grid grid-cols-2 gap-4 flex-1 pb-14 ${!view.mostrarOpciones ? 'hidden' : ''}" style="grid-auto-rows: minmax(0, 1fr); min-height: 0;">
                ${options}
            </div>`;
}

/** Pista de la numérica, junto a la instrucción: los jugadores la ven en su móvil. */
function numericHintHtml(q) {
    const hint = numericHintOf(q);
    const text = hint || _t('player.numeric.hint_fallback', null, 'El presentador no quiere dar pistas');
    return `
                        <div class="mt-6 pt-6 border-t border-white/20">
                            <p class="text-lg text-white/70 mb-2"><i class="fas fa-lightbulb text-green-300 mr-2" aria-hidden="true"></i>${_t('player.numeric.hint_label', null, 'Pista')}</p>
                            <p class="text-3xl font-semibold leading-snug ${hint ? 'text-white' : 'text-white/60'}">${escapeHtml(text)}</p>
                        </div>`;
}

/** Numérica con imagen: la imagen ocupa el centro y la pista va debajo, sin tapar nada. */
function numericImageHintHtml(q) {
    const hint = numericHintOf(q);
    const text = hint || _t('player.numeric.hint_fallback', null, 'El presentador no quiere dar pistas');
    return `
                <div class="pb-8 flex justify-center">
                    <div class="numeric-stage-card rounded-2xl px-8 py-4 max-w-4xl text-center">
                        <p class="text-base text-white/70 mb-1"><i class="fas fa-lightbulb text-green-300 mr-2" aria-hidden="true"></i>${_t('player.numeric.hint_label', null, 'Pista')}</p>
                        <p class="text-2xl font-semibold leading-snug ${hint ? 'text-white' : 'text-white/60'}">${escapeHtml(text)}</p>
                    </div>
                </div>`;
}

function numericAreaHtml(q) {
    return `
                <div class="flex-1 pb-6 flex items-center justify-center">
                    <div class="numeric-stage-card rounded-3xl p-12 shadow-2xl text-center">
                        <i class="fas fa-hashtag text-6xl mb-4 text-green-300" aria-hidden="true"></i>
                        <p class="text-2xl font-black italic text-green-300 mb-2">${_t('presenter.game.numeric_question', null, 'PREGUNTA NUMÉRICA')}</p>
                        <p class="text-xl text-white mb-4">${_t('presenter.game.players_write_number', null, 'Los jugadores escriben un número entero')}</p>
                        ${numericHintHtml(q)}
                        <div class="mt-6 pt-6 border-t border-white/20">
                            <p id="numeric-answer-note" class="text-base text-white/90 mb-2">${_t('presenter.game.answer_on_reveal', null, 'La respuesta correcta se mostrará al revelar')}</p>
                            <p class="text-sm text-white/80 mt-2">${_t('presenter.game.points_by_proximity', null, 'Los puntos se calculan según proximidad')}</p>
                        </div>
                    </div>
                </div>`;
}

/** Zona bajo la rejilla: numérica, anagrama, tablero de matching o aviso de que las opciones están en los móviles. */
function answerAreaHtml(q, view) {
    if (view.esNumerica) return view.tieneImagen ? numericImageHintHtml(q) : numericAreaHtml(q);
    if (view.esWordScramble) return renderWordScramblePresenter(q);
    if (view.esWordSearch) return renderWordSearchPresenter(q);
    if (view.esFillBlanks) return renderFillBlanksPresenter(q);
    if (view.esWordCloud) return renderWordCloudPresenter(q);
    if (view.esMatching) return renderMatchingPresenter(q);
    if (view.esHotspot) return hotspotDevicesNoteHtml();
    if (view.esTriangle) return triangleDevicesNoteHtml();
    if (view.mostrarOpciones) return '';
    return `
                <div class="stage-devices-note pb-14 text-center">
                    <p class="jungle-veil inline-block px-6 py-3 text-white text-2xl italic">
                        <i class="fas fa-mobile-alt mr-2" aria-hidden="true"></i>
                        ${_t('presenter.game.players_see_devices', null, 'Los jugadores ven las opciones en sus dispositivos')}
                    </p>
                </div>`;
}

function nextButtonHtml() {
    const [label, icon] = nextButtonLabel();
    return `
            <button id="btn-next" data-presenter-action="next-question" class="hidden fixed bottom-10 right-10 bg-white text-slate-900 px-10 py-5 rounded-3xl font-black text-2xl shadow-2xl hover:bg-plum-600 hover:text-white transition italic uppercase" style="z-index: 10000;">
                ${label}
                <i class="fas ${icon} ml-2"></i>
            </button>`;
}

/** Enunciado: en «Completa la frase» la frase con casillas ES el contenido (ver answerAreaHtml). */
function titleHtml(q, view) {
    if (view.esFillBlanks) return '';
    const titleMargin = view.tieneImagen && !view.esWordScramble ? '4' : '8';
    return `<h1 id="question-title" class="stage-question-title font-black text-center italic mb-${titleMargin}" style="line-height: 1.2;">${escapeHtml(q.question_text)}</h1>`;
}

/** HTML completo de la pregunta para #lobby-main. */
export function questionHtml(q, view, totalPlayers) {
    return `
        <div class="h-full w-full flex flex-col">
            ${headerHtml(q, totalPlayers)}
            ${titleHtml(q, view)}
            ${view.esMultipleChoice ? multipleChoiceBadgeHtml() : ''}
            ${view.esSurveyMultiple ? surveyMultipleBadgeHtml() : ''}
            ${mediaHtml(view, q)}
            ${statementImageHtml(view)}
            ${optionsGridHtml(q, view)}
            ${answerAreaHtml(q, view)}
            ${nextButtonHtml()}
        </div>`;
}
