/**
 * @fileoverview Escena three.js de la mascota: descarga el modelo, lo dibuja de frente sobre
 * fondo transparente y reproduce su animación en bucle.
 */

import * as THREE from '/vendor/three/three-0.170.0.module.min.js';
import { readGlb } from './glb-reader.js';
import { buildMascot } from './glb-scene.js';

const MODEL_URL = '/models/xiro.glb';
const FETCH_TIMEOUT_MS = 10000;
const HALF = 4.3;
const CENTRE_Y = 3.35;

async function loadMascot() {
    const response = await fetch(MODEL_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`No se pudo descargar el modelo: HTTP ${response.status}`);
    return buildMascot(readGlb(await response.arrayBuffer()));
}

function createRenderer(host, onLost) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const canvas = renderer.domElement;
    canvas.className = 'mascot3d-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const lost = event => {
        event.preventDefault();
        onLost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    host.append(canvas);
    const release = () => {
        canvas.removeEventListener('webglcontextlost', lost);
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
    };
    return { renderer, release };
}

function createCamera() {
    const camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.1, 100);
    camera.position.set(0, CENTRE_Y, 20);
    camera.lookAt(0, CENTRE_Y, 0);
    return camera;
}

function animate(renderer, { root, clips }) {
    const scene = new THREE.Scene();
    scene.add(root);
    const camera = createCamera();
    const mixer = new THREE.AnimationMixer(root);
    clips.forEach(clip => mixer.clipAction(clip).play());
    const clock = new THREE.Clock();
    const frame = () => {
        mixer.update(clock.getDelta());
        renderer.render(scene, camera);
    };
    return frame;
}

/** Ajusta el lienzo (cuadrado) al hueco y redibuja cuando cambia de tamaño. */
function followSize(host, renderer, frame) {
    const resize = () => {
        const size = Math.max(host.clientWidth, 1);
        renderer.setSize(size, size, false);
        frame();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    return () => observer.disconnect();
}

/**
 * Arranca la mascota dentro de `host`; resuelve cuando ya hay un fotograma pintado.
 * @param {{host: Element, onLost: function}} options
 * @returns {Promise<{destroy: function}>}
 * @throws {Error} si falla la descarga, el modelo o WebGL
 */
export async function startMascot({ host, onLost }) {
    const mascot = await loadMascot();
    const cleanups = [mascot.dispose];
    const destroy = () => cleanups.splice(0).reverse().forEach(cleanup => cleanup());
    try {
        const { renderer, release } = createRenderer(host, onLost);
        cleanups.push(release);
        const frame = animate(renderer, mascot);
        cleanups.push(followSize(host, renderer, frame));
        renderer.setAnimationLoop(frame);
        cleanups.push(() => renderer.setAnimationLoop(null));
    } catch (error) {
        destroy();
        throw error;
    }
    return { destroy };
}
