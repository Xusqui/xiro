/**
 * @fileoverview «Crear con IA» del mapa de caminos. Solo con el juego vacío: la IA escribe el juego entero
 * (diapositivas, encuestas y caminos). Pide la historia con onGenerate (el puente del admin llama a
 * POST /api/ai-generator/decision-paths, deja los pasos en el juego y devuelve elementos y árbol) y los
 * pone en el mapa. Si falla, lo dice en el diálogo sin tocar nada.
 */

import { showToast } from './decision-map-shell.js?v=20261217120000';

const DEFAULT_STEPS = 8;
const text = (key, fallback, vars) => _t(`admin.decisions.${key}`, vars || null, fallback);

function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
}

function field(labelText, control) {
    const label = element('label', 'xdm-ai__field');
    label.append(element('span', '', labelText), control);
    return label;
}

function buildForm() {
    const form = element('form', 'xdm-ai');
    form.setAttribute('aria-label', text('ai_title', 'Crear el juego con IA'));
    const prompt = Object.assign(element('textarea'), { name: 'prompt', rows: 4, maxLength: 1000, required: true });
    prompt.placeholder = text('ai_placeholder', 'Una excursión al volcán en la que el grupo elige la ruta…');
    const steps = Object.assign(element('input'), { name: 'steps', type: 'number', min: 4, max: 20, value: DEFAULT_STEPS });
    const status = element('p', 'xdm-ai__status');
    status.setAttribute('role', 'status');
    const actions = element('div', 'xdm-ai__actions');
    const cancel = Object.assign(element('button', 'xdm-tool', text('ai_cancel', 'Cancelar')), { type: 'button' });
    const submit = Object.assign(element('button', 'xdm-tool xdm-tool--primary', text('ai_generate', 'Generar')), { type: 'submit' });
    actions.append(cancel, submit);
    form.append(element('h2', '', text('ai_title', 'Crear el juego con IA')), field(text('ai_prompt', '¿De qué va el juego?'), prompt));
    form.append(field(text('ai_steps', 'Pasos, como mucho'), steps), element('p', 'xdm-ai__note', text('ai_note', 'Las encuestas se guardan en un banco nuevo.')), status, actions);
    return { form, prompt, steps, status, cancel, submit };
}

async function run(dialog, controller, onGenerate, close) {
    dialog.submit.disabled = true;
    dialog.status.classList.remove('xdm-ai__status--error');
    dialog.status.textContent = text('ai_working', 'Generando… puede tardar un minuto');
    try {
        const steps = Math.min(20, Math.max(4, Math.round(Number(dialog.steps.value)) || DEFAULT_STEPS));
        const result = await onGenerate({ prompt: dialog.prompt.value.trim(), steps });
        controller.editor.items = result.items;
        controller.history.replace(result.decision_tree);
        controller.announce();
        close();
        return result;
    } catch (error) {
        dialog.status.classList.add('xdm-ai__status--error');
        dialog.status.textContent = error.message || text('ai_failed', 'No se ha podido generar');
        dialog.submit.disabled = false;
        return null;
    }
}

function openDialog(parts, controller, onGenerate) {
    if (controller.editor.items.length > 0) {
        showToast(parts, text('ai_only_empty', 'La IA crea el juego entero: úsala con el juego vacío'));
        return;
    }
    const dialog = buildForm();
    const close = () => dialog.form.remove();
    dialog.cancel.addEventListener('click', close);
    // Escape cierra el diálogo; sin parar el evento, el mapa también se cerraría
    dialog.form.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        close();
    });
    dialog.form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!dialog.prompt.value.trim()) return;
        const result = await run(dialog, controller, onGenerate, close);
        if (result) showToast(parts, text('ai_done', 'Listo: {n} pasos. Las encuestas están en el banco «{bank}».', { n: result.items.length, bank: result.bank?.name || '' }));
    });
    parts.root.append(dialog.form);
    dialog.prompt.focus();
}

/**
 * Pone el botón «Crear con IA» en la barra, antes de «Ordenar».
 * @param {Object} parts - De buildShell
 * @param {Object} controller - Controlador del editor (editor, history, announce)
 * @param {function({prompt: string, steps: number}): Promise<{items: Array, decision_tree: Object, bank: ?Object}>} onGenerate
 * @returns {Function} Acción de la barra
 */
export function addAiButton(parts, controller, onGenerate) {
    const button = element('button', 'xdm-tool xdm-tool--ai');
    button.type = 'button';
    button.dataset.mapAction = 'ai';
    const glyph = element('i', 'fas fa-wand-magic-sparkles');
    glyph.setAttribute('aria-hidden', 'true');
    button.append(glyph, element('span', 'xdm-tool__label', text('ai_button', 'Crear con IA')));
    button.setAttribute('aria-label', text('ai_button', 'Crear con IA'));
    parts.root.querySelector('[data-map-action="layout"]').before(button);
    return () => openDialog(parts, controller, onGenerate);
}
