/**
 * @fileoverview Despliegue y plegado del cajón de la tarjeta que pide la contraseña de lanzamiento
 * (core/launch-card-form.js). Los tiempos y las curvas están en css/launch-card.css; aquí solo se fija
 * el alto en píxeles mientras dura la transición (el alto no se puede animar hasta «auto») y se espera
 * a que acabe. Sin transiciones en el CSS (movimiento reducido o CSS sin cargar) todo ocurre al momento.
 * Para webOS 3.5 (tv.html): nada de =>, plantillas, ?., ?? ni spread.
 * Expone window.XiroLaunchCardMotion y module.exports (Node/Jest).
 */
(function (root) {
    'use strict';

    const ENTERING_CLASS = 'is-entering';
    const LEAVING_CLASS = 'is-leaving';
    // Margen tras la transición más larga antes de dar el paso por terminado
    const END_MARGIN_MS = 50;

    /**
     * @param {string} list - Valor calculado como «.28s, 60ms»
     * @returns {number[]} Cada tiempo en milisegundos (0 si no se entiende)
     */
    function parseTimesMs(list) {
        return String(list || '')
            .split(',')
            .map(function (part) {
                const value = parseFloat(part);
                if (isNaN(value)) return 0;
                return part.indexOf('ms') !== -1 ? value : value * 1000;
            });
    }

    /**
     * @param {HTMLElement} element
     * @returns {number} Lo que tarda su transición más larga (duración + retraso), en ms
     */
    function transitionTimeMs(element) {
        const style = root.getComputedStyle(element);
        const durations = parseTimesMs(style.transitionDuration);
        const delays = parseTimesMs(style.transitionDelay);
        let longest = 0;
        for (let i = 0; i < durations.length; i++) {
            if (durations[i] > 0) longest = Math.max(longest, durations[i] + delays[i % delays.length]);
        }
        return longest;
    }

    /** @returns {number} Lo que tarda el paso entero: el cajón o su contenido, lo que acabe más tarde */
    function stepTimeMs(drawer) {
        const content = drawer.firstChild;
        return Math.max(transitionTimeMs(drawer), content ? transitionTimeMs(content) : 0);
    }

    function stopPending(drawer) {
        if (drawer.launchCardMotionTimer) root.clearTimeout(drawer.launchCardMotionTimer);
        drawer.launchCardMotionTimer = null;
        drawer.launchCardMotionDone = null;
    }

    /**
     * Termina ya el paso en curso del cajón (despliegue o plegado), si lo hay.
     * @param {HTMLElement} drawer
     */
    function finish(drawer) {
        const done = drawer.launchCardMotionDone;
        stopPending(drawer);
        if (done) done();
    }

    /** El paso acaba con la transición del alto del propio cajón; el temporizador es el respaldo. */
    function listenForHeightEnd(drawer) {
        if (drawer.launchCardMotionListening) return;
        drawer.launchCardMotionListening = true;
        drawer.addEventListener('transitionend', function (event) {
            // Las transiciones del contenido también llegan aquí (burbujean): solo cuenta el alto del cajón
            if (event.target === drawer && event.propertyName === 'height') finish(drawer);
        });
    }

    /**
     * Alto que perdió la tarjeta al esconder su pie: el cajón arranca y termina ahí, así la tarjeta
     * nunca encoge antes de crecer ni salta al volver el pie.
     */
    function rememberRestHeight(drawer, cardHeightBefore) {
        const lostHeight = (cardHeightBefore || 0) - drawer.parentNode.offsetHeight;
        drawer.launchCardRestHeight = lostHeight > 0 ? lostHeight : 0;
        return drawer.launchCardRestHeight;
    }

    function finishAfter(drawer, waitMs, done) {
        stopPending(drawer);
        drawer.launchCardMotionDone = done;
        drawer.launchCardMotionTimer = root.setTimeout(function () {
            finish(drawer);
        }, waitMs + END_MARGIN_MS);
    }

    /**
     * Despliega el cajón recién puesto en la tarjeta: desde el alto que ocupaba el pie hasta su alto
     * natural mientras entra el contenido.
     * @param {HTMLElement} drawer
     * @param {number} [cardHeightBefore] - Alto de la tarjeta antes de abrirla (con su pie)
     */
    function expand(drawer, cardHeightBefore) {
        // Los tiempos se leen antes: el punto de partida (is-entering) va sin transición
        const waitMs = stepTimeMs(drawer);
        const animatesHeight = transitionTimeMs(drawer) > 0;
        listenForHeightEnd(drawer);
        drawer.classList.add(ENTERING_CLASS);
        if (animatesHeight) {
            drawer.style.height = '0px';
            drawer.style.height = rememberRestHeight(drawer, cardHeightBefore) + 'px';
        }
        // Leer el tamaño obliga a pintar el punto de partida antes de que empiece la transición
        drawer.getBoundingClientRect();
        drawer.classList.remove(ENTERING_CLASS);
        if (waitMs <= 0) return;
        if (animatesHeight) drawer.style.height = drawer.scrollHeight + 'px';
        finishAfter(drawer, waitMs, function () {
            drawer.style.height = '';
        });
    }

    /**
     * Pliega el cajón desde el alto que tenga (también a mitad del despliegue) hasta el alto del pie y
     * después llama a done, que lo quita y deja volver el pie. Sin transiciones, llama a done al momento.
     * @param {HTMLElement} drawer
     * @param {function()} done
     */
    function collapse(drawer, done) {
        stopPending(drawer);
        listenForHeightEnd(drawer);
        const startHeight = drawer.offsetHeight;
        drawer.classList.remove(ENTERING_CLASS);
        drawer.classList.add(LEAVING_CLASS);
        const waitMs = stepTimeMs(drawer);
        if (waitMs <= 0) {
            done();
            return;
        }
        if (transitionTimeMs(drawer) > 0) {
            drawer.style.height = startHeight + 'px';
            drawer.getBoundingClientRect();
            drawer.style.height = (drawer.launchCardRestHeight || 0) + 'px';
        }
        finishAfter(drawer, waitMs, done);
    }

    const api = Object.freeze({
        expand: expand,
        collapse: collapse,
        finish: finish
    });

    root.XiroLaunchCardMotion = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
