/* eslint-disable no-var -- ES5 a propósito: la portada debe funcionar en webOS 3.5 */
/**
 * @fileoverview Animaciones de fondo de las ediciones del logo. Cada una dice cómo se mueven sus
 * partículas y cómo se pinta una; del resto se encarga js/core/ambient-particles.js.
 *
 * names es el texto de su casilla en el panel, en los 10 idiomas. «far» y «near» son el valor de
 * las más lejanas y el de las más cercanas:
 *   areaPerParticle  px² de pantalla por partícula      maxCount  tope en pantallas enormes
 *   radius           tamaño en px                       fallSpeed px/s; en negativo, suben
 *   sway, wind       vaivén propio y viento común (1 = como la nieve, 0 = nada)
 *   spin             giro máximo, en radianes/s         spriteScale  lado del dibujo entre el radio
 *   opacityAt(depth) de 0 (lejos) a 1 (cerca)           paint(context, size, random)  pinta una
 *
 * Ver docs/LOGO_EDITIONS.md.
 */
(function (root, factory) {
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = factory();
    } else {
        root.XiroAmbientPresets = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function paintBlob(context, size, blob) {
        var gradient = context.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.radius);
        gradient.addColorStop(0, 'rgba(' + blob.rgb + ',' + blob.alpha + ')');
        gradient.addColorStop(0.45, 'rgba(' + blob.rgb + ',' + blob.alpha * 0.85 + ')');
        gradient.addColorStop(1, 'rgba(' + blob.rgb + ',0)');
        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);
    }

    /** Un copo real es un grumo irregular de cristales, no un círculo: varias manchas juntas. */
    function paintSnowflake(context, size, random) {
        var center = size / 2;
        // Sombra fría: sin ella el blanco se pierde sobre el ámbar del fondo
        paintBlob(context, size, { x: center, y: center, radius: center, rgb: '38,50,78', alpha: 0.12 });
        paintBlob(context, size, { x: center, y: center, radius: size * 0.34, rgb: '255,255,255', alpha: 1 });
        for (var i = 0; i < 9; i++) {
            var angle = random() * Math.PI * 2;
            var distance = random() * size * 0.2;
            paintBlob(context, size, {
                x: center + Math.cos(angle) * distance,
                y: center + Math.sin(angle) * distance,
                radius: size * (0.12 + random() * 0.12),
                rgb: '255,255,255',
                alpha: 0.8
            });
        }
    }

    var PRESETS = {
        snow: {
            names: {
                ca: 'Neu', de: 'Schnee', en: 'Snow', es: 'Nieve', eu: 'Elurra',
                fr: 'Neige', gl: 'Neve', ja: '雪', pt: 'Neve', zh: '雪花'
            },
            areaPerParticle: 9000,
            maxCount: 220,
            radius: { far: 1.7, near: 8 },
            fallSpeed: { far: 24, near: 90 },
            sway: 1,
            wind: 1,
            spin: 0.4,
            spriteScale: 3.4,
            // Los muy cercanos se ven desenfocados: más transparentes
            opacityAt: function (depth) {
                return depth > 0.7 ? 0.7 : 0.75 + depth * 0.35;
            },
            paint: paintSnowflake
        }
    };

    function isKnown(id) {
        return typeof id === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, id);
    }

    function get(id) {
        return isKnown(id) ? PRESETS[id] : null;
    }

    return { IDS: Object.keys(PRESETS), isKnown: isKnown, get: get };
});
