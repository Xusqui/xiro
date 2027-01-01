/**
 * @fileoverview Gestos de zoom sobre un contenido del móvil: dos dedos amplían (pellizco), uno mueve la vista
 * ampliada y, si se pide, el doble toque alterna el zoom. Lo usan el visor de diapositivas libres
 * (player-canvas-zoom.js) y «Toca la imagen» (player-hotspot-ui.js). La superficie necesita touch-action: none.
 */

import { clampView, pinchView, panView, toggleZoomAt } from './player-canvas-zoom-math.js?v=20261114100000';

const DOUBLE_TAP_MS = 300;
const TAP_SLOP_PX = 10;
const IDENTITY = { scale: 1, x: 0, y: 0 };

/**
 * Cada vez que se apoya o levanta un dedo empieza un gesto nuevo desde la vista actual; un gesto con dos dedos o
 * que se ha movido no cuenta como toque.
 * @param {Object} options
 * @param {HTMLElement} options.surface - Donde se apoyan los dedos
 * @param {() => {w: number, h: number}} options.size - Tamaño del contenido sin ampliar, en px
 * @param {(event: PointerEvent) => {x: number, y: number}} options.toPoint - Punto del dedo sobre la ventana del contenido
 * @param {(view: {scale: number, x: number, y: number}) => void} options.onView - Pinta la vista
 * @param {boolean} [options.hasDoubleTapZoom=false] - El doble toque alterna el zoom
 * @returns {{reset: () => void, wasLastGestureTap: () => boolean}}
 */
export function attachZoomGestures({ surface, size, toPoint, onView, hasDoubleTapZoom = false }) {
    const pointers = new Map();
    let view = IDENTITY;
    let start = { view, points: [], moved: false };
    let lastTapAt = 0;
    let isTap = true;

    const apply = next => {
        view = next;
        onView(view);
    };
    const restart = moved => {
        start = { view, points: Array.from(pointers.values()), moved };
    };

    function onDown(event) {
        pointers.set(event.pointerId, toPoint(event));
        restart(pointers.size > 1 || start.moved);
    }

    function onMove(event) {
        if (!pointers.has(event.pointerId)) return;
        pointers.set(event.pointerId, toPoint(event));
        const now = Array.from(pointers.values());
        const first = start.points[0];
        if (first && Math.hypot(now[0].x - first.x, now[0].y - first.y) > TAP_SLOP_PX) start.moved = true;

        if (now.length >= 2 && start.points.length >= 2) {
            apply(pinchView(start.view, start.points.slice(0, 2), now.slice(0, 2), size()));
        } else if (start.moved && now.length === 1 && start.points.length === 1) {
            // Solo tras el margen del toque: el temblor del dedo no mueve la imagen que se va a tocar
            apply(panView(start.view, first, now[0], size()));
        }
    }

    function onEnd(event) {
        const point = pointers.get(event.pointerId);
        if (!point) return;
        pointers.delete(event.pointerId);
        isTap = event.type === 'pointerup' && !pointers.size && !start.moved;
        restart(start.moved && pointers.size > 0);
        if (!isTap || !hasDoubleTapZoom) return;
        if (Date.now() - lastTapAt < DOUBLE_TAP_MS) {
            apply(toggleZoomAt(view, point, size()));
            lastTapAt = 0;
        } else {
            lastTapAt = Date.now();
        }
    }

    surface.addEventListener('pointerdown', onDown);
    surface.addEventListener('pointermove', onMove);
    surface.addEventListener('pointerup', onEnd);
    surface.addEventListener('pointercancel', onEnd);
    // Con ratón el botón puede soltarse fuera; en táctil el navegador ya captura el dedo
    surface.addEventListener('pointerleave', onEnd);

    return {
        reset: () => apply(clampView(IDENTITY, size())),
        wasLastGestureTap: () => isTap
    };
}
