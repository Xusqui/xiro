/**
 * @fileoverview Interruptor «Juego con decisiones» del editor de juegos personalizados y puente con el
 * editor de caminos (admin/decision-map/, módulos ES cargados con import() solo cuando hacen falta).
 * Al activarlo, los elementos se unen en línea recta; no se activa si hay preguntas que puntúan o la
 * actividad; oculta rachas y puntos aleatorios; al guardar da el árbol al día (o null) y la clave de
 * nodo de cada elemento, y el tono del final (sobrio o celebración). Formato y reglas: docs/DECISION_GAMES.md.
 * Global: XiroCustomDecisions; para la barra de acciones del admin, alternarJuegoConDecisiones(this) y
 * abrirMapaDecisiones().
 */

(function (root) {
    'use strict';

    const VERSION = '20261218233000';
    const TREE_URL = `/js/core/decision-tree.js?v=${VERSION}`;
    const MODEL_URL = `/js/admin/decision-map/decision-map-model.js?v=${VERSION}`;
    const EDITOR_URL = `/js/admin/decision-map/decision-map-editor.js?v=${VERSION}`;

    const state = { tree: null, previousTree: null, tone: 'calm' };
    const END_TONES = ['calm', 'celebrate'];
    const normalizeTone = tone => (END_TONES.includes(tone) ? tone : 'calm');
    const hooks = {
        getItems: () => (typeof currentCustomGameQuestions === 'undefined' ? [] : currentCustomGameQuestions),
        loadModel: async () => {
            await import(TREE_URL);
            return import(MODEL_URL);
        },
        loadEditor: () => import(EDITOR_URL)
    };

    const text = (key, fallback, vars) => _t(`admin.decisions.${key}`, vars || null, fallback);
    const isOn = () => state.tree !== null;

    /** Sustituye cómo se cargan los módulos y de dónde salen los elementos (pruebas). */
    function configure(overrides) {
        Object.assign(hooks, overrides);
    }

    /**
     * Árbol y tono del final del juego recién cargado.
     * @param {Object|null} tree - Árbol (null = juego lineal)
     * @param {string} [tone] - Tono del final: calm (sobrio) o celebrate (celebración)
     */
    function load(tree, tone) {
        state.tree = tree || null;
        state.previousTree = null;
        state.tone = normalizeTone(tone);
    }

    /** Tono del final elegido en el panel (o el cargado, si el panel no está pintado). */
    function endTone() {
        const checked = document.querySelector('input[name="customGameDecisionEndTone"]:checked');
        return normalizeTone(checked ? checked.value : state.tone);
    }

    // Una opción del grupo de radio (estilos en css/admin-decision-tone.css)
    function toneOptionHtml(value, label) {
        return `<label class="xdt-option">
                                    <input type="radio" class="xdt-option__input" name="customGameDecisionEndTone" value="${value}"${state.tone === value ? ' checked' : ''}>
                                    <span class="xdt-option__check" aria-hidden="true"></span>
                                    <span class="xdt-option__text">${escapeHtml(label)}</span>
                                </label>`;
    }

    function toneHtml() {
        return `
                        <div class="xeh-row xdt-row" id="customGameDecisionEndToneRow" title="${escapeHtml(text('end_tone_help', 'Cómo se cierra el camino recorrido al terminar'))}"${isOn() ? '' : ' hidden'}>
                            <span class="xeh-row__label" id="customGameDecisionEndToneName"><i class="fas fa-flag-checkered" aria-hidden="true"></i>${escapeHtml(text('end_tone', 'Tono del final'))}</span>
                            <div class="xdt-group" role="radiogroup" aria-labelledby="customGameDecisionEndToneName">
                                ${toneOptionHtml('calm', text('end_tone_calm', 'Sobrio'))}
                                ${toneOptionHtml('celebrate', text('end_tone_celebrate', 'Celebración'))}
                            </div>
                        </div>`;
    }

    function toggleHtml() {
        const checkbox = renderCheckbox({ id: 'customGameHasDecisions', checked: isOn(), action: null, attrs: 'data-admin-change="alternarJuegoConDecisiones(this)"' });
        return `
                        <div class="xeh-row" title="${escapeHtml(text('toggle_help', 'La opción más votada de cada encuesta elige el paso siguiente'))}">
                            <label class="xeh-row__label" for="customGameHasDecisions"><i class="fas fa-code-branch" aria-hidden="true"></i>${escapeHtml(text('toggle', 'Juego con decisiones'))}</label>
                            ${checkbox}
                        </div>
                        <button type="button" id="customGameOpenMap" class="xeh-link-button" data-admin-click="abrirMapaDecisiones()"${isOn() ? '' : ' hidden'}>
                            <i class="fas fa-route" aria-hidden="true"></i> ${escapeHtml(text('open_map', 'Abrir el mapa de caminos'))}
                        </button>${toneHtml()}`;
    }

    /** Rachas y puntos aleatorios no existen en estos juegos: se ocultan mientras está activado. */
    function applyVisibility() {
        const scoring = document.getElementById('customGameUseStreaks')?.closest('.xeh-panel__section');
        if (scoring) scoring.hidden = isOn();
        const openMap = document.getElementById('customGameOpenMap');
        if (openMap) openMap.hidden = !isOn();
        const toneRow = document.getElementById('customGameDecisionEndToneRow');
        if (toneRow) toneRow.hidden = !isOn();
    }

    function changed() {
        applyVisibility();
        if (typeof refreshSaveBar === 'function') refreshSaveBar();
    }

    /** Da clave de nodo a los elementos que no la tienen, en el propio array del editor. */
    function assignKeysInPlace(model, items) {
        model.assignNodeKeys(items).forEach((copy, index) => {
            items[index].node_key = copy.node_key;
        });
    }

    function refuseUnsupported(unsupported) {
        const checkbox = document.getElementById('customGameHasDecisions');
        if (checkbox) checkbox.checked = false;
        const positions = unsupported.map(entry => entry.position).join(', ');
        mostrarModalError(
            text('toggle_refused_title', 'No se puede activar'),
            text('toggle_refused', 'Los juegos con decisiones solo admiten encuestas, nubes de palabras y diapositivas. Quita los elementos {positions} y vuelve a intentarlo.', { positions }),
            'warning'
        );
        return false;
    }

    /**
     * Activa o desactiva el juego con decisiones.
     * @param {boolean} checked
     * @returns {Promise<boolean>} Si queda activado
     */
    async function onToggle(checked) {
        if (!checked) {
            state.previousTree = state.tree;
            state.tree = null;
            changed();
            return false;
        }
        const model = await hooks.loadModel();
        const items = hooks.getItems();
        const unsupported = model.unsupportedItems(items);
        if (unsupported.length > 0) return refuseUnsupported(unsupported);
        assignKeysInPlace(model, items);
        state.tree = state.previousTree ? model.syncTreeWithItems(state.previousTree, items) : model.createLinearTree(items);
        changed();
        return true;
    }

    /**
     * Árbol para guardar, al día con los elementos (que reciben su clave), o null si está desactivado.
     * @param {Array} items - Elementos del editor, en orden
     * @returns {Promise<Object|null>}
     */
    async function prepareForSave(items) {
        if (!isOn()) return null;
        const model = await hooks.loadModel();
        assignKeysInPlace(model, items);
        state.tree = model.syncTreeWithItems(state.tree, items);
        return state.tree;
    }

    const nodeKeyFor = item => (isOn() ? item.node_key : undefined);

    function updateTree(tree) {
        state.tree = tree;
        changed();
    }

    // Foto para «cambios sin guardar»: el árbol y el tono del final (los lineales no tienen)
    const snapshot = () => (isOn() ? JSON.stringify({ tree: state.tree, tone: endTone() }) : null);

    /** Texto de un error del guardado que es de estos juegos; null si no lo es. */
    function saveErrorMessage(error) {
        if (error?.code === 'DECISION_GAME_TYPE_NOT_ALLOWED') {
            const positions = (error.params?.items || []).map(entry => entry.position).join(', ');
            return text('save_error_type', 'Los juegos con decisiones solo admiten encuestas, nubes de palabras y diapositivas. Revisa los elementos {positions}.', { positions });
        }
        if (error?.code === 'DECISION_TREE_EDITOR_OUTDATED') {
            return text('save_error_outdated', 'Este juego cambió desde que abriste el editor: recarga la página antes de guardar.');
        }
        return null;
    }

    root.XiroCustomDecisions = { configure, load, isOn, endTone, toggleHtml, applyVisibility, onToggle, prepareForSave, nodeKeyFor, updateTree, snapshot, saveErrorMessage, hooks, state };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.XiroCustomDecisions;
})(typeof window !== 'undefined' ? window : globalThis);
