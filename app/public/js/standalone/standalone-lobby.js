/**
 * @fileoverview Pantalla de selección de juego para modo Standalone
 * Permite al usuario elegir entre bancos y juegos personalizados disponibles
 */

'use strict';

globalThis.StandaloneLobby = (() => {
    // standalone.html carga standalone-question-common.js antes que este script
    const { escapeHtml } = StandaloneQuestionCommon;
    const state = {
        games: [],
        filteredGames: [],
        currentFilter: 'all',
        searchTerm: '',
        searchResults: null, // null = sin búsqueda activa
        searching: false
    };

    // Búsqueda AJAX por PIN o título
    const MIN_SEARCH_LENGTH = 3;
    const SEARCH_DELAY_MS = 300;
    let searchTimer = null;
    let searchRequest = null;

    /**
     * /api/ui-settings/standalone-games devuelve `type` como etiqueta legible
     * en español ("Juego", "Juego Personalizado", "Banco", "Quiz", "Trivial"),
     * no como valor normalizado (ver dbService.getPinsForPresenter). La
     * normalizamos aquí para poder filtrar/colorear sin tocar el backend.
     */
    function _normalizeType(rawType) {
        const value = String(rawType || '').toLowerCase();
        if (value.includes('trivial')) return 'trivial';
        if (value.includes('personalizado') || value.includes('custom')) return 'custom';
        return 'bank';
    }

    function _applyFilter(filter) {
        state.currentFilter = filter;
        // El filtro solo actúa en el Catálogo: Destacados y Más jugados se ven siempre
        state.filteredGames = StandaloneGameSections.catalogGames(state.searchResults ?? state.games, filter);
        _renderGames();
    }

    function _renderMessage(container, text, withSpinner) {
        const spinner = withSpinner ? '<i class="fas fa-spinner fa-spin"></i>' : '';
        container.innerHTML = `<div class="${withSpinner ? 'loading-state' : 'empty-state'}">${spinner}<p>${escapeHtml(text)}</p></div>`;
    }

    function _renderRanked() {
        const ranked = document.getElementById('games-ranked');
        if (ranked) ranked.innerHTML = state.searching ? '' : StandaloneGameSections.rankedHtml(state.searchResults ?? state.games);
    }

    function _emptyCatalogText() {
        const source = state.searchResults ?? state.games;
        const allAbove = StandaloneGameSections.allAboveText(source, state.currentFilter);
        if (allAbove) return allAbove;
        if (!state.searchResults) return window.XiroI18n?.t('standalone.lobby.empty') || 'No hay juegos disponibles.';
        const term = state.searchTerm.trim();
        return (
            window.XiroI18n?.t('standalone.lobby.search.no_results', { term }) || 'No se han encontrado juegos para "{term}".'
        ).replace('{term}', term);
    }

    function _renderGames() {
        const container = document.getElementById('games-container');
        if (!container) return;
        _renderRanked();

        if (state.searching) {
            _renderMessage(container, window.XiroI18n?.t('standalone.lobby.search.loading') || 'Buscando...', true);
            return;
        }

        if (state.filteredGames.length === 0) {
            _renderMessage(container, _emptyCatalogText(), false);
            return;
        }

        container.innerHTML = state.filteredGames.map(game => StandaloneGameCard.html(game)).join('');
    }

    function _requestGames(query, onSuccess, onError) {
        const xhr = new XMLHttpRequest();
        const url = '/api/ui-settings/standalone-games' + (query ? `?q=${encodeURIComponent(query)}` : '');
        xhr.open('GET', url, true);
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status !== 200) {
                onError(new Error(`HTTP ${xhr.status}`));
                return;
            }
            try {
                const data = JSON.parse(xhr.responseText);
                const normalized = (data.games || []).map(g => ({ ...g, type: _normalizeType(g.type) }));
                // El modo Trivial (tablero) no encaja en el flujo lineal de Standalone.
                onSuccess(normalized.filter(g => g.type !== 'trivial'));
            } catch (e) {
                onError(e);
            }
        };
        xhr.send();
        return xhr;
    }

    function _loadGames() {
        _requestGames(
            '',
            games => {
                state.games = games;
                _applyFilter(state.currentFilter);
            },
            err => console.error('Error loading games:', err)
        );
    }

    function _cancelSearch() {
        clearTimeout(searchTimer);
        searchTimer = null;
        if (searchRequest) {
            const request = searchRequest;
            searchRequest = null;
            request.abort();
        }
        state.searching = false;
    }

    /**
     * Búsqueda por PIN o título contra el servidor, a partir de MIN_SEARCH_LENGTH
     * caracteres. Por debajo de ese mínimo se vuelve a mostrar la lista completa.
     */
    function _search(value) {
        state.searchTerm = String(value || '');
        const term = state.searchTerm.trim();
        _cancelSearch();

        if (term.length < MIN_SEARCH_LENGTH) {
            state.searchResults = null;
            _applyFilter(state.currentFilter);
            return;
        }

        state.searching = true;
        _renderGames();
        searchTimer = setTimeout(() => {
            searchTimer = null;
            const request = _requestGames(
                term,
                games => {
                    if (searchRequest !== request) return;
                    searchRequest = null;
                    state.searching = false;
                    state.searchResults = games;
                    _applyFilter(state.currentFilter);
                },
                err => {
                    if (searchRequest !== request) return; // abortada por una búsqueda posterior
                    searchRequest = null;
                    console.error('Error searching games:', err);
                    state.searching = false;
                    state.searchResults = [];
                    _applyFilter(state.currentFilter);
                }
            );
            searchRequest = request;
        }, SEARCH_DELAY_MS);
    }

    function _setupSearchField() {
        const input = document.getElementById('standalone-search');
        if (!input) return;
        input.addEventListener('input', () => _search(input.value));
    }

    function _nicknameInput() {
        return document.getElementById('standalone-nickname');
    }

    function _setupNicknameField() {
        const input = _nicknameInput();
        if (!input) return;

        const saved = StandaloneState.getNickname();
        if (saved) input.value = saved;

        input.addEventListener('input', () => {
            input.classList.remove('is-invalid');
            StandaloneState.setNickname(input.value.trim());
        });
    }

    function _startGame(pin) {
        if (typeof StandaloneGame !== 'undefined') {
            StandaloneGame.startGame(pin);
        }
    }

    /** Pide el apodo y, al darlo, sigue con onReady (empezar o abrir la tarjeta protegida). */
    function _promptForNickname(onReady) {
        const input = _nicknameInput();
        input?.classList.add('is-invalid');

        if (typeof window.mostrarModalInput !== 'function') {
            input?.focus();
            return;
        }

        window.mostrarModalInput(
            window.XiroI18n?.t('standalone.lobby.nickname_required_title') || 'Apodo requerido',
            window.XiroI18n?.t('standalone.lobby.nickname_required_message') ||
                'Por favor, introduce tu apodo para continuar.',
            {
                tipo: 'warning',
                placeholder: window.XiroI18n?.t('standalone.lobby.nickname_placeholder') || 'Tu apodo',
                textoConfirm: window.XiroI18n?.t('standalone.lobby.nickname_required_confirm') || 'Entendido',
                onConfirm: nickname => {
                    if (input) {
                        input.value = nickname;
                        input.classList.remove('is-invalid');
                    }
                    StandaloneState.setNickname(nickname);
                    onReady();
                }
            }
        );
    }

    /** El apodo se pide antes de abrir la tarjeta de un juego protegido. */
    function _selectCard(card) {
        const openOrStart = () => StandaloneGameCard.select(card, _startGame);
        const nickname = (_nicknameInput()?.value || '').trim();
        if (!nickname) {
            _promptForNickname(openOrStart);
            return;
        }
        StandaloneState.setNickname(nickname);
        openOrStart();
    }

    function _listenToCards(container) {
        container.addEventListener('click', function (event) {
            const card = event.target.closest('[data-standalone-action="select-game"]');
            if (card) _selectCard(card);
        });
        // Tarjetas de juego: Enter o espacio las eligen como un clic
        container.addEventListener('keydown', event => StandaloneGameCard.activateWithKeyboard(event));
    }

    // Catálogo y, encima, Destacados y Más jugados
    function _setupGameActions() {
        ['games-container', 'games-ranked'].forEach(id => {
            const container = document.getElementById(id);
            if (container) _listenToCards(container);
        });
    }

    function _setupFilterButtons() {
        const filters = document.querySelectorAll('[data-standalone-filter]');
        filters.forEach(btn => {
            btn.addEventListener('click', function () {
                filters.forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                _applyFilter(this.dataset.standaloneFilter);
            });
        });
    }

    return {
        init: function () {
            _setupNicknameField();
            _loadGames();
            _setupSearchField();
            _setupFilterButtons();
            _setupGameActions();
            // El diccionario de i18n se carga de forma async y puede resolverse
            // después del primer render de las tarjetas (ver XiroI18n.init en
            // i18n-core.js), dejando claves sin traducir. Re-renderizamos cuando
            // el idioma queda listo para refrescar los textos.
            window.addEventListener('xiro:language-changed', _renderGames);
        },
        // Expuesto para tests unitarios (ver __tests__/standalone-lobby.test.js).
        normalizeType: _normalizeType
    };
})();
