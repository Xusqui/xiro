/**
 * @fileoverview «Crear con IA» del mapa de caminos, lado del panel: pide la historia al servidor
 * (POST /api/ai-generator/decision-paths, con el idioma del juego), deja sus pasos en el juego (las
 * encuestas con la forma de una pregunta añadida desde su banco) y devuelve elementos y árbol al mapa
 * (admin/decision-map/decision-map-ai.js). El juego no se guarda hasta que el usuario pulsa «Guardar».
 * Global: XiroCustomDecisionsAi.
 */

(function (root) {
    'use strict';

    const URL = '/api/ai-generator/decision-paths';

    /** Encuesta del servidor → elemento del editor, igual que al añadirla desde su banco. */
    function editorItem(item) {
        if (item.slide_type !== 'question') return item;
        const bankQuestion = {
            question_type: item.question_type,
            question_text: item.question_text,
            options: item.options.map(option => ({ option_text: option.optionText, is_correct: false }))
        };
        return { ...root._customQuestionFromBank(bankQuestion, item.question_id, item.bank_name), node_key: item.node_key };
    }

    /** La respuesta llega con espacios delante (la ruta los manda para que el proxy no corte la espera). */
    async function readReply(response) {
        const raw = (await response.text()).trim();
        let body = {};
        try {
            body = raw ? JSON.parse(raw) : {};
        } catch (error) {
            throw new Error(`Respuesta no válida del servidor (${error.message})`);
        }
        if (!response.ok || body.error) throw new Error(body.error || `HTTP ${response.status}`);
        return body;
    }

    function fillEmptyName(title) {
        const name = document.getElementById('customGameName');
        if (name && !name.value.trim() && title) name.value = title;
    }

    /**
     * @param {{prompt: string, steps: number}} request - Lo que pide el usuario en el mapa
     * @returns {Promise<{items: Array, decision_tree: Object, bank: ?Object}>} items es el array del juego
     * @throws {Error} Con el mensaje del servidor si no se ha podido generar (el juego no cambia)
     */
    async function generate(request) {
        const language = document.getElementById('customGameLanguage')?.value || 'es';
        const response = await root.fetchWithAuth(URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: request.prompt, steps: request.steps, language })
        });
        const reply = await readReply(response);
        const items = root.XiroCustomDecisions.hooks.getItems();
        items.splice(0, items.length, ...reply.items.map(editorItem));
        fillEmptyName(reply.title);
        root.dibujarPreguntasPersonalizadas();
        return { items, decision_tree: reply.decision_tree, bank: reply.bank };
    }

    root.XiroCustomDecisionsAi = { generate };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.XiroCustomDecisionsAi;
})(typeof window !== 'undefined' ? window : globalThis);
