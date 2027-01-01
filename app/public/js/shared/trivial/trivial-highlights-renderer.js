/**
 * trivial-highlights-renderer.js
 * Oscurece el tablero salvo las casillas disponibles y renderiza el overlay de orden de turno.
 * Requiere: trivial-board-geometry.js cargado antes.
 * Sin sintaxis de módulos. Compatible Chrome 40+.
 * Namespace: window.TrivialShared
 */
window.TrivialShared = window.TrivialShared || {};

(function (ns) {
    'use strict';

    // Cubre el tablero entero, incluido el latido de las casillas de insignia del borde
    var SHADE_R = 200;
    // Con 42 casillas las vecinas están a 27,4: un margen mayor solaparía los agujeros
    var HOLE_MARGIN = 0.5;

    function holeRadius(pos) {
        return (pos === 'center' ? ns.INNER_R : ns.CASILLA_R) + HOLE_MARGIN;
    }

    /** Subtrazado de un círculo completo (dos semicírculos). */
    function circlePath(center, radius) {
        var arc = 'a' + radius + ' ' + radius + ' 0 1 0 ';
        return (
            'M' + (center.x - radius).toFixed(1) + ' ' + center.y.toFixed(1) +
            arc + radius * 2 + ' 0' +
            arc + -radius * 2 + ' 0z'
        );
    }

    /**
     * Sombra sobre todo el tablero con un agujero en cada casilla disponible. Un trazado
     * evenodd y no un <mask>: la TV antigua lo repinta con cada latido de las insignias.
     * Etiquetas con cierre explícito: i18n-core reinterpreta el HTML y una autocerrada anidaría el resto.
     */
    function shadeSvg(positions, N, M) {
        var path = circlePath({ x: ns.CX, y: ns.CY }, SHADE_R);
        for (var i = 0; i < positions.length; i++) {
            path += circlePath(ns.posToXY(positions[i], N, M), holeRadius(positions[i]));
        }
        return (
            '<path id="board-shade" d="' + path + '" fill="#020617" fill-opacity="0.8"' +
            ' fill-rule="evenodd" pointer-events="none"></path>'
        );
    }

    /** Borde blanco fijo de la casilla destapada; recibe el toque en toda su superficie. */
    function openCellSvg(pos, N, M) {
        var center = ns.posToXY(pos, N, M);
        return (
            '<circle cx="' + center.x.toFixed(1) + '" cy="' + center.y.toFixed(1) + '" r="' + holeRadius(pos) + '"' +
            ' fill="none" stroke="#fff" stroke-width="2.5" pointer-events="all"' +
            ' cursor="pointer" data-avail-pos="' + pos + '"></circle>'
        );
    }

    /** Letra con contorno negro bajo el relleno: legible también fuera del tablero. */
    function cellLabelSvg(pos, label, N, M) {
        if (!label) return '';
        var point = ns.labelXY(pos, N, M);
        return (
            '<text x="' + point.x.toFixed(1) + '" y="' + (point.y + 4).toFixed(1) + '"' +
            ' text-anchor="middle" font-size="11" font-weight="bold" fill="#fbbf24"' +
            ' stroke="#000" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' +
            ' pointer-events="none">' + label + '</text>'
        );
    }

    /** Número de categorías y de casillas exteriores del tablero pintado, o null. */
    function boardSize() {
        var container = document.getElementById('trivial-board-svg');
        if (!container || !container._boardN || !container._boardM) return null;
        return { N: container._boardN, M: container._boardM };
    }

    /**
     * Oscurece el tablero y deja destapadas solo las casillas disponibles.
     * Firma unificada:
     *   - Presenter: updateBoardHighlights(positions, onSelectFn, labelsArray)
     *   - TV:        updateBoardHighlights(positions, labelsArray)
     *   - Limpiar:   updateBoardHighlights([], null)
     */
    ns.updateBoardHighlights = function (positions, onSelectOrLabels, labelsArr) {
        var hasCallback = typeof onSelectOrLabels === 'function';
        var labels = (hasCallback ? labelsArr : onSelectOrLabels) || [];
        var board = boardSize();
        var layer = document.getElementById('board-hilight');
        if (!board || !layer) return;

        layer.innerHTML = '';
        window._trivialOnSelectPos = hasCallback ? onSelectOrLabels : null;
        if (!positions || positions.length === 0) return;

        var cells = '';
        for (var i = 0; i < positions.length; i++) {
            cells += openCellSvg(positions[i], board.N, board.M);
            cells += cellLabelSvg(positions[i], labels[i], board.N, board.M);
        }
        layer.innerHTML = shadeSvg(positions, board.N, board.M) + cells;
    };

    ns.showTurnOrderOverlay = function (boardContainer, turnOrder) {
        if (!boardContainer || !turnOrder || turnOrder.length === 0) return;
        var existing = document.getElementById('trv-turn-order-overlay');
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

        var el = document.createElement('div');
        el.id = 'trv-turn-order-overlay';
        el.style.cssText =
            'position:absolute;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;z-index:20;cursor:pointer;';

        var rows = '';
        for (var i = 0; i < turnOrder.length; i++) {
            rows +=
                '<div style="display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,0.07)">' +
                '<span style="width:26px;height:26px;border-radius:50%;background:#fbbf24;color:#1e293b;font-size:13px;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0">' +
                (i + 1) +
                '</span>' +
                '<span style="color:#fff;font-size:14px;font-weight:700;text-transform:uppercase;letter-spacing:.5px">' +
                turnOrder[i] +
                '</span></div>';
        }

        el.innerHTML =
            '<div style="background:rgba(15,23,42,0.94);border:2px solid rgba(251,191,36,0.4);border-radius:16px;padding:22px 28px;min-width:180px;max-width:260px;text-align:center;box-shadow:0 8px 32px rgba(0,0,0,0.7);">' +
            '<div style="color:#fbbf24;font-size:1.1rem;font-weight:900;letter-spacing:.8px;margin-bottom:14px">🎲 Orden de tiradas</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px">' +
            rows +
            '</div>' +
            '<div style="color:#64748b;font-size:11px;margin-top:14px">Toca para continuar</div>' +
            '</div>';

        var dismissed = false;
        var dismiss = function () {
            if (dismissed) return;
            dismissed = true;
            el.style.transition = 'opacity 0.4s';
            el.style.opacity = '0';
            setTimeout(function () {
                if (el.parentNode) el.parentNode.removeChild(el);
            }, 400);
        };
        el.addEventListener('click', dismiss);
        setTimeout(dismiss, 5500);
        boardContainer.appendChild(el);
    };
})(window.TrivialShared);
