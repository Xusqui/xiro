/**
 * @fileoverview Villancicos de la música navideña (ajuste `christmas` de la pestaña
 * «Música»): cada aparición del tema A toca 8 compases literales de uno, con su
 * armonía, en la tonalidad de la partida. Todos son de dominio público (tradicionales
 * o con autor fallecido hace más de 70 años); nunca añadir uno con derechos vigentes.
 * Los villancicos y el formato de sus datos están en music-carols-data.js.
 *
 * Export dual (Jest con require; navegador en self.XiroMusic.carols, tras theory, prng y
 * music-carols-data.js).
 */
(function (root, factory) {
    if (typeof module !== 'undefined' && module.exports) {
        const req = module.require.bind(module);
        module.exports = factory(req('./music-prng.js'), req('./music-theory.js'), req('./music-carols-data.js'));
    } else {
        root.XiroMusic.carols = factory(root.XiroMusic.prng, root.XiroMusic.theory, root.XiroMusic.carolsData);
    }
})(typeof self !== 'undefined' ? self : this, function (prng, theory, carolsData) {
    'use strict';

    const CAROLS = carolsData;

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
