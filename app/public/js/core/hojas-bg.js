/* eslint-disable no-var -- ES5 a propósito: la portada debe funcionar en webOS 3.5 */
// Inyecta el SVG de hojas como nodo DOM real (no background-image) para que
// la animación CSS de sus grupos no se congele al navegar entre páginas en Safari.
(function () {
    var REQUEST_TIMEOUT_MS = 10000;

    // Doble rAF: si la animación se activa en el mismo tick del innerHTML,
    // Safari no la arranca y Chrome la arranca antes de asentar el layout.
    function afterNextLayout(callback) {
        requestAnimationFrame(function () {
            requestAnimationFrame(callback);
        });
    }

    // XMLHttpRequest y no fetch: la portada debe funcionar en webOS 3.5
    function requestText(url, onSuccess, onFailure) {
        var request = new XMLHttpRequest();
        request.open('GET', url, true);
        request.timeout = REQUEST_TIMEOUT_MS;
        request.onload = function () {
            if (request.status === 200) onSuccess(request.responseText);
            else onFailure();
        };
        request.onerror = onFailure;
        request.ontimeout = onFailure;
        request.send();
    }

    function inject(animar) {
        if (!animar) document.documentElement.classList.add('xiro-bg-static');

        var layer = document.createElement('div');
        layer.className = 'hojas-bg-layer';
        layer.setAttribute('aria-hidden', 'true');
        document.body.appendChild(layer);

        requestText(
            '/images/hojas3.svg?v=20260828012843',
            function (svgText) {
                layer.innerHTML = svgText;
                if (!animar) return;
                afterNextLayout(function () {
                    layer.classList.add('is-animated');
                });
            },
            function () {
                layer.remove();
            }
        );
    }

    function shouldAnimate(settingsText) {
        try {
            return JSON.parse(settingsText).animarFondo !== false;
        } catch (error) {
            console.warn('Ajustes de fondo ilegibles:', error.message);
            return true;
        }
    }

    function start() {
        requestText(
            '/api/ui-settings',
            function (settingsText) {
                inject(shouldAnimate(settingsText));
            },
            function () {
                inject(true);
            }
        );
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
