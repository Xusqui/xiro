/**
 * @fileoverview Deshacer y rehacer del editor de caminos. Guarda árboles enteros: el modelo nunca
 * cambia uno que ya existe, así que cada paso es una referencia, sin copias.
 */

const DEFAULT_LIMIT = 100;

/**
 * @param {Object} initial - Árbol de partida
 * @param {number} [limit] - Pasos que se pueden deshacer como mucho
 * @returns {{current: Function, push: Function, replace: Function, undo: Function, redo: Function,
 *   canUndo: Function, canRedo: Function}}
 */
export function createHistory(initial, limit = DEFAULT_LIMIT, items = null) {
    let past = [];
    let present = initial;
    let future = [];
    const snapshot = () => ({ tree: present, list: items?.read().slice() });
    function restore(entry) {
        present = entry.tree;
        if (items) items.restore(entry.list);
    }
    return {
        reset(tree) {
            past = [];
            future = [];
            present = tree;
        },
        current: () => present,
        canUndo: () => past.length > 0,
        canRedo: () => future.length > 0,
        push(tree) {
            past = [...past, snapshot()].slice(-limit);
            present = tree;
            future = [];
        },
        /** Cambia el actual sin crear un paso (elementos nuevos del juego). */
        replace(tree) {
            present = tree;
        },
        undo() {
            if (past.length === 0) return present;
            future = [snapshot(), ...future];
            restore(past[past.length - 1]);
            past = past.slice(0, -1);
            return present;
        },
        redo() {
            if (future.length === 0) return present;
            past = [...past, snapshot()];
            restore(future[0]);
            future = future.slice(1);
            return present;
        }
    };
}
