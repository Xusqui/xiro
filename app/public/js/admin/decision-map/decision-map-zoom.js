/**
 * @fileoverview Zoom del mapa de caminos: botones + y − (de 10 en 10 %), rueda del ratón y pellizco
 * del trackpad (el punto bajo el puntero se queda quieto), y la miniatura con el recuadro de lo que se
 * ve. Un desplazamiento horizontal del trackpad se deja pasar: mueve el mapa como siempre.
 */

import { renderMinimap } from './decision-map-minimap.js?v=20261218210000';
import { buildScene } from './decision-map-scene.js?v=20261218210000';

const ZOOM = { min: 0.4, max: 1.6, step: 0.1 };
// Margen de .xdm-desk dentro de la zona que se desplaza (css/decision-map.css)
const DESK_MARGIN = 24;
const WHEEL_SPEED = 0.0015;
const PINCH_SPEED = 0.01;
const LINE_PIXELS = 16;

/**
 * @param {{viewport: HTMLElement, desk: HTMLElement, zoomValue: HTMLElement, minimap: HTMLElement}} parts
 * @param {() => Object} getTree - Árbol actual
 * @returns {{value: () => number, step: (direction: number) => void, updateMinimap: Function, detach: Function}}
 */
export function createZoom(parts, getTree) {
    const { viewport, desk } = parts;
    let zoom = 1;

    function jumpTo(point) {
        const left = point.x * zoom + DESK_MARGIN - viewport.clientWidth / 2;
        const top = point.y * zoom + DESK_MARGIN - viewport.clientHeight / 2;
        viewport.scrollTo?.({ left, top, behavior: 'smooth' });
    }

    function updateMinimap() {
        const toDesk = value => (value - DESK_MARGIN) / zoom;
        const view = {
            x: toDesk(viewport.scrollLeft),
            y: toDesk(viewport.scrollTop),
            width: viewport.clientWidth / zoom,
            height: viewport.clientHeight / zoom
        };
        renderMinimap(parts.minimap, { scene: buildScene(getTree()), view, onJump: jumpTo });
    }

    // Conservar los incrementos pequeños del trackpad entre eventos.
    function setZoom(value) {
        zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, value));
        desk.style.transform = `scale(${zoom})`;
        parts.zoomValue.textContent = `${Math.round(zoom * 100)} %`;
        updateMinimap();
    }

    function zoomAt(factor, client) {
        const box = viewport.getBoundingClientRect();
        const offset = { x: client.x - box.left, y: client.y - box.top };
        const anchor = {
            x: (viewport.scrollLeft + offset.x - DESK_MARGIN) / zoom,
            y: (viewport.scrollTop + offset.y - DESK_MARGIN) / zoom
        };
        setZoom(zoom * factor);
        viewport.scrollLeft = anchor.x * zoom + DESK_MARGIN - offset.x;
        viewport.scrollTop = anchor.y * zoom + DESK_MARGIN - offset.y;
    }

    function onWheel(event) {
        if (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        event.preventDefault();
        const pixels = event.deltaY * (event.deltaMode === 1 ? LINE_PIXELS : event.deltaMode === 2 ? viewport.clientHeight : 1);
        zoomAt(Math.exp(-pixels * (event.ctrlKey ? PINCH_SPEED : WHEEL_SPEED)), { x: event.clientX, y: event.clientY });
    }

    viewport.addEventListener('wheel', onWheel, { passive: false });
    return {
        value: () => zoom,
        step: direction => setZoom(Math.round((zoom + direction * ZOOM.step) * 10) / 10),
        updateMinimap,
        detach: () => viewport.removeEventListener('wheel', onWheel)
    };
}
