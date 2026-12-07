/**
 * @fileoverview Estado del reparto en «El Triángulo»: recuerda los ingredientes y el reparto elegido.
 * Sin imports: usa el núcleo global core/triangle-recipe.js.
 */

let triangleLabels = null;
let triangleMix = null;

/**
 * Inicia una pregunta de triángulo: recuerda los ingredientes y olvida el reparto.
 * @param {string[]} labels - Nombres de los ingredientes
 */
export function startTriangle(labels) {
    triangleLabels = [...labels];
    triangleMix = null;
}

/**
 * Guarda un reparto si es válido (suma 100).
 * @param {number[]} mix - Reparto de porcentajes [a, b, c]
 * @returns {boolean} true si se guardó
 */
export function setTriangleMix(mix) {
    if (!window.XiroTriangle.normalizeMix(mix)) return false;
    triangleMix = [...mix];
    return true;
}

/**
 * Devuelve el reparto elegido o null.
 * @returns {number[]|null}
 */
export function getTriangleMix() {
    return triangleMix ? [...triangleMix] : null;
}

/**
 * Devuelve los ingredientes o null.
 * @returns {string[]|null}
 */
export function getTriangleLabels() {
    return triangleLabels ? [...triangleLabels] : null;
}

/**
 * Borra el estado del triángulo.
 */
export function clearTriangle() {
    triangleLabels = null;
    triangleMix = null;
}

/**
 * Crea el payload para enviar la respuesta.
 * @param {Object} room - { sessionId } o { pin }
 * @param {string} nickname - Apodo del jugador
 * @param {string} requestId - ID único de la respuesta
 * @returns {Object|null} Payload con los datos o null si no hay reparto
 */
export function trianglePayload(room, nickname, requestId) {
    const mix = getTriangleMix();
    if (!mix) return null;
    return {
        ...room,
        nickname,
        answerType: 'triangle',
        mix,
        requestId
    };
}
