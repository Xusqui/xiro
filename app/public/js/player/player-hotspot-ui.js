/**
 * @fileoverview Pantalla de «Toca la imagen» (hotspot) en el móvil: el enunciado y la imagen; tocar
 * pone una chincheta (se puede mover tocando otra vez) y «Enviar» manda el toque. El área nunca llega
 * al móvil antes de revelar. Dos dedos amplían la imagen y uno mueve la imagen ampliada: el zoom lo hace
 * XiRo! porque Chrome de Android desactiva el suyo a pantalla completa (player-fullscreen.js).
 * Estilos en css/hotspot.css.
 */

import { getNickname, setHaRespondido, setCanAnswer, setCurrentSlideType } from './player-state.js?v=20260922172926';
import { getResponsiveFontClass } from './player-question-utils.js?v=20260922172926';
import { startHotspot, setHotspotTap, getHotspotTap } from './player-hotspot-state.js?v=20261119180000';
import { viewTransform } from './player-canvas-zoom-math.js?v=20261114100000';
import { attachZoomGestures } from './player-zoom-gestures.js?v=20270101120000';
import { escapeHtml, sanitizeResourceUrl } from '../core/sanitize.js?v=20260922172926';
import { t } from '../core/translate.js?v=20261105120000';

// Giro de la chincheta propia (.hs-pin--own en hotspot.css)
const OWN_PIN_ROTATION = 'rotate(35deg)';

let imageZoom = null;
let zoomScale = 1;

/** La chincheta mide lo mismo con cualquier zoom: ampliada taparía justo lo que se quiere afinar. */
function keepPinSize(stage) {
    const pin = stage.querySelector('.hs-pin');
    if (pin) pin.style.transform = `${OWN_PIN_ROTATION} scale(${1 / zoomScale})`;
}

/** Mete la imagen y sus marcas en una capa que se amplía; el escenario queda como ventana fija. */
function wrapInZoomLayer(stage) {
    const layer = document.createElement('div');
    layer.className = 'hs-zoom-layer';
    layer.append(...stage.childNodes);
    stage.appendChild(layer);
    return layer;
}

/** Los gestos valen en toda la zona central: en una imagen pequeña no caben dos dedos. */
function enableImageZoom(stage, gestureArea) {
    const layer = wrapInZoomLayer(stage);
    imageZoom = attachZoomGestures({
        surface: gestureArea,
        size: () => ({ w: stage.clientWidth, h: stage.clientHeight }),
        toPoint: event => {
            const rect = stage.getBoundingClientRect();
            return { x: event.clientX - rect.left, y: event.clientY - rect.top };
        },
        onView: view => {
            zoomScale = view.scale;
            layer.style.transform = viewTransform(view);
            keepPinSize(stage);
        }
    });
    imageZoom.reset();
    // Al girar el móvil la imagen cambia de tamaño y la vista anterior ya no encaja
    if (typeof ResizeObserver === 'function') new ResizeObserver(imageZoom.reset).observe(stage);
}

function drawPin() {
    const stage = document.getElementById('hs-question');
    const tap = getHotspotTap();
    if (!stage || !tap) return;
    stage.querySelector('.hs-pin')?.remove();
    const img = stage.querySelector('.hs-stage__img');
    img.insertAdjacentHTML('afterend', window.XiroHotspotView.pinHtml(tap, 'own'));
    keepPinSize(stage);
    const submit = document.getElementById('hs-submit');
    if (submit) submit.disabled = false;
}

function onStageClick(event) {
    // Mover o ampliar la imagen no pone la chincheta
    if (!imageZoom.wasLastGestureTap()) return;
    const img = event.currentTarget.querySelector('.hs-stage__img');
    const point = window.XiroHotspotView.pointFromClick(img.getBoundingClientRect(), event.clientX, event.clientY);
    if (!point) return;
    setHotspotTap(point);
    drawPin();
}

/**
 * Pantalla de la pregunta «Toca la imagen».
 * @param {Object} pregunta - Pregunta saneada (sin el área)
 */
export function renderizarPreguntaHotspot(pregunta) {
    setHaRespondido(false);
    setCanAnswer(true);
    setCurrentSlideType('hotspot');
    startHotspot(sanitizeResourceUrl(pregunta.url_recurso || ''));

    document.body.innerHTML = _tHtml(`
        <div class="h-dvh w-screen flex flex-col bg-slate-900 overflow-hidden">
            <div class="bg-plum-600 relative px-3 py-2 text-center shrink-0" data-player-timer-slot>
                <p class="text-white font-black text-base uppercase">${escapeHtml(getNickname())}</p>
            </div>
            <div class="bg-white p-3 border-b-8 border-plum-600 text-slate-800 text-center max-h-[20vh] flex items-center justify-center shrink-0 overflow-y-auto">
                <h2 class="${getResponsiveFontClass(pregunta.question_text)} font-black italic hyphens-auto" lang="es">${escapeHtml(pregunta.question_text)}</h2>
            </div>
            <p class="text-center text-xs font-bold uppercase tracking-widest text-red-300 pt-2 shrink-0"><i class="fas fa-location-dot mr-1" aria-hidden="true"></i>${t('player.hotspot.instructions', 'Toca la imagen donde está la respuesta')}</p>
            <div id="hs-gesture-area" class="flex-1 min-h-0 flex items-center justify-center p-3">
                ${window.XiroHotspotView.stageHtml({ imageUrl: sanitizeResourceUrl(pregunta.url_recurso || ''), id: 'hs-question' })}
            </div>
            <div class="p-3 bg-slate-900/60 border-t border-white/10 shrink-0">
                <button id="hs-submit" disabled class="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white py-4 rounded-2xl font-black uppercase text-xl shadow-lg transition active:scale-95">
                    <i class="fas fa-paper-plane mr-2" aria-hidden="true"></i>${t('player.hotspot.submit', 'Enviar')}
                </button>
            </div>
        </div>
    `);

    const stage = document.getElementById('hs-question');
    enableImageZoom(stage, document.getElementById('hs-gesture-area'));
    stage.addEventListener('click', onStageClick);
    document.getElementById('hs-submit').addEventListener('click', () => window.enviarRespuestaHotspot());
}
