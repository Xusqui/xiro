/* eslint-disable no-var -- ES5: lo carga la portada en televisores con webOS 3.5 (Chromium 38) */
/**
 * @fileoverview Mide lo que tarda la página en el navegador del usuario y, al salir, envía una nota por
 * medida (0 bien, 1 regular, 2 lento) a /api/page-speed. Ver docs/PERFORMANCE.md.
 *
 * No estorba a la partida: solo escucha, no repite nada y envía una vez, con sendBeacon. No guarda nada
 * en el dispositivo ni envía tiempos sueltos. ES5: también lo carga la portada en televisores antiguos.
 */
(function () {
    'use strict';

    var PAGES = { '/': 'inicio', '/index': 'inicio', '/jugador': 'jugador', '/presentador': 'presentador', '/admin': 'admin', '/standalone': 'standalone' };
    // [hasta aquí bien, hasta aquí regular]. Umbrales de Core Web Vitals, salvo «ready» (página lista para usar)
    var LIMITS = {
        ttfb: [800, 1800],
        fcp: [1800, 3000],
        lcp: [2500, 4000],
        ready: [3000, 6000],
        inp: [200, 500],
        cls: [0.1, 0.25]
    };
    var SHIFT_GAP_MS = 1000;
    var SHIFT_WINDOW_MS = 5000;
    // Solo interesan las interacciones que se notan; por debajo ni se apuntan
    var MIN_INTERACTION_MS = 40;
    // Se perdona la peor de cada 50: en una partida larga siempre hay alguna suelta
    var INTERACTIONS_PER_OUTLIER = 50;

    var page = PAGES[window.location.pathname.replace(/\.html$/, '')];
    var canSend = window.navigator && typeof window.navigator.sendBeacon === 'function';
    var performance = window.performance;
    if (!page || !canSend || !performance || !performance.getEntriesByType) return;

    var values = {};
    var slowInteractions = {};
    var interactionIds = {};
    var interactionCount = 0;
    var shift = { start: 0, last: 0, sum: 0 };
    // En una pestaña abierta en segundo plano el navegador retrasa el pintado: no sería una medida
    var startedVisible = document.visibilityState === 'visible';
    var isSent = false;

    function rate(metric, value) {
        if (value <= LIMITS[metric][0]) return 0;
        return value <= LIMITS[metric][1] ? 1 : 2;
    }

    function onPaint(entry) {
        if (entry.name === 'first-contentful-paint') values.fcp = entry.startTime;
    }

    function onLargestPaint(entry) {
        values.lcp = entry.startTime;
    }

    /** Los saltos seguidos cuentan juntos (como mucho 5 s); vale la peor ráfaga. */
    function onShift(entry) {
        if (entry.hadRecentInput) return;
        var isSameBurst = entry.startTime - shift.last < SHIFT_GAP_MS && entry.startTime - shift.start < SHIFT_WINDOW_MS;
        if (!isSameBurst) shift = { start: entry.startTime, last: entry.startTime, sum: 0 };
        shift.last = entry.startTime;
        shift.sum += entry.value;
        values.cls = Math.max(values.cls || 0, shift.sum);
    }

    /** Un toque produce varios eventos con el mismo identificador: cuenta el más largo. */
    function onInteraction(entry) {
        var id = entry.interactionId;
        if (!id) return;
        if (!interactionIds[id]) {
            interactionIds[id] = true;
            interactionCount += 1;
        }
        slowInteractions[id] = Math.max(slowInteractions[id] || 0, entry.duration);
    }

    function worstInteraction() {
        var durations = [];
        for (var id in slowInteractions) {
            if (Object.prototype.hasOwnProperty.call(slowInteractions, id)) durations.push(slowInteractions[id]);
        }
        durations.sort(function (a, b) { return b - a; });
        return durations[Math.floor(interactionCount / INTERACTIONS_PER_OUTLIER)];
    }

    function observe(type, onEntry, options) {
        if (typeof window.PerformanceObserver !== 'function') return;
        try {
            var observer = new window.PerformanceObserver(function (list) {
                list.getEntries().forEach(onEntry);
            });
            observer.observe(options || { type: type, buffered: true });
        } catch (error) {
            // Navegador sin esa medida: se envían las demás
            if (window.console && window.console.info) window.console.info('Not measurable here: ' + type, error.message);
        }
    }

    function canMeasure(type) {
        var supported = window.PerformanceObserver && window.PerformanceObserver.supportedEntryTypes;
        return Boolean(supported) && supported.indexOf(type) !== -1;
    }

    function readNavigation() {
        var navigation = performance.getEntriesByType('navigation')[0];
        if (!navigation) return;
        if (navigation.responseStart > 0) values.ttfb = navigation.responseStart;
        // 0 si se sale antes de que la página esté lista
        if (navigation.domContentLoadedEventEnd > 0) values.ready = navigation.domContentLoadedEventEnd;
    }

    function buildMetrics() {
        var metrics = {};
        readNavigation();
        values.inp = worstInteraction();
        for (var metric in LIMITS) {
            if (typeof values[metric] === 'number') metrics[metric] = rate(metric, values[metric]);
        }
        return metrics;
    }

    function send() {
        if (isSent) return;
        var metrics = buildMetrics();
        if (Object.keys(metrics).length === 0) return;
        isSent = true;
        var body = new window.Blob([JSON.stringify({ v: 1, page: page, metrics: metrics })], { type: 'application/json' });
        window.navigator.sendBeacon('/api/page-speed', body);
    }

    if (startedVisible) {
        observe('paint', onPaint);
        observe('largest-contentful-paint', onLargestPaint);
    }
    // Sin saltos no llega ninguna entrada, y esa es justo la visita perfecta
    if (canMeasure('layout-shift')) values.cls = 0;
    observe('layout-shift', onShift);
    observe('event', onInteraction, { type: 'event', buffered: true, durationThreshold: MIN_INTERACTION_MS });
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') send();
    });
    // Safari no siempre avisa con visibilitychange al cerrar o cambiar de página
    window.addEventListener('pagehide', send);
})();
