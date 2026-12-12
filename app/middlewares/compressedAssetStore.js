/**
 * @fileoverview Almacén en memoria con tope de bytes. Al llenarse descarta lo que hace más
 * tiempo que no se usa (un Map recuerda el orden de inserción).
 */

/**
 * @param {number} maxBytes - Suma máxima de los cuerpos guardados
 * @returns {{get: Function, set: Function}}
 */
function createByteBoundStore(maxBytes) {
    const entries = new Map();
    let totalBytes = 0;

    function remove(key) {
        const entry = entries.get(key);
        if (!entry) return;
        totalBytes -= entry.body.length;
        entries.delete(key);
    }

    function get(key) {
        const entry = entries.get(key);
        if (!entry) return null;
        entries.delete(key);
        entries.set(key, entry);
        return entry;
    }

    function set(key, entry) {
        remove(key);
        if (entry.body.length > maxBytes) return;
        entries.set(key, entry);
        totalBytes += entry.body.length;
        while (totalBytes > maxBytes) remove(entries.keys().next().value);
    }

    return { get, set };
}

module.exports = { createByteBoundStore };
