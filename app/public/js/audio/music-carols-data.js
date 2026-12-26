/**
 * @fileoverview Catálogo de villancicos de la música navideña (ajuste `christmas` de la
 * pestaña «Música»). Las reglas que los tocan están en music-carols.js; aquí solo van
 * los datos, para que esa función no crezca con cada villancico. Todos son de dominio
 * público (tradicionales o con autor fallecido hace más de 70 años); nunca añadir uno
 * con derechos vigentes.
 *
 * Datos por villancico:
 * - chords: un acorde por compás, [semitonos desde la tónica mayor, calidad].
 * - notes: [paso (semicorchea 0-127), duración en pasos, grado de la escala mayor
 *   (0 = tónica), alteración opcional en semitonos (+1 = sostenido)]. Los menores van
 *   en su relativo mayor (Los peces en el río, mi menor, se escribe en sol mayor).
 * Transcritos de los MIDI de flutetunes.com; ver CREDITS.txt de public/audio/music.
 *
 * Export dual (Jest con require; navegador en self.XiroMusic.carolsData, antes de music-carols.js).
 */
/* eslint-disable max-lines-per-function -- solo una tabla de datos (las notas de cada villancico), sin lógica */
(function (root, factory) {
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = factory();
    } else {
        root.XiroMusic.carolsData = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const I = [0, 'maj'];
    const IV = [5, 'maj'];
    const V7 = [7, 'dom7'];
    const vi = [9, 'min'];
    const III7 = [4, 'dom7'];

    const CAROLS = [
        {
            // Estribillo (James Lord Pierpont, 1857)
            id: 'jingleBells',
            chords: [I, I, IV, V7, I, I, IV, I],
            notes: [
                [0, 2, 9],
                [2, 2, 9],
                [4, 4, 9],
                [8, 2, 9],
                [10, 2, 9],
                [12, 4, 9],
                [16, 2, 9],
                [18, 2, 11],
                [20, 3, 7],
                [23, 1, 8],
                [24, 8, 9],
                [32, 2, 10],
                [34, 2, 10],
                [36, 3, 10],
                [39, 1, 10],
                [40, 2, 10],
                [42, 2, 9],
                [44, 2, 9],
                [46, 1, 9],
                [47, 1, 9],
                [48, 2, 9],
                [50, 2, 8],
                [52, 2, 8],
                [54, 2, 9],
                [56, 4, 8],
                [60, 4, 11],
                [64, 2, 9],
                [66, 2, 9],
                [68, 4, 9],
                [72, 2, 9],
                [74, 2, 9],
                [76, 4, 9],
                [80, 2, 9],
                [82, 2, 11],
                [84, 3, 7],
                [87, 1, 8],
                [88, 8, 9],
                [96, 2, 10],
                [98, 2, 10],
                [100, 3, 10],
                [103, 1, 10],
                [104, 2, 10],
                [106, 2, 9],
                [108, 2, 9],
                [110, 1, 9],
                [111, 1, 9],
                [112, 2, 11],
                [114, 2, 11],
                [116, 2, 10],
                [118, 2, 8],
                [120, 8, 7]
            ]
        },
        {
            // Campana sobre campana (Campanas de Belén), tradicional andaluz
            id: 'campanaSobreCampana',
            chords: [I, V7, V7, I, I, V7, V7, I],
            notes: [
                [0, 4, 0],
                [4, 2, 0],
                [6, 2, 0],
                [8, 4, 0],
                [12, 2, -1],
                [14, 2, 0],
                [16, 6, 1],
                [22, 2, -1],
                [24, 8, -3],
                [32, 4, 1],
                [36, 2, 1],
                [38, 2, 2],
                [40, 4, 3],
                [44, 2, 2],
                [46, 2, 1],
                [48, 6, 2],
                [54, 2, 1],
                [56, 8, 0],
                [64, 4, 0],
                [68, 2, 0],
                [70, 2, 0],
                [72, 4, 0],
                [76, 2, -1],
                [78, 2, 0],
                [80, 6, 1],
                [86, 2, -1],
                [88, 8, -3],
                [96, 4, 1],
                [100, 2, 1],
                [102, 2, 2],
                [104, 4, 3],
                [108, 2, 2],
                [110, 2, 1],
                [112, 6, 2],
                [118, 2, 1],
                [120, 8, 0]
            ]
        },
        {
            // Los peces en el río, tradicional (mi menor: vi y su dominante III7 en sol mayor)
            id: 'pecesEnElRio',
            chords: [vi, III7, III7, vi, vi, III7, III7, vi],
            notes: [
                [0, 4, 7],
                [4, 2, 7],
                [6, 2, 7],
                [8, 4, 7],
                [12, 2, 6],
                [14, 2, 5],
                [16, 2, 6],
                [18, 2, 5],
                [20, 2, 6],
                [22, 2, 4, 1],
                [24, 4, 2],
                [32, 4, 8],
                [36, 2, 8],
                [38, 2, 8],
                [40, 4, 8],
                [44, 2, 7],
                [46, 2, 6],
                [48, 2, 7],
                [50, 2, 6],
                [52, 2, 7],
                [54, 2, 6],
                [56, 4, 5],
                [64, 4, 7],
                [68, 2, 7],
                [70, 2, 7],
                [72, 4, 7],
                [76, 2, 6],
                [78, 2, 5],
                [80, 2, 6],
                [82, 2, 5],
                [84, 2, 6],
                [86, 2, 4, 1],
                [88, 4, 2],
                [96, 4, 8],
                [100, 2, 8],
                [102, 2, 8],
                [104, 4, 8],
                [108, 2, 7],
                [110, 2, 6],
                [112, 2, 7],
                [114, 2, 6],
                [116, 2, 7],
                [118, 2, 6],
                [120, 8, 5]
            ]
        },
        {
            // Arre borriquito (estribillo), tradicional
            id: 'arreBorriquito',
            chords: [I, I, V7, I, I, I, V7, I],
            notes: [
                [0, 2, 7],
                [2, 2, 7],
                [4, 2, 7],
                [6, 2, 9],
                [8, 4, 7],
                [12, 4, 7],
                [16, 2, 7],
                [18, 2, 8],
                [20, 2, 9],
                [22, 2, 10],
                [24, 4, 11],
                [28, 4, 11],
                [32, 2, 12],
                [34, 2, 11],
                [36, 2, 10],
                [38, 2, 9],
                [40, 2, 8],
                [42, 2, 7],
                [44, 2, 6],
                [46, 2, 5],
                [48, 4, 4],
                [52, 4, 11],
                [56, 4, 9],
                [60, 4, 9],
                [64, 2, 7],
                [66, 2, 7],
                [68, 2, 7],
                [70, 2, 9],
                [72, 4, 7],
                [76, 4, 7],
                [80, 2, 7],
                [82, 2, 8],
                [84, 2, 9],
                [86, 2, 10],
                [88, 6, 11],
                [96, 2, 12],
                [98, 2, 11],
                [100, 2, 10],
                [102, 2, 9],
                [104, 2, 8],
                [106, 2, 7],
                [108, 2, 6],
                [110, 2, 5],
                [112, 2, 4],
                [116, 2, 11],
                [120, 8, 7]
            ]
        }
    ];

    return CAROLS;
});
