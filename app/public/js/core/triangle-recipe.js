/**
 * @fileoverview Núcleo compartido de «El Triángulo»: reglas de la receta y del reparto del
 * jugador, y geometría del triángulo.
 *
 * La receta son tres ingredientes y su porcentaje: { labels: [3], parts: [3], source }. El
 * jugador reparte 100 entre ellos en enteros (mix). El servidor solo conoce ese reparto; la
 * geometría sirve a las pantallas que lo dibujan como un punto de un triángulo.
 *
 * ES5 a propósito (webOS 3.5): nada de =>, plantillas, ?., ?? ni spread.
 * Expone window.XiroTriangle y module.exports (Node/Jest).
 */
(function (root) {
    'use strict';

    var LIMITS = {
        PARTS: 3,
        MAX_LABEL_LENGTH: 30,
        MAX_SOURCE_LENGTH: 200,
        DEFAULT_MAX_POINTS: 100,
        EXACT_DEVIATION: 3,
        EXACT_BONUS: 20,
        DEFAULT_TOLERANCE: 30,
        MIN_TOLERANCE: 1,
        MAX_TOLERANCE: 100
    };

    function isNumber(value) {
        return typeof value === 'number' && isFinite(value);
    }

    /**
     * Comprueba si una mezcla es válida (3 enteros entre 0 y 100 que suman 100).
     * @param {*} raw - Mezcla tal como llega
     * @returns {Array<number>|null} null si no es válida
     */
    function normalizeMix(raw) {
        if (!Array.isArray(raw) || raw.length !== LIMITS.PARTS) return null;
        var sum = 0;
        var parts = [];
        for (var i = 0; i < LIMITS.PARTS; i++) {
            var value = raw[i];
            if (typeof value !== 'number' || !isFinite(value) || Math.floor(value) !== value || value < 0 || value > 100) return null;
            sum += value;
            parts.push(value);
        }
        if (sum !== 100) return null;
        return parts;
    }

    /**
     * ¿Por qué no vale una receta?
     * @param {*} raw - Receta tal como llega
     * @returns {string|null} código de error o null si es válida
     */
    function recipeError(raw) {
        if (!raw || typeof raw !== 'object' || !Array.isArray(raw.labels)) return 'missing';
        if (raw.labels.length !== LIMITS.PARTS) return 'bad_label';
        var labels = [];
        for (var i = 0; i < LIMITS.PARTS; i++) {
            var label = raw.labels[i];
            if (typeof label !== 'string') return 'bad_label';
            label = label.trim();
            if (label === '' || label.length > LIMITS.MAX_LABEL_LENGTH) return 'bad_label';
            labels.push(label);
        }
        for (i = 0; i < LIMITS.PARTS; i++) {
            for (var j = i + 1; j < LIMITS.PARTS; j++) {
                if (labels[i].toLowerCase() === labels[j].toLowerCase()) return 'duplicate_label';
            }
        }
        if (normalizeMix(raw.parts) === null) return 'bad_parts';
        if (raw.source !== undefined && raw.source !== null) {
            if (typeof raw.source !== 'string' || raw.source.trim().length > LIMITS.MAX_SOURCE_LENGTH) return 'bad_source';
        }
        return null;
    }

    /**
     * Normaliza una receta: etiquetas sin espacios, partes validadas, fuente.
     * @param {*} raw - Receta tal como llega
     * @returns {{labels: Array<string>, parts: Array<number>, source: string|null}|null} null si no es válida
     */
    function normalizeRecipe(raw) {
        if (recipeError(raw)) return null;
        var labels = [];
        for (var i = 0; i < LIMITS.PARTS; i++) {
            labels.push(raw.labels[i].trim());
        }
        var source = raw.source ? raw.source.trim() : '';
        return {
            labels: labels,
            parts: normalizeMix(raw.parts),
            source: source || null
        };
    }

    /**
     * Receta guardada, como objeto (JSONB de pg) o como texto JSON (importaciones, tests).
     * @param {*} raw
     * @returns {{labels: Array<string>, parts: Array<number>, source: string|null}|null} null si no es válida
     */
    function parseRecipe(raw) {
        if (typeof raw !== 'string') return normalizeRecipe(raw);
        try {
            return normalizeRecipe(JSON.parse(raw));
        } catch (error) {
            // Texto corrupto: se trata como receta ausente y quien llama ya la rechaza
            return null;
        }
    }

    /**
     * Puntos de porcentaje mal colocados: la mitad de la suma de las diferencias.
     * @param {Array<number>} mix - Primera mezcla
     * @param {Array<number>} parts - Segunda mezcla
     * @returns {number} De 0 (idénticas) a 100
     */
    function deviation(mix, parts) {
        var total = 0;
        for (var i = 0; i < LIMITS.PARTS; i++) {
            total += Math.abs(mix[i] - parts[i]);
        }
        return total / 2;
    }

    /**
     * Normaliza tolerancia: número entre 1 y 100, o 30 por defecto.
     * @param {*} raw - Valor guardado (número o texto numérico)
     * @returns {number} Entre MIN_TOLERANCE y MAX_TOLERANCE; DEFAULT_TOLERANCE si falta o no es un número
     */
    function normalizeTolerance(raw) {
        if (raw === undefined || raw === null || raw === '' || !isFinite(Number(raw))) return LIMITS.DEFAULT_TOLERANCE;
        return Math.min(LIMITS.MAX_TOLERANCE, Math.max(LIMITS.MIN_TOLERANCE, Math.round(Number(raw))));
    }

    /**
     * Convierte pesos en una mezcla de 100 puntos.
     * @param {Array<number>} weights - Pesos (3 números >= 0)
     * @returns {Array<number>|null} null si no es válida
     */
    function fromWeights(weights) {
        if (!Array.isArray(weights) || weights.length !== LIMITS.PARTS) return null;
        var sum = 0;
        for (var i = 0; i < LIMITS.PARTS; i++) {
            if (!isNumber(weights[i]) || weights[i] < 0) return null;
            sum += weights[i];
        }
        if (sum <= 0) return null;
        var parts = [];
        var total = 0;
        for (i = 0; i < LIMITS.PARTS; i++) {
            var value = Math.floor(weights[i] / sum * 100);
            parts.push(value);
            total += value;
        }
        if (total === 100) return parts;
        // Distribuir los puntos restantes usando el método del resto más grande
        var remainder = 100 - total;
        var remainders = [];
        for (i = 0; i < LIMITS.PARTS; i++) {
            remainders.push(weights[i] / sum * 100 - parts[i]);
        }
        for (i = 0; i < remainder; i++) {
            var maxIndex = 0;
            for (var j = 1; j < LIMITS.PARTS; j++) {
                if (remainders[j] > remainders[maxIndex]) maxIndex = j;
            }
            parts[maxIndex]++;
            remainders[maxIndex] = 0;
        }
        return parts;
    }

    /**
     * Convierte un punto en una mezcla.
     * @param {{x: number, y: number}} point - Punto en la caja 0-1; fuera del triángulo cuenta como el borde
     * @returns {Array<number>|null} null si no es válido
     */
    function pointToMix(point) {
        if (!point || !isNumber(point.x) || !isNumber(point.y)) return null;
        // Coordenadas barycéntricas: vértices en (0.5, 0), (0, 1), (1, 1)
        var w1 = 1 - point.y;
        var w3 = point.x - w1 * 0.5;
        var w2 = 1 - w1 - w3;
        // Asegurar que los pesos son no negativos
        if (w1 < 0) w1 = 0;
        if (w2 < 0) w2 = 0;
        if (w3 < 0) w3 = 0;
        return fromWeights([w1, w2, w3]);
    }

    /**
     * Convierte una mezcla en un punto.
     * @param {Array<number>} mix - Mezcla de 100 puntos
     * @returns {{x: number, y: number}|null} null si no es válida
     */
    function mixToPoint(mix) {
        if (normalizeMix(mix) === null) return null;
        var x = (mix[0] * 0.5 + mix[2]) / 100;
        var y = 1 - mix[0] / 100;
        return { x: x, y: y };
    }

    var api = {
        LIMITS: LIMITS,
        normalizeMix: normalizeMix,
        recipeError: recipeError,
        normalizeRecipe: normalizeRecipe,
        parseRecipe: parseRecipe,
        deviation: deviation,
        normalizeTolerance: normalizeTolerance,
        fromWeights: fromWeights,
        pointToMix: pointToMix,
        mixToPoint: mixToPoint
    };

    root.XiroTriangle = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
