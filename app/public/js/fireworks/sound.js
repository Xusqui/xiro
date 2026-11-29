/**
 * @fileoverview Sonido de los fuegos artificiales: carga los audios de /js/fireworks/sounds/ y
 * expone soundManager.playSound(). Sin sonido activado no hace nada.
 */

'use strict';

/**
 * Sound manager for fireworks. Loads audio files from /js/fireworks/sounds/
 * and exposes a simple playSound() API. Silently no-ops if sound is disabled.
 */
const soundManager = {
    _ctx: null,
    _enabled: false,
    _loaded: false,
    _lastSmallBurstTime: 0,
    _burstCount: 0,
    _fadeSteps: 12,

    sources: {
        lift: {
            volume: 1,
            playbackRateMin: 0.85,
            playbackRateMax: 0.95,
            fileNames: ['lift1.mp3', 'lift2.mp3', 'lift3.mp3']
        },
        burst: { volume: 1, playbackRateMin: 0.8, playbackRateMax: 0.9, fileNames: ['burst1.mp3', 'burst2.mp3'] },
        burstSmall: {
            volume: 0.25,
            playbackRateMin: 0.8,
            playbackRateMax: 1.0,
            fileNames: ['burst-sm-1.mp3', 'burst-sm-2.mp3']
        },
        crackle: { volume: 0.2, playbackRateMin: 1, playbackRateMax: 1, fileNames: ['crackle1.mp3'] },
        crackleSmall: { volume: 0.3, playbackRateMin: 1, playbackRateMax: 1, fileNames: ['crackle-sm-1.mp3'] }
    },

    _getCtx() {
        if (!this._ctx) {
            this._ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        return this._ctx;
    },

    preload() {
        if (this._loaded) return Promise.resolve();
        const baseURL = '/js/fireworks/sounds/';
        const ctx = this._getCtx();
        const allPromises = [];

        Object.values(this.sources).forEach(src => {
            const filePromises = src.fileNames.map(name =>
                fetch(baseURL + name)
                    .then(r => {
                        if (!r.ok) throw new Error(r.statusText);
                        return r.arrayBuffer();
                    })
                    .then(data => new Promise(resolve => ctx.decodeAudioData(data, resolve)))
            );
            const p = Promise.all(filePromises).then(buffers => {
                src.buffers = buffers;
            });
            allPromises.push(p);
        });

        return Promise.all(allPromises).then(() => {
            this._loaded = true;
        });
    },

    resetFade() {
        this._burstCount = 0;
    },

    setEnabled(enabled) {
        this._enabled = enabled;
        if (enabled) {
            const ctx = this._getCtx();
            this.preload()
                .then(() => ctx.resume())
                .catch(e => console.error('[SoundManager] error en preload/resume:', e));
            this._unlockOnInteraction();
        } else {
            if (this._ctx) this._ctx.suspend();
        }
    },

    _unlockOnInteraction() {
        if (!this._ctx || this._ctx.state === 'running') return;
        const unlock = () => {
            if (this._ctx) this._ctx.resume().catch(() => {});
        };
        ['click', 'touchstart', 'keydown', 'pointerdown'].forEach(evt =>
            document.addEventListener(evt, unlock, { once: true, capture: true })
        );
    },

    playSound(type, scale = 1) {
        if (!this._enabled || !this._loaded) return;
        scale = Math.min(Math.max(scale, 0), 1);

        if (type === 'burstSmall') {
            const now = Date.now();
            if (now - this._lastSmallBurstTime < 20) return;
            this._lastSmallBurstTime = now;
        }

        const src = this.sources[type];
        if (!src || !src.buffers) return;

        // Fade out volume progressively over _fadeSteps explosions, floor at 15%
        const fadeFactor = Math.max(0.05, 1 - this._burstCount / this._fadeSteps);
        if (type === 'burst' || type === 'crackle' || type === 'crackleSmall') {
            this._burstCount++;
        }
        if (fadeFactor === 0) return;

        const ctx = this._getCtx();
        const gainNode = ctx.createGain();
        gainNode.gain.value = src.volume * scale * fadeFactor;

        const buffer = src.buffers[(Math.random() * src.buffers.length) | 0];
        const bufSrc = ctx.createBufferSource();
        bufSrc.playbackRate.value = MyMath.random(src.playbackRateMin, src.playbackRateMax) * (2 - scale);
        bufSrc.buffer = buffer;
        bufSrc.connect(gainNode);
        gainNode.connect(ctx.destination);
        bufSrc.start(0);
    }
};
