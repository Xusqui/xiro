/**
 * @fileoverview Villancicos de la música navideña (ajuste `christmas` de la pestaña
 * «Música»): cada aparición del tema A toca 8 compases literales de uno, con su
 * armonía, en la tonalidad de la partida. Todos son de dominio público (tradicionales
 * o con autor fallecido hace más de 70 años); nunca añadir uno con derechos vigentes.
 *
 * Datos por villancico:
 * - chords: un acorde por compás, [semitonos desde la tónica mayor, calidad].
 * - notes: [paso (semicorchea 0-127), duración en pasos, grado de la escala mayor
 *   (0 = tónica), alteración opcional en semitonos (+1 = sostenido)]. Los menores van
 *   en su relativo mayor (Los peces en el río, mi menor, se escribe en sol mayor).
 * Transcritos de los MIDI de flutetunes.com; ver CREDITS.txt de public/audio/music.
 *
 * Export dual (Jest con require; navegador en self.XiroMusic.carols, tras theory y prng).
 */
(function (root, factory) {
    if (typeof module !== 'undefined' && module.exports) {
        const req = module.require.bind(module);
        module.exports = factory(req('./music-prng.js'), req('./music-theory.js'));
    } else {
        root.XiroMusic.carols = factory(root.XiroMusic.prng, root.XiroMusic.theory);
    }
})(typeof self !== 'undefined' ? self : this, function (prng, theory) {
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
            notes: [[0, 2, 9], [2, 2, 9], [4, 4, 9], [8, 2, 9], [10, 2, 9], [12, 4, 9], [16, 2, 9], [18, 2, 11],
                [20, 3, 7], [23, 1, 8], [24, 8, 9], [32, 2, 10], [34, 2, 10], [36, 3, 10], [39, 1, 10], [40, 2, 10],
                [42, 2, 9], [44, 2, 9], [46, 1, 9], [47, 1, 9], [48, 2, 9], [50, 2, 8], [52, 2, 8], [54, 2, 9],
                [56, 4, 8], [60, 4, 11], [64, 2, 9], [66, 2, 9], [68, 4, 9], [72, 2, 9], [74, 2, 9], [76, 4, 9],
                [80, 2, 9], [82, 2, 11], [84, 3, 7], [87, 1, 8], [88, 8, 9], [96, 2, 10], [98, 2, 10], [100, 3, 10],
                [103, 1, 10], [104, 2, 10], [106, 2, 9], [108, 2, 9], [110, 1, 9], [111, 1, 9], [112, 2, 11],
                [114, 2, 11], [116, 2, 10], [118, 2, 8], [120, 8, 7]]
        },
        {
            // Campana sobre campana (Campanas de Belén), tradicional andaluz
            id: 'campanaSobreCampana',
            chords: [I, V7, V7, I, I, V7, V7, I],
            notes: [[0, 4, 0], [4, 2, 0], [6, 2, 0], [8, 4, 0], [12, 2, -1], [14, 2, 0], [16, 6, 1], [22, 2, -1],
                [24, 8, -3], [32, 4, 1], [36, 2, 1], [38, 2, 2], [40, 4, 3], [44, 2, 2], [46, 2, 1], [48, 6, 2],
                [54, 2, 1], [56, 8, 0], [64, 4, 0], [68, 2, 0], [70, 2, 0], [72, 4, 0], [76, 2, -1], [78, 2, 0],
                [80, 6, 1], [86, 2, -1], [88, 8, -3], [96, 4, 1], [100, 2, 1], [102, 2, 2], [104, 4, 3],
                [108, 2, 2], [110, 2, 1], [112, 6, 2], [118, 2, 1], [120, 8, 0]]
        },
        {
            // Los peces en el río, tradicional (mi menor: vi y su dominante III7 en sol mayor)
            id: 'pecesEnElRio',
            chords: [vi, III7, III7, vi, vi, III7, III7, vi],
            notes: [[0, 4, 7], [4, 2, 7], [6, 2, 7], [8, 4, 7], [12, 2, 6], [14, 2, 5], [16, 2, 6], [18, 2, 5],
                [20, 2, 6], [22, 2, 4, 1], [24, 4, 2], [32, 4, 8], [36, 2, 8], [38, 2, 8], [40, 4, 8], [44, 2, 7],
                [46, 2, 6], [48, 2, 7], [50, 2, 6], [52, 2, 7], [54, 2, 6], [56, 4, 5], [64, 4, 7], [68, 2, 7],
                [70, 2, 7], [72, 4, 7], [76, 2, 6], [78, 2, 5], [80, 2, 6], [82, 2, 5], [84, 2, 6], [86, 2, 4, 1],
                [88, 4, 2], [96, 4, 8], [100, 2, 8], [102, 2, 8], [104, 4, 8], [108, 2, 7], [110, 2, 6],
                [112, 2, 7], [114, 2, 6], [116, 2, 7], [118, 2, 6], [120, 8, 5]]
        },
        {
            // Arre borriquito (estribillo), tradicional
            id: 'arreBorriquito',
            chords: [I, I, V7, I, I, I, V7, I],
            notes: [[0, 2, 7], [2, 2, 7], [4, 2, 7], [6, 2, 9], [8, 4, 7], [12, 4, 7], [16, 2, 7], [18, 2, 8],
                [20, 2, 9], [22, 2, 10], [24, 4, 11], [28, 4, 11], [32, 2, 12], [34, 2, 11], [36, 2, 10],
                [38, 2, 9], [40, 2, 8], [42, 2, 7], [44, 2, 6], [46, 2, 5], [48, 4, 4], [52, 4, 11], [56, 4, 9],
                [60, 4, 9], [64, 2, 7], [66, 2, 7], [68, 2, 7], [70, 2, 9], [72, 4, 7], [76, 4, 7], [80, 2, 7],
                [82, 2, 8], [84, 2, 9], [86, 2, 10], [88, 6, 11], [96, 2, 12], [98, 2, 11], [100, 2, 10],
                [102, 2, 9], [104, 2, 8], [106, 2, 7], [108, 2, 6], [110, 2, 5], [112, 2, 4], [116, 2, 11],
                [120, 8, 7]]
        }
    ];

    /**
     * Villancico de la aparición `appearance` (0, 1, …) del tema A: la semilla elige por
     * cuál empieza y luego rotan, así dos temas A seguidos nunca repiten villancico.
     * @param {string} seed - Semilla de la partida.
     * @param {number} appearance - Cuántos temas A han sonado antes en la escena.
     * @returns {object} Villancico del catálogo.
     */
    function carolFor(seed, appearance) {
        const start = prng.createRng(seed, 'carol').int(0, CAROLS.length - 1);
        return CAROLS[(start + appearance) % CAROLS.length];
    }

    /**
     * Acordes del villancico en la tonalidad de la partida (acordes absolutos, como los
     * de la canción del admin: el bajo y los voicings ya los entienden).
     * @param {{root: number, mode: string}} key - Tonalidad mayor de la partida.
     * @param {object} carol - Villancico del catálogo.
     * @returns {object[]} Ocho acordes, uno por compás.
     */
    function carolChords(key, carol) {
        return carol.chords.map(([offset, quality]) => theory.absoluteChord(key, (key.root + offset) % 12, quality));
    }

    /**
     * Melodía literal del villancico desplazada por octavas para caber en el registro
     * `range` (grados). Deja un grado libre arriba si hay alteraciones: un sostenido en
     * el borde saldría del registro y la pista lo plegaría una octava, rompiendo la línea.
     * @param {object} carol - Villancico del catálogo.
     * @param {number[]} range - [grado más grave, grado más agudo] de la pista.
     * @returns {{step: number, len: number, degree: number, alt: number}[]}
     */
    function carolPhrase(carol, range) {
        const degrees = carol.notes.map(note => note[2]);
        const high = carol.notes.some(note => note[3]) ? range[1] - 1 : range[1];
        const lowest = Math.min.apply(null, degrees);
        const highest = Math.max.apply(null, degrees);
        const center = (range[0] + high) / 2 - (lowest + highest) / 2;
        let shift = Math.round(center / 7) * 7;
        if (lowest + shift < range[0]) shift += 7;
        if (highest + shift > high) shift -= 7;
        return carol.notes.map(note => ({ step: note[0], len: note[1], degree: note[2] + shift, alt: note[3] || 0 }));
    }

    return { CAROLS, carolFor, carolChords, carolPhrase };
});
