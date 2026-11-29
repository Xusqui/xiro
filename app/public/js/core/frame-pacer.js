/**
 * @fileoverview Ritmo de dibujo de las animaciones a pantalla completa (fuegos, podio 3D). En
 * pantallas rápidas (120, 144, 240 Hz) salta un número entero de refrescos para quedarse cerca del
 * objetivo con un ritmo regular: limitar a 60 fps exactos en 144 Hz alternaría 2 y 3 refrescos y
 * se notaría el tirón. El refresco se estima con el intervalo mínimo reciente entre ticks de rAF:
 * los frames lentos alargan intervalos sueltos, pero no acortan ninguno.
 *
 * Script clásico y CommonJS a la vez: expone window.XiroFramePacer.
 */
(function (root) {
    'use strict';

    // Ticks recientes que cuentan para estimar el refresco
    const WINDOW = 30;
    // Un hueco mayor es una pausa (pestaña oculta), no un refresco
    const MAX_GAP_MS = 250;
    // Ticks medidos antes de empezar a saltar refrescos
    const MIN_SAMPLES = 3;

    /**
     * Cuántos refrescos se agrupan en cada frame dibujado.
     * @param {number} refreshMs - Intervalo entre refrescos de la pantalla.
     * @param {number} targetFps - Frames por segundo deseados.
     * @returns {number} Entero ≥ 1.
     */
    function divisorFor(refreshMs, targetFps) {
        const ratio = 1000 / targetFps / refreshMs;
        return Math.max(1, Math.floor(ratio + 0.2 + 1e-9));
    }

    /**
     * Crea un pacer independiente (uno por bucle de animación).
     * @returns {{ shouldRender: function(number, number): boolean, expectedInterval: function(number): number }}
     */
    function createFramePacer() {
        const gaps = [];
        let lastTick = null;
        let lastRender = null;

        function record(now) {
            const gap = lastTick === null ? 0 : now - lastTick;
            lastTick = now;
            if (gap <= 0 || gap > MAX_GAP_MS) return;
            gaps.push(gap);
            if (gaps.length > WINDOW) gaps.shift();
        }

        function refreshMs() {
            return gaps.length ? Math.min.apply(null, gaps) : 0;
        }

        return {
            /**
             * Decide si este tick de rAF dibuja. Ante un instante no válido dibuja: nunca congela.
             * @param {number} now - Marca de tiempo del tick (ms).
             * @param {number} targetFps - Frames por segundo deseados.
             * @returns {boolean}
             */
            shouldRender(now, targetFps) {
                if (!Number.isFinite(now)) return true;
                record(now);
                const refresh = refreshMs();
                const due = lastRender === null || gaps.length < MIN_SAMPLES || !(targetFps > 0) ||
                    now - lastRender >= (divisorFor(refresh, targetFps) - 0.5) * refresh;
                if (due) lastRender = now;
                return due;
            },

            /**
             * Intervalo esperado entre frames dibujados con el refresco estimado.
             * @param {number} targetFps - Frames por segundo deseados.
             * @returns {number} Milisegundos.
             */
            expectedInterval(targetFps) {
                const refresh = refreshMs();
                return refresh ? divisorFor(refresh, targetFps) * refresh : 1000 / targetFps;
            }
        };
    }

    const api = { createFramePacer: createFramePacer, divisorFor: divisorFor };

    root.XiroFramePacer = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
