/**
 * @fileoverview Lector mínimo de GLB: solo lo que exporta Blender para la mascota de XiRo
 * (sin accessors dispersos ni búferes externos). Puro: sin three.js ni DOM.
 */

const MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function check(condition, message) {
    if (!condition) throw new Error(`GLB: ${message}`);
}

/** Longitud total declarada, tras validar la cabecera de 12 bytes. */
function readHeader(buffer) {
    check(buffer.byteLength >= 20, 'fichero demasiado corto');
    const data = new DataView(buffer);
    check(data.getUint32(0, true) === MAGIC, 'firma incorrecta');
    check(data.getUint32(4, true) === 2, 'solo se admite la versión 2');
    const total = data.getUint32(8, true);
    check(total <= buffer.byteLength, 'longitud declarada mayor que el fichero');
    return total;
}

/** Bytes del trozo que empieza en `start`, comprobando su tipo y que cabe entero. */
function readChunk(buffer, start, type, total) {
    check(start + 8 <= total, 'falta un trozo');
    const data = new DataView(buffer, start, 8);
    const length = data.getUint32(0, true);
    check(data.getUint32(4, true) === type, 'trozo de tipo inesperado');
    check(start + 8 + length <= total, 'trozo cortado');
    return new Uint8Array(buffer, start + 8, length);
}

function readView(json, bin, index) {
    const view = json.bufferViews?.[index];
    check(view, `bufferView ${index} inexistente`);
    const start = view.byteOffset || 0;
    check(start + view.byteLength <= bin.length, 'bufferView fuera del trozo BIN');
    return bin.slice(start, start + view.byteLength);
}

function readAccessor(json, bin, index) {
    const accessor = json.accessors?.[index];
    check(accessor, `accessor ${index} inexistente`);
    check(!accessor.sparse, 'accessor disperso no admitido');
    const Type = TYPES[accessor.componentType];
    const itemSize = SIZES[accessor.type];
    check(Type && itemSize, 'tipo de accessor no admitido');
    const view = readView(json, bin, accessor.bufferView);
    const start = accessor.byteOffset || 0;
    const end = start + accessor.count * itemSize * Type.BYTES_PER_ELEMENT;
    check(end <= view.length, 'datos fuera de su bufferView');
    // La copia garantiza la alineación que exigen los TypedArray.
    return { array: new Type(view.slice(start, end).buffer), itemSize, normalized: Boolean(accessor.normalized) };
}

/**
 * Lee un fichero GLB.
 * @param {ArrayBuffer} buffer contenido del fichero
 * @returns {{json: object, view: function(number): Uint8Array, accessor: function(number): object}}
 * @throws {Error} «GLB: …» si el fichero no es válido o usa algo no admitido
 */
export function readGlb(buffer) {
    const total = readHeader(buffer);
    const text = readChunk(buffer, 12, JSON_CHUNK, total);
    const bin = readChunk(buffer, 20 + text.length, BIN_CHUNK, total);
    const json = JSON.parse(new TextDecoder().decode(text));
    return {
        json,
        view: index => readView(json, bin, index),
        accessor: index => readAccessor(json, bin, index)
    };
}
