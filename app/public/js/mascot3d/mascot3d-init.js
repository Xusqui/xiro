/** @fileoverview Arranque en el navegador de la mascota 3D (contacto, créditos y about). */

import { initMascots } from './mascot3d.js';

let webgl2 = null;

function supportsWebGL2() {
    if (webgl2 !== null) return webgl2;
    try {
        const gl = document.createElement('canvas').getContext('webgl2');
        webgl2 = Boolean(gl);
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
        webgl2 = false;
    }
    return webgl2;
}

initMascots(document, {
    supportsWebGL2,
    reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    loadRuntime: () => import('./mascot3d-runtime.js'),
    warn: (...args) => console.warn(...args)
});
