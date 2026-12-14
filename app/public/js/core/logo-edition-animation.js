/* eslint-disable no-var -- ES5 a propósito: la portada debe funcionar en webOS 3.5 */
/**
 * @fileoverview Decide cuándo se ve la animación de fondo de la edición del logo: en la
 * portada, siempre; en el presentador, solo antes de la partida (selección de juego, configuración
 * y lobby). La dibuja js/core/ambient-particles.js. Ver docs/LOGO_EDITIONS.md.
 */
(function () {
    'use strict';

    var REQUEST_TIMEOUT_MS = 10000;
    // Pantallas del presentador anteriores a la partida. «reconnecting» no: puede volver a una pregunta
    var PRE_GAME_SELECTOR = [
        '#btn-empezar',
        '[data-presenter-view]:not([data-presenter-view="reconnecting"])',
        '[data-presenter-action="team-count"]',
        '#teams-form'
    ].join(',');

    function canAnimate() {
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        // TV antiguas (webOS 3.5): sin potencia para animar un canvas a pantalla completa
        return Boolean(window.CSS && CSS.supports && CSS.supports('display', 'grid'));
    }

    function isBeforeGame() {
        var lobbyMain = document.getElementById('lobby-main');
        if (!lobbyMain || lobbyMain.style.display === 'none') return false;
        return lobbyMain.querySelector(PRE_GAME_SELECTOR) !== null;
    }

    function syncWithScreen(animation) {
        if (isBeforeGame()) {
            window.XiroAmbientParticles.start(animation);
        } else {
            window.XiroAmbientParticles.stop();
        }
    }

    function followPresenter(animation) {
        var observer = new MutationObserver(function () {
            watch();
            syncWithScreen(animation);
        });
        // Se repite en cada aviso porque #lobby-main puede crearse de nuevo; observar dos veces el
        // mismo nodo no duplica los avisos
        function watch() {
            var lobbyMain = document.getElementById('lobby-main');
            observer.observe(document.body, { childList: true });
            if (lobbyMain) {
                observer.observe(lobbyMain, { childList: true, attributes: true, attributeFilter: ['style'] });
            }
        }
        watch();
        syncWithScreen(animation);
    }

    function applySettings(settings) {
        if (!settings.logoAnimation || settings.animarFondo === false) return;
        if (document.getElementById('lobby-main')) {
            followPresenter(settings.logoAnimation);
        } else {
            window.XiroAmbientParticles.start(settings.logoAnimation);
        }
    }

    function warnNoAnswer() {
        console.warn('Animación de fondo no disponible: sin respuesta del servidor');
    }

    function requestSettings() {
        var request = new XMLHttpRequest();
        request.open('GET', '/api/ui-settings', true);
        request.timeout = REQUEST_TIMEOUT_MS;
        request.onload = function () {
            if (request.status !== 200) return;
            try {
                applySettings(JSON.parse(request.responseText));
            } catch (error) {
                console.warn('Animación de fondo no disponible:', error.message);
            }
        };
        request.onerror = request.ontimeout = warnNoAnswer;
        request.send();
    }

    function start() {
        if (canAnimate()) requestSettings();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
