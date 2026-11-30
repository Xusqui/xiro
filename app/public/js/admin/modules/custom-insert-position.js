/**
 * @fileoverview Posición de lo que se añade a un juego personalizado (menú del «+»).
 * Reglas puras, sin DOM: dónde entra cada elemento, renumeración de `position`, posición que
 * propone el menú la vez siguiente y cuántas veces está una pregunta en el juego.
 * @module admin/modules/custom-insert-position
 */

/**
 * Índice (0..length) donde entra lo añadido.
 * @param {number} length - Elementos que ya tiene el juego
 * @param {{where: string, position?: number|string}} [choice] - 'start', 'end' o 'at' (position empieza en 1)
 * @returns {number} Índice de inserción; cualquier elección no válida va al final
 */
function resolveInsertIndex(length, choice) {
    const total = Math.max(0, Number(length) || 0);
    if (!choice || choice.where === 'end') return total;
    if (choice.where === 'start') return 0;
    if (choice.where !== 'at') return total;
    const position = Number(choice.position);
    if (!Number.isFinite(position)) return total;
    return Math.min(total, Math.max(0, Math.round(position) - 1));
}

/**
 * Inserta los elementos, en su orden, en la lista (la misma referencia) y renumera `position`.
 * @param {Array<Object>} list - Lista del juego (se modifica)
 * @param {Array<Object>} items - Elementos nuevos
 * @param {Object} [choice] - Elección del menú
 * @returns {number} Índice del primer elemento insertado, o -1 si no había nada que insertar
 */
function insertItems(list, items, choice) {
    if (!Array.isArray(list) || !Array.isArray(items) || items.length === 0) return -1;
    const index = resolveInsertIndex(list.length, choice);
    list.splice(index, 0, ...items);
    list.forEach((entry, i) => {
        entry.position = i;
    });
    return index;
}

/**
 * Veces que una pregunta del banco está en el juego (las diapositivas no cuentan).
 * @param {Array<Object>} list - Lista del juego
 * @param {number|string|null} questionId - Id de la pregunta
 * @returns {number}
 */
function countQuestionInGame(list, questionId) {
    if (!Array.isArray(list) || questionId === null || questionId === undefined) return 0;
    const id = Number(questionId);
    return list.filter(entry => entry.question_id !== null && entry.question_id !== undefined && Number(entry.question_id) === id).length;
}

/**
 * Estado del menú: la elección pendiente (las diapositivas se crean tras un modal) y la última inserción.
 * @returns {{setChoice: Function, insert: Function, suggestedPosition: Function, reset: Function}}
 */
function createInsertState() {
    let pending = null;
    let nextPosition = null;

    return {
        /** Guarda la elección del menú hasta la siguiente inserción. */
        setChoice(choice) {
            pending = choice || null;
        },
        /**
         * Inserta con la elección pendiente (al final si no hay) y la consume.
         * @returns {number} Índice del primer elemento insertado o -1
         */
        insert(list, items) {
            const choice = pending;
            pending = null;
            const index = insertItems(list, items, choice);
            if (index >= 0) nextPosition = index + items.length + 1;
            return index;
        },
        /**
         * Posición (desde 1) que propone el campo «En la posición»: la siguiente a la última inserción.
         * @param {number} length - Elementos actuales del juego
         * @returns {number}
         */
        suggestedPosition(length) {
            const last = Math.max(0, Number(length) || 0) + 1;
            return nextPosition === null ? last : Math.min(last, Math.max(1, nextPosition));
        },
        /** Olvida la elección pendiente y la última inserción (al abrir otro juego). */
        reset() {
            pending = null;
            nextPosition = null;
        }
    };
}

const XiroCustomInsert = {
    resolveInsertIndex,
    insertItems,
    countQuestionInGame,
    createInsertState,
    state: createInsertState()
};

if (typeof window !== 'undefined') window.XiroCustomInsert = XiroCustomInsert;

if (typeof module !== 'undefined' && module.exports) {
    module.exports = XiroCustomInsert;
}
