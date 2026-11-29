/**
 * @fileoverview Entrada ligera de la mascota 3D. Solo carga three.js si el navegador puede
 * mostrarla; mientras tanto, y si algo falla, se ve el dibujo que ya está en la página.
 */

const READY_CLASS = 'mascot3d-ready';

/** Estado de un hueco: recuerda si el contexto se perdió, incluso antes de arrancar. */
function lifecycle(host) {
    let scene = null;
    let lost = false;
    const release = () => {
        scene?.destroy();
        scene = null;
    };
    return {
        onLost() {
            lost = true;
            host.classList.remove(READY_CLASS);
            release();
        },
        show(started) {
            scene = started;
            if (lost) release();
            else host.classList.add(READY_CLASS);
            return !lost;
        }
    };
}

/**
 * Monta la mascota 3D en `host`.
 * @param {Element} host hueco con el dibujo de reserva
 * @param {{supportsWebGL2: function, reducedMotion: function, loadRuntime: function, warn: function}} deps
 * @returns {Promise<boolean>} true si se ve en 3D; false si se queda el dibujo
 */
export async function mountMascot3d(host, deps) {
    if (!deps.supportsWebGL2() || deps.reducedMotion()) return false;
    const state = lifecycle(host);
    try {
        const { startMascot } = await deps.loadRuntime();
        return state.show(await startMascot({ host, onLost: state.onLost }));
    } catch (error) {
        deps.warn('Mascota 3D no disponible, se queda el dibujo:', error);
        return false;
    }
}

/**
 * Monta todos los huecos `[data-mascot3d]` de `root`.
 * @returns {Promise<boolean[]>}
 */
export function initMascots(root, deps) {
    const hosts = Array.from(root.querySelectorAll('[data-mascot3d]'));
    return Promise.all(hosts.map(host => mountMascot3d(host, deps)));
}
