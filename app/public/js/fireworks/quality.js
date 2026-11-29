/**
 * @fileoverview Regulador de la resolución interna de los fuegos. Solo actúa cuando se pierden
 * frames de forma sostenida: baja por escalones, nunca por debajo del equivalente a 1080p, y vuelve
 * a subir tras unos segundos limpios. Si una subida vuelve a ir mal, la siguiente espera el doble
 * (hasta un minuto) para no oscilar. En equipos que van fluidos la escala se queda en 1.
 *
 * Script clásico y CommonJS a la vez: expone window.FireworksQuality.
 */
(function (root) {
    'use strict';

    const FLOOR_PIXELS = 1920 * 1080;
    const WINDOW_FRAMES = 60;
    const LATE_FACTOR = 1.5;
    const LATE_RATIO = 0.25;
    const STEP = 0.8;
    const DOWN_COOLDOWN_MS = 2000;
    const UP_COOLDOWN_MS = 5000;
    const MAX_UPGRADE_WAIT_MS = 60000;
    // Si se vuelve a bajar antes de esto tras una subida, la subida fue prematura
    const FAILED_UPGRADE_MS = 15000;
    // Un hueco mayor es una pausa (pestaña oculta), no un frame lento
    const MAX_GAP_MS = 250;

    function roundScale(value) {
        return Math.round(value * 100) / 100;
    }

    /**
     * Escala mínima para un lienzo nativo de tantos píxeles.
     * @param {number} nativePixels - Píxeles del lienzo a resolución completa (CSS × dpr²).
     * @returns {number} Entre 0 y 1; 1 si no hay que adaptar nada.
     */
    function minScaleFor(nativePixels) {
        if (!Number.isFinite(nativePixels) || nativePixels <= FLOOR_PIXELS) return 1;
        return Math.sqrt(FLOOR_PIXELS / nativePixels);
    }

    /**
     * Crea un regulador para un tamaño de lienzo.
     * @param {{ nativePixels: number }} options
     * @returns {{ getScale: function(): number, onFrame: function(number, number): boolean }}
     */
    function createQualityGovernor(options) {
        const minScale = minScaleFor(options && options.nativePixels);
        const state = { scale: 1, frames: 0, late: 0, cleanMs: 0, sinceChange: 0, lastDir: null, upgradeWait: UP_COOLDOWN_MS };

        function setScale(value, dir) {
            if (dir === 'down' && state.lastDir === 'up' && state.sinceChange < FAILED_UPGRADE_MS) {
                state.upgradeWait = Math.min(MAX_UPGRADE_WAIT_MS, state.upgradeWait * 2);
            }
            state.scale = value;
            state.lastDir = dir;
            state.sinceChange = 0;
            state.cleanMs = 0;
            return true;
        }

        function tryDowngrade() {
            const ratio = state.late / state.frames;
            state.frames = 0;
            state.late = 0;
            if (ratio < LATE_RATIO || state.sinceChange < DOWN_COOLDOWN_MS || state.scale <= minScale) return false;
            return setScale(Math.max(minScale, roundScale(state.scale * STEP)), 'down');
        }

        function tryUpgrade() {
            if (state.scale >= 1 || state.cleanMs < state.upgradeWait || state.sinceChange < UP_COOLDOWN_MS) return false;
            return setScale(Math.min(1, roundScale(state.scale / STEP)), 'up');
        }

        return {
            /** @returns {number} Escala actual de la resolución interna (1 = completa). */
            getScale() {
                return state.scale;
            },

            /**
             * Registra un frame dibujado.
             * @param {number} intervalMs - Tiempo desde el frame anterior.
             * @param {number} expectedMs - Intervalo esperado según el refresco.
             * @returns {boolean} true si la escala acaba de cambiar.
             */
            onFrame(intervalMs, expectedMs) {
                if (minScale === 1 || !(intervalMs > 0) || intervalMs > MAX_GAP_MS || !(expectedMs > 0)) return false;
                const late = intervalMs > expectedMs * LATE_FACTOR;
                state.frames++;
                state.sinceChange += intervalMs;
                state.late += late ? 1 : 0;
                state.cleanMs = late ? 0 : state.cleanMs + intervalMs;
                if (state.frames >= WINDOW_FRAMES && tryDowngrade()) return true;
                return tryUpgrade();
            }
        };
    }

    const api = { createQualityGovernor: createQualityGovernor };

    root.FireworksQuality = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
