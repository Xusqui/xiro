/**
 * @fileoverview Editor «Mapa de metro» de un juego con decisiones, a pantalla completa. Guarda el árbol
 * en un historial (deshacer y rehacer), lo valida con XiroDecisionTree en cada cambio y pinta mapa,
 * panel del paso, «Contenido» y avisos. Devuelve el árbol con onChange en cada cambio y con onClose al
 * cerrar. Lo abre admin/modules/custom-decisions.js con import(), solo cuando hace falta.
 */

import { syncTreeWithItems, linkTo, setStart, moveNode, refreshOptions, autoLayout, errorsByNode } from './decision-map-model.js?v=20261218210000';
import { placeDragged, separateNodes } from './decision-map-placement.js?v=20261218230000';
import { createHistory } from './decision-map-history.js?v=20261218230000';
import { renderMap } from './decision-map-render.js?v=20261218233000';
import { DESK_GUTTER } from './decision-map-geometry.js?v=20261218210000';
import { buildScene } from './decision-map-scene.js?v=20261218210000';
import { renderLines } from './decision-map-lines.js?v=20261218233000';
import { renderPanel } from './decision-map-panel.js?v=20261218210000';
import { renderContent } from './decision-map-content.js?v=20261218210000';
import { itemTitle } from './decision-map-messages.js?v=20261218210000';
import { ensureStyles, buildShell, renderWarnings, setWarningsOpen, showToast } from './decision-map-shell.js?v=20261218230000';
import { attachPointer } from './decision-map-pointer.js?v=20261218210000';
import { createZoom } from './decision-map-zoom.js?v=20261218210000';
import { addAiButton } from './decision-map-ai.js?v=20261218120000';

const OPEN_CLASS = 'xdm-open';

const text = (key, fallback, vars) => _t(`admin.decisions.${key}`, vars || null, fallback);

function createController(options, parts) {
    const editor = { items: options.items, selectedKey: null };
    const initial = separateNodes(syncTreeWithItems(options.tree, options.items));
    const history = createHistory(initial, undefined, { read: () => editor.items, restore: replaceItems });

    function replaceItems(items) {
        if (items.length === editor.items.length && items.every((item, i) => item === editor.items[i])) return;
        editor.items.splice(0, editor.items.length, ...items);
        editor.selectedKey = null;
        options.onItemsChange?.();
    }

    function removeSelected() {
        const key = editor.selectedKey;
        if (!key || !tree().nodes[key]) return;
        const remaining = editor.items.filter(item => item.node_key !== key);
        history.push(syncTreeWithItems(tree(), remaining));
        replaceItems(remaining);
        announce();
    }
    const tree = () => history.current();
    const zoom = createZoom(parts, tree);
    const titleOf = key => itemTitle(editor.items.find(item => item.node_key === key)) || key;

    let dragBoxes;
    function refresh() {
        dragBoxes = null;
        const errors = XiroDecisionTree.validateDecisionTree(tree(), editor.items);
        const grouped = errorsByNode(errors);
        const looseKeys = errors.filter(error => error.code === 'unreachable').map(error => error.where?.node || error.params?.node);
        renderMap(parts.desk, { tree: tree(), items: editor.items, selectedKey: editor.selectedKey, errors: grouped });
        if (editor.selectedKey) renderPanel(parts.panel, panelContext());
        else parts.panel.textContent = text('panel_empty', 'Elige un paso para ver a dónde lleva cada opción.');
        renderContent(parts.content, { items: editor.items, looseKeys, onSelect: select, sources: options.sources });
        renderWarnings(parts, { errors, titleOf, onPick: pick });
        parts.subtitle.textContent = text('subtitle', 'Juego con decisiones · {n} pasos', { n: editor.items.length });
        parts.root.querySelector('[data-map-action="undo"]').disabled = !history.canUndo();
        parts.root.querySelector('[data-map-action="redo"]').disabled = !history.canRedo();
        zoom.updateMinimap();
    }

    function panelContext() {
        return {
            tree: tree(),
            items: editor.items,
            nodeKey: editor.selectedKey,
            onLink: link,
            onSetStart: key => commit(setStart(tree(), key)),
            onRefreshOptions: key => commit(refreshOptions(tree(), key, editor.items.find(item => item.node_key === key)))
        };
    }

    function announce() {
        history.replace(separateNodes(tree()));
        refresh();
        options.onChange(tree());
    }

    function commit(next) {
        history.push(next);
        announce();
    }

    function link(target, to) {
        const result = linkTo(tree(), target, to);
        if (result.error) showToast(parts, text('cycle_rejected', 'Ese enlace cerraría un bucle: no se ha hecho'));
        else commit(result.tree);
    }

    function select(key) {
        editor.selectedKey = key;
        refresh();
        // Las claves son n1, n2…: no hace falta escaparlas en el selector
        parts.desk.querySelector(`[data-node="${key}"]`)?.scrollIntoView?.({ block: 'center', inline: 'center', behavior: 'smooth' });
    }

    function pick(key) {
        setWarningsOpen(parts, false);
        if (key) select(key);
    }

    /** Arrastre en curso: solo se vuelven a trazar las líneas; el árbol cambia al soltar (move). */
    function previewMove(key, x, y) {
        dragBoxes ??= buildScene(tree()).boxes;
        const placed = placeDragged(dragBoxes, key, x, y);
        renderLines(parts.desk, buildScene(moveNode(tree(), key, placed.x - DESK_GUTTER, placed.y)));
        return placed;
    }

    const move = (key, x, y) => commit(moveNode(tree(), key, x - DESK_GUTTER, y));
    return { editor, history, tree, zoom, removeSelected, refresh, announce, commit, link, select, previewMove, move };
}

function toolbarActions(controller, close) {
    const { history } = controller;
    const step = move => () => {
        if (!(move === 'undo' ? history.canUndo() : history.canRedo())) return;
        history[move]();
        controller.announce();
    };
    return {
        close: () => close(),
        save: () => close({ save: true }),
        remove: controller.removeSelected,
        undo: step('undo'),
        redo: step('redo'),
        layout: () => controller.commit(autoLayout(controller.tree())),
        'zoom-in': () => controller.zoom.step(1),
        'zoom-out': () => controller.zoom.step(-1),
        errors: () => null
    };
}

function onRootClick(parts, controller, actions, event) {
    const action = event.target.closest('[data-map-action]')?.dataset.mapAction;
    if (action === 'errors') return setWarningsOpen(parts, parts.errorsList.hidden);
    if (action && Object.hasOwn(actions, action)) return actions[action]();
    const node = event.target.closest('.xdm-desk .xdm-node');
    if (node && !event.target.closest('select')) controller.select(node.dataset.node);
}

function canDelete(root, event) {
    if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
    const target = event.target;
    if (target.closest?.('input, textarea, select, [contenteditable]')) return false;
    return target === document || target === document.body || root.contains(target);
}

function onKeyDown(parts, actions, event) {
    const isShortcut = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (key === 'delete' || key === 'backspace') {
        if (!canDelete(parts.root, event)) return;
        event.preventDefault();
        actions.remove();
    } else if (event.key === 'Escape') {
        if (!parts.errorsList.hidden) setWarningsOpen(parts, false);
        else actions.close();
    } else if (isShortcut && key === 'z') {
        event.preventDefault();
        (event.shiftKey ? actions.redo : actions.undo)();
    } else if (isShortcut && key === 'y') {
        event.preventDefault();
        actions.redo();
    } else if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('.xdm-desk .xdm-node')) {
        event.preventDefault();
        event.target.click();
    }
}

/**
 * Abre el editor de caminos.
 * @param {{title: string, items: Array, tree: Object, onChange: Function, onClose: Function,
 *   onSave?: Function, onGenerate?: Function, sources: Object}} options - items con node_key; tree en el formato de decision-tree.js
 * @returns {{close: Function, setItems: Function, select: Function}}
 */
export function openDecisionMap(options) {
    ensureStyles();
    const parts = buildShell(options.title);
    const controller = createController(options, parts);
    let detachPointer = () => {};
    const handleKey = event => onKeyDown(parts, actions, event);
    function close({ save = false } = {}) {
        detachPointer();
        controller.zoom.detach();
        document.removeEventListener('keydown', handleKey);
        document.body.classList.remove(OPEN_CLASS);
        parts.root.remove();
        options.onClose(controller.tree());
        if (save) options.onSave?.();
    }
    const actions = toolbarActions(controller, close);
    if (options.onGenerate) actions.ai = addAiButton(parts, controller, options.onGenerate);
    parts.root.addEventListener('click', event => onRootClick(parts, controller, actions, event));
    let minimapFrame = 0;
    parts.viewport.addEventListener('scroll', () => {
        cancelAnimationFrame(minimapFrame);
        minimapFrame = requestAnimationFrame(controller.zoom.updateMinimap);
    });
    document.addEventListener('keydown', handleKey);
    document.body.append(parts.root);
    document.body.classList.add(OPEN_CLASS);
    detachPointer = attachPointer(parts, {
        getZoom: controller.zoom.value,
        onLink: controller.link,
        onDrag: controller.previewMove,
        onMove: controller.move
    });
    controller.refresh();
    return {
        close,
        select: controller.select,
        setItems(items) {
            controller.editor.items = items;
            controller.history.reset(syncTreeWithItems(controller.tree(), items));
            controller.announce();
        }
    };
}
