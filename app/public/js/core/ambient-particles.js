/* eslint-disable no-var -- ES5 a propósito: la portada debe funcionar en webOS 3.5 */
/**
 * @fileoverview Motor de las animaciones de fondo: partículas en un canvas fijo detrás del
 * contenido. Cada una tiene una profundidad: las lejanas son pequeñas y lentas; las cercanas,
 * grandes y rápidas. Un viento suave común las lleva y cada una se mece a su ritmo. Qué cae (o
 * sube) y cómo se pinta lo dice js/core/ambient-presets.js. ES5: la portada la carga en webOS 3.5.
 */
(function (root, factory) {
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = factory();
    } else {
        root.XiroAmbientParticles = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var EDGE = 80; // margen a los lados: allí cambian de lado, fuera de la vista
    var MAX_STEP_S = 0.05;
    var MAX_PIXEL_RATIO = 1.5;
    var FADE_MS = 1200;
    var SPRITE_SIZE = 64;
    var SPRITE_COUNT = 6;
    var CANVAS_ID = 'xiro-ambient';

    function countFor(preset, width, height) {
        return Math.min(preset.maxCount, Math.round(width * height / preset.areaPerParticle));
    }

    function unitFor(size) {
        return Math.max(0.8, Math.min(2.2, size.height / 900));
    }

    function atDepth(range, depth) {
        return range.far + (range.near - range.far) * depth;
    }

    function createParticle(preset, random, size) {
        var unit = unitFor(size);
        var depth = Math.pow(random(), 2.2); // La mayoría están lejos
        return {
            depth: depth,
            radius: atDepth(preset.radius, depth) * unit,
            fallSpeed: atDepth(preset.fallSpeed, depth) * unit * (0.85 + random() * 0.3),
            windFactor: preset.wind * unit * (0.4 + depth),
            driftX: -EDGE + random() * (size.width + 2 * EDGE),
            x: 0, // lo calcula stepParticle()
            y: random() * size.height,
            swayAmplitude: preset.sway * (5 + random() * 16) * unit * (0.4 + depth),
            swayRate: 0.35 + random() * 0.75,
            phase: random() * Math.PI * 2,
            angle: random() * Math.PI * 2,
            spin: (random() * 2 - 1) * preset.spin,
            opacity: preset.opacityAt(depth),
            sprite: Math.floor(random() * SPRITE_COUNT)
        };
    }

    /** Viento en px/s: ondas lentas de distinto periodo, para que las rachas no se repitan a la vista. */
    function windAt(seconds) {
        var gusts = Math.sin(seconds * 0.13) + 0.6 * Math.sin(seconds * 0.31 + 1.7) + 0.3 * Math.sin(seconds * 0.73 + 4.1);
        return 4 + 9 * gusts;
    }

    /** Lo que sale por un borde entra por el contrario, siempre fuera de la vista. */
    function wrapInsideScreen(particle, size) {
        var margin = particle.radius * 2;
        if (particle.driftX > size.width + EDGE) particle.driftX = -EDGE;
        else if (particle.driftX < -EDGE) particle.driftX = size.width + EDGE;
        if (particle.y > size.height + margin) particle.y = -margin;
        else if (particle.y < -margin) particle.y = size.height + margin;
    }

    /** Avanza una partícula `elapsedSeconds`; `seconds` es el tiempo total de la animación. */
    function stepParticle(particle, elapsedSeconds, seconds, size) {
        var flutter = 1 + 0.14 * Math.sin(particle.swayRate * 1.7 * seconds + particle.phase);
        particle.driftX += windAt(seconds) * particle.windFactor * elapsedSeconds;
        particle.y += particle.fallSpeed * flutter * elapsedSeconds;
        wrapInsideScreen(particle, size);
        particle.x = particle.driftX + particle.swayAmplitude * Math.sin(particle.swayRate * seconds + particle.phase);
        particle.angle += particle.spin * elapsedSeconds;
    }

    /** Dibujos pintados una sola vez: en cada fotograma solo se copian. */
    function createSprites(preset) {
        var sprites = [];
        for (var i = 0; i < SPRITE_COUNT; i++) {
            var canvas = document.createElement('canvas');
            canvas.width = canvas.height = SPRITE_SIZE;
            preset.paint(canvas.getContext('2d'), SPRITE_SIZE, Math.random);
            sprites.push(canvas);
        }
        return sprites;
    }

    function drawParticle(context, particle) {
        var side = particle.radius * active.preset.spriteScale;
        context.save();
        context.globalAlpha = particle.opacity;
        context.translate(particle.x, particle.y);
        context.rotate(particle.angle);
        context.drawImage(active.sprites[particle.sprite], -side / 2, -side / 2, side, side);
        context.restore();
    }

    var active = null; // animación en pantalla, o null

    function createCanvas() {
        var canvas = document.createElement('canvas');
        canvas.id = CANVAS_ID;
        canvas.setAttribute('aria-hidden', 'true');
        // z-index -1, como las hojas: encima del degradado y debajo de todo el contenido
        canvas.style.cssText =
            'position:fixed;top:0;left:0;width:100%;height:100%;z-index:-1;pointer-events:none;opacity:0;' +
            'transition:opacity ' + FADE_MS + 'ms ease';
        return canvas;
    }

    function forgetSize() {
        active.size = null; // rehacer el canvas es caro: lo hace, una sola vez, el siguiente fotograma
    }

    function fitToWindow() {
        var ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
        var size = (active.size = { width: window.innerWidth, height: window.innerHeight });
        var count = countFor(active.preset, size.width, size.height);
        active.canvas.width = Math.round(size.width * ratio);
        active.canvas.height = Math.round(size.height * ratio);
        active.context.setTransform(ratio, 0, 0, ratio, 0, 0);
        active.particles.length = Math.min(active.particles.length, count);
        while (active.particles.length < count) active.particles.push(createParticle(active.preset, Math.random, size));
    }

    function drawFrame(now) {
        if (!active.size) fitToWindow();
        // Con tope: al volver de una pestaña oculta todo sigue donde estaba, sin salto
        var elapsed = active.lastTime === null ? 0 : Math.min(MAX_STEP_S, (now - active.lastTime) / 1000);
        active.lastTime = now;
        active.seconds += elapsed;
        active.context.clearRect(0, 0, active.size.width, active.size.height);
        for (var i = 0; i < active.particles.length; i++) {
            stepParticle(active.particles[i], elapsed, active.seconds, active.size);
            drawParticle(active.context, active.particles[i]);
        }
        active.frameId = requestAnimationFrame(drawFrame);
    }

    function build(preset) {
        var canvas = createCanvas();
        var context = canvas.getContext('2d');
        if (!context) return;
        active = { preset: preset, canvas: canvas, context: context, particles: [], lastTime: null, seconds: 0 };
        active.sprites = createSprites(preset);
        window.addEventListener('resize', forgetSize);
        active.frameId = requestAnimationFrame(drawFrame);
    }

    function remove() {
        cancelAnimationFrame(active.frameId);
        window.removeEventListener('resize', forgetSize);
        if (active.canvas.parentNode) active.canvas.parentNode.removeChild(active.canvas);
        active = null;
    }

    /**
     * Empieza con un fundido. Si ya está en pantalla, no hace nada.
     * @param {string} presetId - Una animación de ambient-presets.js; si no existe, se ignora
     */
    function start(presetId) {
        var preset = window.XiroAmbientPresets.get(presetId);
        if (!preset) return;
        if (!active) build(preset);
        if (!active) return; // navegador sin canvas 2D
        clearTimeout(active.removalTimer);
        active.removalTimer = null;
        // Las pantallas que rehacen document.body se llevan el canvas por delante
        if (!active.canvas.parentNode) document.body.appendChild(active.canvas);
        void active.canvas.offsetWidth; // sin este cálculo, el fundido de entrada no se anima
        active.canvas.style.opacity = '1';
    }

    /** Termina con un fundido y libera el canvas. */
    function stop() {
        if (!active || active.removalTimer) return;
        active.canvas.style.opacity = '0';
        active.removalTimer = setTimeout(remove, FADE_MS);
    }

    return {
        countFor: countFor,
        createParticle: createParticle,
        stepParticle: stepParticle,
        start: start,
        stop: stop
    };
});
