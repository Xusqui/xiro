/* eslint-disable no-var -- ES5 a propósito: la portada debe funcionar en webOS 3.5 */
(function () {
    'use strict';

    // Chrome 38 / WebOS 3.5 (TVs antiguas objetivo, ver README) no soportan CSS
    // Grid ni backdrop-filter; los usamos como proxy de "dispositivo antiguo".
    function _isOldDevice() {
        if (!window.CSS || typeof CSS.supports !== 'function') return true;
        var hasGrid = CSS.supports('display', 'grid');
        var hasBackdropFilter =
            CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
        return !hasGrid || !hasBackdropFilter;
    }

    function _shouldShowTvCard(mode) {
        if (mode === 'old_devices_only') return _isOldDevice();
        return mode !== 'never';
    }

    function _applyUiSettings(s) {
        var cardTv = document.getElementById('card-tv');
        if (cardTv) cardTv.hidden = !_shouldShowTvCard(s.tvCardMode);

        var cardStandalone = document.getElementById('card-standalone');
        if (cardStandalone) cardStandalone.hidden = s.showStandaloneCard === false;
    }

    function _pollUiSettings() {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', '/api/ui-settings', true);
        xhr.onreadystatechange = function () {
            if (xhr.readyState === 4 && xhr.status === 200) {
                try {
                    var r = JSON.parse(xhr.responseText);
                    _applyUiSettings(r);
                } catch (e) {
                    console.warn('Ajustes de portada ilegibles:', e.message);
                }
            }
        };
        xhr.send();
    }

    _pollUiSettings();
    setInterval(_pollUiSettings, 3000);

    // Ambient background gradient is a nonessential loop; stop it while the tab is hidden.
    document.addEventListener('visibilitychange', function () {
        document.documentElement.classList.toggle('xiro-tab-hidden', document.hidden);
    });

    if (typeof setupSmartPrefetch === 'function') {
        setupSmartPrefetch({
            selector: '#card-presenter',
            pageUrl: './presentador.html',
            moduleUrls: ['/js/presenter/presenter-main.js?v=20260615-130507'],
            hoverDelayMs: 140
        });
    }
})();
