/**
 * @fileoverview Visor a pantalla completa de la diapositiva libre en el móvil del jugador (fase D):
 * tocar la diapositiva la abre; dos dedos amplían (pellizco), uno mueve la vista ampliada y el
 * doble toque alterna el zoom. Con el móvil en vertical la diapositiva se ve girada (apaisada).
 * Sigue abierto al pasar a otra diapositiva libre y se cierra solo cuando el jugador pasa a otra
 * pantalla (pregunta, podio…). Los gestos están en player-zoom-gestures.js
 * y la matemática en player-canvas-zoom-math.js.
 */

import { viewTransform, toContentPoint, contentSize } from './player-canvas-zoom-math.js?v=20261114100000';
import { attachZoomGestures } from './player-zoom-gestures.js?v=20270101120000';

let openViewer = null;
// Diapositiva libre que se está mostrando; si desaparece de la pantalla, el visor se cierra
let activeHost = null;

function esc(text) {
    return window.XiroSlideCanvasRender.escapeText(text || '');
}

function overlayHtml(labels) {
    return (
        '<div class="xsc-zoom" role="dialog" aria-modal="true" aria-label="' + esc(labels.hint) + '">' +
        '<button type="button" class="xsc-zoom-close" data-zoom-close aria-label="' + esc(labels.close) + '">' +
        '<i class="fas fa-xmark" aria-hidden="true"></i></button>' +
        '<div class="xsc-zoom-rotor"><div class="xsc-zoom-pan"><div class="xsc-zoom-host"></div></div></div></div>'
    );
}

function sizeOf(el) {
    return { w: el.clientWidth, h: el.clientHeight };
}

function isPortrait() {
    return !!(window.matchMedia && window.matchMedia('(orientation: portrait)').matches);
}

/** Gira el contenido si el móvil está en vertical y le da el tamaño apaisado; devuelve si gira. */
function layout(overlay, rotor) {
    const rotated = isPortrait();
    const size = contentSize(sizeOf(overlay), rotated);
    overlay.classList.toggle('xsc-zoom--rotated', rotated);
    rotor.style.width = rotated ? size.w + 'px' : '';
    rotor.style.height = rotated ? size.h + 'px' : '';
    return rotated;
}

/**
 * Abre la diapositiva a pantalla completa (solo un visor a la vez). Va fuera de <body>: las
 * pantallas del jugador sustituyen body.innerHTML, y el visor se cierra solo cuando con ese
 * cambio desaparece la diapositiva libre (activeHost).
 * @param {Object} canvas - slide_canvas de la diapositiva.
 * @param {{close: string, hint: string, videoOnScreen: string, chartNoData: string}} labels - Textos ya traducidos.
 * @returns {{close: Function, show: Function}} Cierre idempotente y cambio de diapositiva.
 */
export function openCanvasZoom(canvas, labels) {
    closeCanvasZoom();
    const previousFocus = document.activeElement;
    const holder = document.createElement('div');
    holder.innerHTML = overlayHtml(labels);
    const overlay = holder.firstElementChild;
    document.documentElement.appendChild(overlay);
    const rotor = overlay.querySelector('.xsc-zoom-rotor');
    const host = overlay.querySelector('.xsc-zoom-host');
    let rotated = layout(overlay, rotor);
    let mounted = null;
    const pan = overlay.querySelector('.xsc-zoom-pan');
    const gestures = attachZoomGestures({
        surface: pan,
        size: () => contentSize(sizeOf(overlay), rotated),
        toPoint: event => {
            const rect = overlay.getBoundingClientRect();
            return toContentPoint({ x: event.clientX - rect.left, y: event.clientY - rect.top }, sizeOf(overlay), rotated);
        },
        onView: view => {
            pan.style.transform = viewTransform(view);
        },
        hasDoubleTapZoom: true
    });
    const observer = new MutationObserver(() => {
        if (!activeHost || !activeHost.isConnected) viewer.close();
    });
    function onKey(event) {
        if (event.key === 'Escape') viewer.close();
    }
    function refit() {
        rotated = layout(overlay, rotor);
        if (mounted) mounted.refit();
        gestures.reset();
    }
    const viewer = {
        show(next) {
            if (mounted) mounted.destroy();
            mounted = window.XiroSlideCanvasRender.mount(host, next, { mode: 'player', labels });
            refit();
        },
        close() {
            if (openViewer !== viewer) return;
            openViewer = null;
            observer.disconnect();
            mounted.destroy();
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', refit);
            overlay.remove();
            if (previousFocus && previousFocus.focus) previousFocus.focus();
        }
    };
    viewer.show(canvas);
    overlay.querySelector('[data-zoom-close]').addEventListener('click', viewer.close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', refit);
    observer.observe(document.body, { childList: true });
    openViewer = viewer;
    overlay.querySelector('[data-zoom-close]').focus();
    return viewer;
}

/** Cierra el visor si está abierto. */
export function closeCanvasZoom() {
    if (openViewer) openViewer.close();
}

/**
 * Tocar la diapositiva pintada en host la abre en el visor; si el visor ya está abierto (venía
 * de otra diapositiva libre), pasa a mostrar esta. Añade la pista «Toca para ampliar».
 * @param {HTMLElement} host - Contenedor de la diapositiva del jugador.
 * @param {Object} canvas - slide_canvas.
 * @param {Object} labels - Textos ya traducidos (close, hint, videoOnScreen, chartNoData).
 * @returns {{disable: Function}} Quita el gesto y la pista (el visor sigue abierto).
 */
export function enableCanvasZoom(host, canvas, labels) {
    host.insertAdjacentHTML('beforeend', '<p class="xsc-zoom-hint">' + esc(labels.hint) + '</p>');
    const hint = host.lastElementChild;
    const open = () => openCanvasZoom(canvas, labels);
    host.addEventListener('click', open);
    activeHost = host;
    if (openViewer) openViewer.show(canvas);
    return {
        disable() {
            host.removeEventListener('click', open);
            hint.remove();
            if (activeHost === host) activeHost = null;
        }
    };
}
