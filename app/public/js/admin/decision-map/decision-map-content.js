/**
 * @fileoverview Panel «Contenido» del mapa: lo que hay en el juego (lo que no está enlazado, con borde
 * discontinuo), encuestas y nubes de un banco para añadir, y diapositivas libres o de instrucciones.
 * Las altas las hace quien abre el mapa (sources); el mapa se pone al día cuando cambia el juego.
 */

import { itemTitle, typeLabel } from './decision-map-messages.js?v=20261217120000';

const ADDABLE_QUESTION_TYPES = ['survey', 'survey_multiple', 'word_cloud'];
const TABS = [
    ['game', 'tab_game', 'En el juego'],
    ['bank', 'tab_bank', 'Banco'],
    ['slides', 'tab_slides', 'Diapositivas']
];

const text = (key, fallback) => _t(`admin.decisions.${key}`, null, fallback);

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

function listItem(list, child) {
    const entry = element('li');
    entry.append(child);
    list.append(entry);
}

function showLoadError(list) {
    list.textContent = '';
    list.append(element('li', 'xdm-content__hint', text('bank_error', 'No se ha podido cargar. Inténtalo de nuevo.')));
}

function button(className, content, onClick) {
    const node = element('button', className, content);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
}

function gameTab(body, context) {
    const list = element('ol', 'xdm-content__list');
    context.items.forEach(item => {
        const entry = button('xdm-content__item', '', () => context.onSelect(item.node_key));
        entry.dataset.node = item.node_key;
        entry.classList.toggle('xdm-content__item--loose', context.looseKeys.includes(item.node_key));
        entry.append(element('span', 'xdm-content__chip', typeLabel(item)), element('span', 'xdm-content__title', itemTitle(item)));
        listItem(list, entry);
    });
    body.append(list, element('p', 'xdm-content__hint', text('content_hint', 'Lo que no está enlazado lleva borde discontinuo. Añade más desde «Banco» y «Diapositivas».')));
}

function showQuestions(list, questions, bankId, sources) {
    list.textContent = '';
    questions
        .filter(question => ADDABLE_QUESTION_TYPES.includes(question.question_type))
        .forEach(question => {
            const add = button('xdm-content__add-question', question.question_text, () => sources.addQuestion(bankId, question.id));
            listItem(list, add);
        });
    if (!list.children.length) list.append(element('li', 'xdm-content__hint', text('bank_empty', 'Este banco no tiene encuestas ni nubes de palabras')));
}

function bankTab(body, { sources }) {
    const select = element('select', 'xdm-content__bank');
    const list = element('ul', 'xdm-content__list');
    select.setAttribute('aria-label', text('choose_bank', 'Banco'));
    select.append(element('option', '', text('choose_bank_placeholder', '— Elige un banco —')));
    select.firstChild.value = '';
    select.addEventListener('change', async () => {
        if (!select.value) return;
        const bankId = Number(select.value);
        try {
            showQuestions(list, await sources.questions(bankId), bankId, sources);
        } catch {
            showLoadError(list);
        }
    });
    body.append(select, list);
    sources
        .banks()
        .then(banks =>
            banks.forEach(bank => {
                const option = element('option', '', bank.name);
                option.value = String(bank.id);
                select.append(option);
            })
        )
        .catch(() => showLoadError(list));
}

function slidesTab(body, { sources }) {
    const canvas = button('xdm-content__add-slide', text('add_canvas', 'Diapositiva libre'), () => sources.addSlide('canvas'));
    const howto = button('xdm-content__add-slide', text('add_howto', 'Instrucciones'), () => sources.addSlide('howto'));
    canvas.dataset.add = 'canvas';
    howto.dataset.add = 'howto';
    body.append(canvas, howto);
}

const TAB_BODIES = { game: gameTab, bank: bankTab, slides: slidesTab };

function showTab(container, context, tab) {
    container.dataset.tab = tab;
    container.querySelectorAll('[data-tab]').forEach(node => node.setAttribute('aria-selected', String(node.dataset.tab === tab)));
    const body = container.querySelector('.xdm-content__body');
    body.textContent = '';
    TAB_BODIES[tab](body, context);
}

/**
 * Pinta el panel «Contenido» dentro de container (conserva la pestaña abierta).
 * @param {HTMLElement} container
 * @param {{items: Array, looseKeys: string[], onSelect: Function, sources: {banks: Function,
 *   questions: Function, addQuestion: Function, addSlide: Function}}} context
 */
export function renderContent(container, context) {
    const tab = container.dataset.tab || 'game';
    container.textContent = '';
    const tabs = element('div', 'xdm-content__tabs');
    tabs.setAttribute('role', 'tablist');
    TABS.forEach(([name, key, fallback]) => {
        const tabButton = button('xdm-content__tab', text(key, fallback), () => showTab(container, context, name));
        tabButton.dataset.tab = name;
        tabButton.setAttribute('role', 'tab');
        tabs.append(tabButton);
    });
    container.append(element('h2', 'xdm-content__heading', text('content', 'Contenido')), tabs, element('div', 'xdm-content__body'));
    showTab(container, context, tab);
}
