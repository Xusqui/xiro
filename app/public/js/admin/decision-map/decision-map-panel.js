/**
 * @fileoverview Panel del paso elegido en el mapa: un desplegable «Ir a…» por opción (la vía para
 * teclado, lector de pantalla y móvil), «Empezar aquí» y, si la encuesta cambió en el banco, sus
 * opciones de antes y de ahora con «Usar las opciones nuevas». Los destinos que cerrarían un bucle
 * salen desactivados.
 */

import { wouldCreateCycle, optionTexts, stepKindOf } from './decision-map-model.js?v=20261217120000';
import { itemTitle, typeLabel } from './decision-map-messages.js?v=20261217120000';

const NO_DESTINATION = '';
const END_OF_GAME = '__end';
const OPTION_COLORS = 6;

const text = (key, fallback) => _t(`admin.decisions.${key}`, null, fallback);

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

function choice(value, label, disabled) {
    const option = element('option', '', label);
    option.value = value;
    option.disabled = Boolean(disabled);
    return option;
}

const valueOf = to => (to === null ? END_OF_GAME : typeof to === 'string' ? to : NO_DESTINATION);
const destinationOf = value => (value === NO_DESTINATION ? undefined : value === END_OF_GAME ? null : value);

function gotoSelect(context, optionIndex, current) {
    const { tree, items, nodeKey } = context;
    const select = element('select', 'xdm-goto');
    select.id = `xdm-goto-${nodeKey}-${optionIndex ?? 'next'}`;
    select.dataset.option = optionIndex ?? '';
    select.append(choice(NO_DESTINATION, text('no_destination', '— Sin destino —')), choice(END_OF_GAME, text('end_of_game', 'Fin de la partida')));
    items.forEach((item, index) => {
        if (item.node_key === nodeKey || !tree.nodes[item.node_key]) return;
        const label = `${index + 1} · ${itemTitle(item)}`;
        select.append(choice(item.node_key, label, wouldCreateCycle(tree, nodeKey, item.node_key)));
    });
    select.value = valueOf(current);
    select.addEventListener('change', () => context.onLink({ node: nodeKey, option: optionIndex }, destinationOf(select.value)));
    return select;
}

function linkRow(context, labelText, optionIndex, current) {
    const row = element('div', 'xdm-panel__option');
    const label = element('label', 'xdm-panel__label');
    const select = gotoSelect(context, optionIndex, current);
    label.htmlFor = select.id;
    if (optionIndex !== null) label.append(element('span', `xdm-key xdm-key--option-${optionIndex % OPTION_COLORS}`));
    label.append(document.createTextNode(labelText));
    row.append(label, select);
    return row;
}

function linkRows(context, node) {
    if (!Array.isArray(node.options)) return [linkRow(context, text('next_step', 'Paso siguiente'), null, node.next)];
    return node.options.map((option, index) => linkRow(context, option.text, index, option.to));
}

function textList(className, title, texts) {
    const box = element('div', className);
    const list = element('ul');
    texts.forEach(entry => list.append(element('li', '', entry)));
    box.append(element('h3', '', title), list);
    return box;
}

function changedBlock(context, node, item) {
    const bankTexts = optionTexts(item);
    const treeTexts = node.options.map(option => option.text);
    if (bankTexts.join('\u0000') === treeTexts.join('\u0000')) return null;
    const block = element('div', 'xdm-panel__changed');
    const refresh = element('button', 'xdm-panel__refresh', text('use_new_options', 'Usar las opciones nuevas'));
    refresh.type = 'button';
    refresh.addEventListener('click', () => context.onRefreshOptions(context.nodeKey));
    block.append(
        element('p', '', text('options_changed', 'La encuesta cambió en el banco. Las opciones que siguen igual conservan su destino.')),
        textList('xdm-panel__before', text('options_before', 'Antes'), treeTexts),
        textList('xdm-panel__after', text('options_now', 'Ahora'), bankTexts),
        refresh
    );
    return block;
}

function startButton(context) {
    const button = element('button', 'xdm-panel__start', text('start_here', 'Empezar aquí'));
    button.type = 'button';
    button.addEventListener('click', () => context.onSetStart(context.nodeKey));
    return button;
}

/**
 * Pinta el panel del paso nodeKey dentro de container (lo vacía antes).
 * @param {HTMLElement} container
 * @param {{tree: Object, items: Array, nodeKey: string, onLink: Function, onSetStart: Function,
 *   onRefreshOptions: Function}} context
 */
export function renderPanel(container, context) {
    container.textContent = '';
    const node = context.tree.nodes[context.nodeKey];
    const index = context.items.findIndex(item => item.node_key === context.nodeKey);
    if (!node || index === -1) return;
    const item = context.items[index];
    container.append(element('h2', 'xdm-panel__title', `${index + 1} · ${typeLabel(item)}`), element('p', 'xdm-panel__text', itemTitle(item)));
    const changed = stepKindOf(item) === 'options' && Array.isArray(node.options) ? changedBlock(context, node, item) : null;
    if (changed) container.append(changed);
    container.append(...linkRows(context, node));
    if (context.tree.start !== context.nodeKey) container.append(startButton(context));
    if (Array.isArray(node.options)) {
        container.append(element('p', 'xdm-panel__hint', text('tie_hint', 'Empate: segunda votación con las empatadas. Nadie vota: se repite una vez.')));
    }
}
