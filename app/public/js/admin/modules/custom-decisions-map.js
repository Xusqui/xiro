/**
 * @fileoverview Abre el editor de caminos («Mapa de metro») del juego personalizado y lo tiene al día:
 * lo que se añade al juego (desde la lista o desde el propio mapa) entra en el mapa sin enlazar. Las
 * encuestas del banco se añaden como desde el selector de preguntas; las diapositivas, con sus modales
 * de siempre (que se ven por encima del mapa).
 * Globales para la barra de acciones del admin: alternarJuegoConDecisiones(this) y abrirMapaDecisiones().
 */

(function (root) {
    'use strict';

    let openMap = null;
    let listObserver = null;
    const loadedBanks = new Map();

    const text = (key, fallback) => _t(`admin.decisions.${key}`, null, fallback);
    const decisions = () => root.XiroCustomDecisions;

    async function fetchJson(url) {
        const response = await fetchWithAuth(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
    }

    function addBankQuestion(bankId, questionId) {
        const bank = loadedBanks.get(bankId);
        const question = bank?.questions.find(entry => entry.id === questionId);
        if (!question) return;
        // Al final del juego: el mapa no tiene posición elegida
        XiroCustomInsert.state.reset();
        XiroCustomInsert.state.insert(currentCustomGameQuestions, [_customQuestionFromBank(question, questionId, bank.bank?.name || '')]);
        dibujarPreguntasPersonalizadas();
    }

    function addSlide(kind) {
        XiroCustomInsert.state.reset();
        if (kind === 'canvas') mostrarSelectorLienzo();
        else if (kind === 'howto') anadirSlideHowTo();
    }

    const sources = {
        banks: async () => (await fetchJson('/api/banks')).map(bank => ({ id: bank.id, name: bank.name })),
        questions: async bankId => {
            const bank = await fetchJson(`/api/banks/${encodeURIComponent(bankId)}`);
            loadedBanks.set(bankId, bank);
            return bank.questions || [];
        },
        addQuestion: addBankQuestion,
        addSlide
    };

    /** Lo que cambia en la lista del juego (altas, bajas, orden) llega al mapa abierto. */
    function watchGameList(model) {
        const list = document.getElementById('listaCustomQuestions');
        if (!list || typeof MutationObserver !== 'function') return;
        listObserver = new MutationObserver(() => {
            const items = decisions().hooks.getItems();
            model.assignNodeKeys(items).forEach((copy, index) => {
                items[index].node_key = copy.node_key;
            });
            openMap?.setItems(items);
        });
        listObserver.observe(list, { childList: true });
    }

    function closeMap(tree) {
        listObserver?.disconnect();
        listObserver = null;
        openMap = null;
        decisions().updateTree(tree);
    }

    function saveFromMap() {
        if (typeof triggerSaveBarSave === 'function') triggerSaveBarSave();
    }

    function showOpenError(error) {
        console.error('[decisions] No se ha podido abrir el mapa de caminos:', error);
        mostrarModalError(text('map_error_title', 'No se ha podido abrir'), text('map_error', 'No se ha podido abrir el mapa de caminos. Recarga la página e inténtalo de nuevo.'), 'error');
    }

    /** Abre el mapa de caminos del juego que se está editando. */
    async function abrirMapaDecisiones() {
        if (openMap || !decisions().isOn()) return;
        try {
            const items = decisions().hooks.getItems();
            const tree = await decisions().prepareForSave(items);
            const [model, editor] = await Promise.all([decisions().hooks.loadModel(), decisions().hooks.loadEditor()]);
            openMap = editor.openDecisionMap({
                title: document.getElementById('customGameName')?.value || text('untitled_game', 'Juego sin nombre'),
                items,
                tree,
                onChange: decisions().updateTree,
                onItemsChange() {
                    dibujarPreguntasPersonalizadas();
                    // El editor ya ha sincronizado el árbol y conserva el historial de borrado.
                    listObserver?.takeRecords();
                    refreshAllBancosSelectors();
                    if (typeof refrescarResultadosBusqueda === 'function') refrescarResultadosBusqueda();
                },
                onClose: closeMap,
                onSave: saveFromMap,
                onGenerate: root.XiroCustomDecisionsAi.generate,
                sources
            });
            watchGameList(model);
        } catch (error) {
            showOpenError(error);
        }
    }

    /** @param {HTMLInputElement} input - Casilla «Juego con decisiones» */
    async function alternarJuegoConDecisiones(input) {
        try {
            await decisions().onToggle(input.checked);
        } catch (error) {
            input.checked = decisions().isOn();
            showOpenError(error);
        }
    }

    root.abrirMapaDecisiones = abrirMapaDecisiones;
    root.alternarJuegoConDecisiones = alternarJuegoConDecisiones;
})(window);
