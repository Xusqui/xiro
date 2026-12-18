/**
 * @fileoverview Ratón y dedo en el mapa: arrastrar una parada la mueve, arrastrar desde la salida de
 * una opción hasta otra parada la enlaza (con una línea provisional) y arrastrar el fondo desplaza el
 * mapa. Tras un arrastre se anula el clic que lo cierra, para no elegir la parada sin querer.
 * El enlace y la posición los decide el editor: onDrag en cada fotograma del arrastre (devuelve la
 * posición corregida y vuelve a trazar las líneas), onMove al soltar y onLink al enlazar.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const DRAG_THRESHOLD = 4;

function deskPoint(desk, event, zoom) {
    const box = desk.getBoundingClientRect();
    return { x: (event.clientX - box.left) / zoom, y: (event.clientY - box.top) / zoom };
}

function startLink(desk, port, start, handlers) {
    const draft = document.createElementNS(SVG_NS, 'path');
    draft.setAttribute('class', 'xdm-line xdm-line--draft');
    desk.querySelector('.xdm-lines')?.append(draft);
    return {
        move(point) {
            draft.setAttribute('d', `M${start.x} ${start.y} L${point.x} ${point.y}`);
        },
        end(event) {
            draft.remove();
            const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.xdm-node, .xdm-socket');
            const option = port.dataset.option === '' ? null : Number(port.dataset.option);
            if (target && target.dataset.node !== port.dataset.node) handlers.onLink({ node: port.dataset.node, option }, target.dataset.node);
        }
    };
}

function startMove(box, start, handlers) {
    const key = box.dataset.node;
    const origin = { x: Number.parseFloat(box.style.left) || 0, y: Number.parseFloat(box.style.top) || 0 };
    let wanted = origin;
    let placed = origin;
    let frame = 0;
    // El editor corrige la posición (nunca sobre «Inicio») y vuelve a trazar las líneas: una vez por fotograma
    const apply = () => {
        frame = 0;
        placed = handlers.onDrag(key, wanted.x, wanted.y) || wanted;
        // Por encima de las demás paradas y de sus conectores mientras se arrastra
        box.classList.add('xdm-node--dragging');
        box.style.left = `${placed.x}px`;
        box.style.top = `${placed.y}px`;
    };
    const follow = point => (wanted = { x: origin.x + point.x - start.x, y: origin.y + point.y - start.y });
    return {
        move(point) {
            follow(point);
            if (!frame) frame = requestAnimationFrame(apply);
        },
        end(_event, _handlers, point) {
            cancelAnimationFrame(frame);
            follow(point);
            apply();
            box.classList.remove('xdm-node--dragging');
            handlers.onMove(key, placed.x, placed.y);
        }
    };
}

function startPan(viewport, event) {
    const origin = { left: viewport.scrollLeft, top: viewport.scrollTop, x: event.clientX, y: event.clientY };
    return {
        move(_point, moveEvent) {
            viewport.scrollLeft = origin.left - (moveEvent.clientX - origin.x);
            viewport.scrollTop = origin.top - (moveEvent.clientY - origin.y);
        },
        end() {}
    };
}

function gestureFor(event, parts, handlers, start) {
    const port = event.target.closest('.xdm-port');
    if (port) return startLink(parts.desk, port, start, handlers);
    const box = event.target.closest('.xdm-node');
    if (box) return startMove(box, start, handlers);
    return startPan(parts.viewport, event);
}

/**
 * @param {{viewport: HTMLElement, desk: HTMLElement}} parts
 * @param {{getZoom: () => number, onLink: Function, onDrag: Function, onMove: Function}} handlers
 * @returns {() => void} Quita los manejadores
 */
export function attachPointer(parts, handlers) {
    let gesture = null;
    let moved = false;
    let suppressClick = false;
    const onDown = event => {
        if (event.button !== 0 || event.target.closest('select, button')) return;
        const start = deskPoint(parts.desk, event, handlers.getZoom());
        suppressClick = false;
        gesture = { start, startEvent: event, action: gestureFor(event, parts, handlers, start) };
        moved = false;
        const capture = event.target.closest('.xdm-node') || parts.viewport;
        capture.setPointerCapture?.(event.pointerId);
    };
    const onMove = event => {
        if (!gesture) return;
        const point = deskPoint(parts.desk, event, handlers.getZoom());
        moved = moved || Math.hypot(event.clientX - gesture.startEvent.clientX, event.clientY - gesture.startEvent.clientY) > DRAG_THRESHOLD;
        if (moved) gesture.action.move(point, event);
    };
    const onUp = event => {
        if (!gesture) return;
        if (moved) gesture.action.end(event, handlers, deskPoint(parts.desk, event, handlers.getZoom()));
        suppressClick = moved;
        gesture = null;
    };
    const onClick = event => {
        if (!suppressClick) return;
        suppressClick = false;
        event.stopPropagation();
    };
    const listeners = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp]];
    listeners.forEach(([name, listener]) => parts.viewport.addEventListener(name, listener));
    parts.viewport.addEventListener('click', onClick, true);
    return () => {
        listeners.forEach(([name, listener]) => parts.viewport.removeEventListener(name, listener));
        parts.viewport.removeEventListener('click', onClick, true);
    };
}
