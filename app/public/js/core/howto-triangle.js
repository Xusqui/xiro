/**
 * @fileoverview Guion de la instrucción «triangle» (El Triángulo): línea de tiempo (ms) de gestos y efectos sobre el
 * escenario de howto-triangle-ui.js. Cada gesto arranca a una fracción de la duración de su clip (T.dur), para que
 * encaje con la voz en cualquier idioma. Orden: repartir 100, la pregunta, colocar y mover el punto, enviar, clavada,
 * cerca o lejos, la racha y el truco. La locución nunca dice cantidades. ES5: lo carga también tv.html.
 */
(function (root) {
    'use strict';

    var Kit = root.XiroHowToKit;
    var PAD_MS = Kit.PAD_MS;
    var INTRO_MS = Kit.INTRO_MS;
    // Recorrido del dedo: primer toque y arrastre hasta el reparto que se envía
    var PATH = [[34, 33, 33], [42, 38, 20], [50, 36, 14], [55, 33, 12]];

    // 2 · tocar dentro y arrastrar: las áreas y los porcentajes cambian con el dedo
    function placeScene(h, ui, start, frac) {
        h.scene(start, ui, 1, 2);
        var touch = start + Math.min(frac(2, 0.12), 700);
        h.at(touch, function () {
            ui.fingerSlow(false);
            ui.fingerToMix(PATH[0]);
            ui.fingerOn(true);
        });
        h.at(touch + 500, function () {
            ui.fingerDown(true);
            ui.setMix(PATH[0]);
        });
        h.sfx(touch + 500, 'tap');
        PATH.slice(1).forEach(function (mix, k) {
            h.at(touch + 1200 + k * 800, function () {
                ui.fingerSlow(true);
                ui.fingerToMix(mix);
                ui.setMix(mix);
            });
            h.sfx(touch + 1200 + k * 800, 'pop');
        });
        var release = touch + 1200 + (PATH.length - 1) * 800;
        h.at(release, function () {
            ui.fingerDown(false);
            ui.fingerOn(false);
        });
        return Math.max(start + h.dur(2), release + 300) + PAD_MS;
    }

    function sendScene(h, ui, start, frac) {
        h.scene(start, ui, 2, 3);
        var send = start + Math.min(frac(3, 0.3), 700);
        h.at(send, function () {
            ui.fingerToSend();
            ui.fingerOn(true);
            ui.sendGlow(true);
        });
        h.at(send + 700, function () {
            ui.fingerDown(true);
            ui.sendTap(true);
        });
        h.sfx(send + 700, 'tap');
        h.at(send + 900, function () {
            ui.fingerDown(false);
            ui.sendTap(false);
            ui.sendGlow(false);
            ui.fingerOn(false);
            ui.sent(true);
        });
        h.sfx(send + 900, 'send');
        return Math.max(start + h.dur(3), send + 1300) + PAD_MS;
    }

    // 4 y 5 · clavarla, quedarse cerca o lejos
    function scoreScenes(h, ui, T, start, frac) {
        h.scene(start, ui, 3, 4);
        h.at(start, function () {
            ui.sent(false);
            ui.scoreClear();
            ui.totalOn(false);
            ui.scoreOn(true);
        });
        h.at(start + frac(4, 0.35), function () {
            ui.scoreRow('perfect', T.sExact, T.vExact);
        });
        h.sfx(start + frac(4, 0.35), 'ding');
        var next = start + h.dur(4) + PAD_MS;
        h.scene(next, ui, 3, 5);
        h.at(next + frac(5, 0.2), function () {
            ui.scoreRow('info', T.sNear, T.vNear);
        });
        h.sfx(next + frac(5, 0.2), 'pop');
        h.at(next + frac(5, 0.65), function () {
            ui.scoreRow('bad', T.sFar, T.vFar);
        });
        h.sfx(next + frac(5, 0.65), 'fall');
        return next + h.dur(5) + PAD_MS;
    }

    // 6 · la racha: sube al clavarla, se mantiene si suma y se rompe a cero
    function streakScene(h, ui, T, start, frac) {
        h.scene(start, ui, 4, 6);
        h.at(start, function () {
            ui.scoreClear();
        });
        [
            ['perfect', 'sExact', 'rUp', 0.1, 'ding'],
            ['info', 'sNear', 'rKeep', 0.4, 'pop'],
            ['bad', 'sFar', 'rLost', 0.68, 'fall']
        ].forEach(function (row) {
            h.at(start + frac(6, row[3]), function () {
                ui.scoreRow(row[0], T[row[1]], T[row[2]]);
            });
            h.sfx(start + frac(6, row[3]), row[4]);
        });
    }

    function timeline(ui, T, base) {
        var script = Kit.script(base, ui);
        var h = script.h;
        var frac = script.frac;

        // 0 · hay que repartir 100 · 1 · la pregunta
        h.scene(0, ui, 0, 0);
        h.sfx(200, 'pop');
        var s = h.dur(0) + PAD_MS;
        h.scene(s, ui, 0, 1);
        s += h.dur(1) + PAD_MS;

        s = placeScene(h, ui, s, frac);
        s = sendScene(h, ui, s, frac);
        s = scoreScenes(h, ui, T, s, frac);

        // 6 · la racha · 7 · el truco
        streakScene(h, ui, T, s, frac);
        s += h.dur(6) + PAD_MS;
        h.scene(s, ui, null, 7);
        h.at(s, function () {
            ui.scoreOn(false);
        });
        return s + h.dur(7) + PAD_MS + INTRO_MS;
    }

    root.XiroHowTo.register('triangle', {
        createStage: root.XiroHowToUi.triangle.createStage,
        timeline: timeline
    });
})(typeof window !== 'undefined' ? window : this);
