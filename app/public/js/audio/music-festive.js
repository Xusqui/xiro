/**
 * @fileoverview Sonidos de la música navideña (ajuste `christmas`): glockenspiel en
 * lugar de las campanas FM (capa del arpegio y reacciones) y cascabeles de trineo con
 * el patrón del charles cerrado. Las muestras (FESTIVE en music-sample-map.js) se
 * descargan aparte y solo con la Navidad activada; si fallan, todo suena como siempre.
 *
 * El motor las cuelga del banco de muestras con festiveBank(): instrumentos, batería y
 * golpes sueltos las encuentran en `bank.festive` sin cambiar cómo reciben el banco.
 */

const LOAD_TIMEOUT_MS = 30000;
const GLOCK_DB = -8;
const SLEIGH_DB = -9;
const SLEIGH_PAN = -0.3; // al lado contrario del charles (+0.28) para no taparlo

/**
 * Descarga y decodifica las muestras navideñas.
 * @param {object} Tone
 * @returns {Promise<null | { glock: object, sleigh: object, dispose: Function }>} null si fallan o tardan
 */
export function loadFestiveSounds(Tone) {
    const map = self.XiroMusic.sampleMap;
    const urls = {};
    const keyOf = {};
    ['glock', 'sleigh'].forEach(group => {
        keyOf[group] = {};
        Object.keys(map.FESTIVE[group]).forEach(note => {
            const id = group + '_' + note.replace('#', 's');
            urls[id] = map.FESTIVE[group][note];
            keyOf[group][note] = id;
        });
    });
    return new Promise(resolve => {
        let settled = false;
        const finish = value => {
            if (settled) return;
            settled = true;
            resolve(value);
        };
        const timer = setTimeout(() => finish(null), LOAD_TIMEOUT_MS);
        const buffers = new Tone.ToneAudioBuffers({
            urls,
            baseUrl: map.BASE_URL,
            onload: () => {
                clearTimeout(timer);
                finish(festiveFrom(buffers, keyOf));
            },
            onerror: () => {
                clearTimeout(timer);
                finish(null);
            }
        });
    });
}

function festiveFrom(buffers, keyOf) {
    const byNote = group => {
        const out = {};
        Object.keys(keyOf[group]).forEach(note => {
            out[note] = buffers.get(keyOf[group][note]);
        });
        return out;
    };
    return { glock: byNote('glock'), sleigh: byNote('sleigh'), dispose: () => buffers.dispose() };
}

const wrapped = new WeakMap();

/**
 * Banco con los sonidos navideños colgados (`bank.festive`). Devuelve siempre el mismo
 * objeto para el mismo par: los golpes sueltos reutilizan sus voces mientras no cambie.
 * @param {object|null} bank  Banco de muestras (sin banco no hay Navidad: todo sintetizado)
 * @param {object|null} festive  Lo que devolvió loadFestiveSounds, o null
 */
export function festiveBank(bank, festive) {
    if (!bank || !festive) return bank;
    const cached = wrapped.get(bank);
    if (cached && cached.festive === festive) return cached;
    const withFestive = Object.assign(Object.create(bank), { festive });
    wrapped.set(bank, withFestive);
    return withFestive;
}

/**
 * Glockenspiel con la misma forma de uso que las campanas FM (triggerAttackRelease).
 * El release largo deja vibrar la lámina aunque la nota de la partitura sea corta.
 */
export function createGlock(Tone, festive, output) {
    const glock = new Tone.Sampler({ urls: festive.glock, release: 1.6 }).connect(output);
    glock.volume.value = GLOCK_DB;
    return glock;
}

/**
 * Cascabeles: un golpe por charles cerrado, alternando las dos muestras.
 * @returns {{ play: (time: number, vel: number) => void, nodes: object[] }}
 */
export function createSleigh(Tone, festive, output) {
    const pan = new Tone.Panner(SLEIGH_PAN).connect(output);
    const sampler = new Tone.Sampler({ urls: festive.sleigh, release: 0.2 }).connect(pan);
    sampler.volume.value = SLEIGH_DB;
    const notes = Object.keys(festive.sleigh);
    let rr = 0;
    return {
        play: (time, vel) => sampler.triggerAttack(notes[rr++ % notes.length], time, 0.4 + vel * 0.6),
        nodes: [sampler, pan]
    };
}
