/**
 * @fileoverview Controlador de los fuegos artificiales: lienzos, bucle de animación y lanzamientos.
 * La simulación está en simulation.js, el dibujo en render.js y el sonido en sound.js. El ritmo se
 * limita con XiroFramePacer (core/frame-pacer.js) y la resolución interna se adapta con
 * FireworksQuality (quality.js) solo si se pierden frames; sin ellos funciona como siempre.
 */

'use strict';

const FIREWORKS_TARGET_FPS = 60;
const FIREWORKS_RESIZE_DEBOUNCE_MS = 150;

class FireworksController {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            throw new Error(`Container with id "${containerId}" not found`);
        }

        this.isRunning = false;
        this.currentFrame = 0;
        this.simSpeed = 1;
        this.autoLaunchTime = 0;
        this.autoLaunchEnabled = true;
        this.finaleMode = false;
        this.finaleCount = 0;
        this.maxFinaleCount = 32;
        this.shellSize = 2;

        // Intervalos configurables de lanzamiento
        this.launchIntervalMin = 900;
        this.launchIntervalMax = 1500;

        // Parámetros visuales configurables
        this.trailIntensity = 0.175;
        this.starWidth = 3;
        this.sparkWidth = 1;
        // Estelas sobre fondo transparente en vez de negro opaco: para lienzos que no
        // se mezclan con screen (detrás del podio 3D, donde el negro tapa el fondo)
        this.transparentTrails = false;

        // Sonido
        this.soundEnabled = false;

        this.stageW = 0;
        this.stageH = 0;
        this.resizeTimer = null;
        this.mainBounds = new DirtyBounds();
        this.mainClearAll = true;
        this.pacer = window.XiroFramePacer ? window.XiroFramePacer.createFramePacer() : null;
        this.governor = null;

        Star.active = createParticleCollection();
        Spark.active = createParticleCollection();

        // Enlazados antes de registrarlos como listeners: removeEventListener necesita la misma función
        this.update = this.update.bind(this);
        this.measure = this.measure.bind(this);
        this.onWindowResize = this.onWindowResize.bind(this);

        this.setupCanvas();
    }

    setupCanvas() {
        const canvasContainer = document.createElement('div');
        canvasContainer.className = 'fireworks-canvas-container';
        canvasContainer.innerHTML = `
      <canvas id="fireworks-trails-canvas"></canvas>
      <canvas id="fireworks-main-canvas"></canvas>
    `;
        this.container.appendChild(canvasContainer);

        this.trailsStage = new Stage('fireworks-trails-canvas');
        this.mainStage = new Stage('fireworks-main-canvas');
        this.stages = [this.trailsStage, this.mainStage];

        this.measure();

        window.addEventListener('resize', this.onWindowResize);
    }

    /** La ventana manda ráfagas de resize: se mide una vez cuando paran. */
    onWindowResize() {
        clearTimeout(this.resizeTimer);
        this.resizeTimer = setTimeout(this.measure, FIREWORKS_RESIZE_DEBOUNCE_MS);
    }

    /** Mide el contenedor, reinicia el regulador de calidad para ese tamaño y ajusta los lienzos. */
    measure() {
        this.resizeTimer = null;
        const rect = this.container.getBoundingClientRect();
        this.stageW = rect.width;
        this.stageH = rect.height;
        const nativePixels = rect.width * rect.height * this.mainStage.dpr * this.mainStage.dpr;
        this.governor = window.FireworksQuality ? window.FireworksQuality.createQualityGovernor({ nativePixels }) : null;
        this.applySize(false);
    }

    applySize(keepContent) {
        const scale = this.governor ? this.governor.getScale() : 1;
        this.stages.forEach(stage => stage.resize(this.stageW, this.stageH, scale, keepContent));
        this.mainClearAll = true;
        // Cambiar el tamaño deja el lienzo de estelas transparente: render.js lo vuelve a poner en negro
        this.trailsNeedBlack = true;
    }

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.autoLaunchTime = 1000;
        this.lastFrameTime = performance.now();
        soundManager.resetFade();
        requestAnimationFrame(this.update);
    }

    stop() {
        this.isRunning = false;
    }

    update(currentTime) {
        if (!this.isRunning) return;
        requestAnimationFrame(this.update);
        if (this.pacer && !this.pacer.shouldRender(currentTime, FIREWORKS_TARGET_FPS)) return;

        const frameTime = currentTime - this.lastFrameTime;
        this.lastFrameTime = currentTime;
        this.adaptQuality(frameTime);

        const timeStep = Math.min(frameTime, 100) * this.simSpeed;
        const lag = timeStep / 16.667;

        stepParticles({ timeStep, lag, simSpeed: this.simSpeed, frame: this.currentFrame });
        this.updateAutoLaunch(timeStep);
        renderFrame(this, lag);

        this.currentFrame++;
    }

    /** Si el regulador cambia la escala, se reajustan los lienzos conservando las estelas. */
    adaptQuality(frameTime) {
        if (!this.governor || !this.pacer) return;
        if (this.governor.onFrame(frameTime, this.pacer.expectedInterval(FIREWORKS_TARGET_FPS))) {
            this.applySize(true);
        }
    }

    updateAutoLaunch(timeStep) {
        if (!this.autoLaunchEnabled) return;

        this.autoLaunchTime -= timeStep;
        if (this.autoLaunchTime <= 0) {
            if (this.finaleMode && this.finaleCount < this.maxFinaleCount) {
                this.launchRandomShell();
                this.finaleCount++;
                this.autoLaunchTime = 170;
            } else {
                this.launchRandomShell();
                this.finaleCount = 0;
                const range = this.launchIntervalMax - this.launchIntervalMin;
                this.autoLaunchTime = this.launchIntervalMin + Math.random() * range;
            }
        }
    }

    launchRandomShell() {
        const size = this.shellSize;
        const baseSize = size;
        const maxVariance = Math.min(2.5, baseSize);
        const variance = Math.random() * maxVariance;
        const shellSize = baseSize - variance;
        const height = maxVariance === 0 ? Math.random() : 1 - variance / maxVariance;
        const centerOffset = Math.random() * (1 - height * 0.65) * 0.5;
        const x = Math.random() < 0.5 ? 0.5 - centerOffset : 0.5 + centerOffset;

        const shell = new Shell(randomShell(shellSize));
        shell.launch(x, height * 0.75, this.stageW, this.stageH);
    }

    setShellSize(size) {
        this.shellSize = MyMath.clamp(size, 0, 4);
    }

    setAutoLaunch(enabled) {
        this.autoLaunchEnabled = enabled;
    }

    setFinaleMode(enabled) {
        this.finaleMode = enabled;
    }

    setSoundEnabled(enabled) {
        this.soundEnabled = enabled;
        soundManager.setEnabled(enabled);
    }

    destroy() {
        this.stop();
        clearTimeout(this.resizeTimer);
        window.removeEventListener('resize', this.onWindowResize);
        if (this.container && this.container.firstChild) {
            this.container.removeChild(this.container.firstChild);
        }
    }
}
