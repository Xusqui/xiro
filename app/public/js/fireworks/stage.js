/**
 * @fileoverview Módulo Stage para manejo de canvas
 */

'use strict';

class Stage {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.dpr = window.devicePixelRatio || 1;
        // Píxeles del lienzo por píxel CSS: dpr × escala de calidad
        this.ratio = this.dpr;
        this.width = 0;
        this.height = 0;
    }

    /**
     * Ajusta el tamaño. El tamaño en pantalla es siempre width × height; la resolución interna
     * es ese tamaño × dpr × scale.
     * @param {number} width - Ancho CSS.
     * @param {number} height - Alto CSS.
     * @param {number} [scale=1] - Escala de calidad (1 = resolución completa).
     * @param {boolean} [keepContent=false] - Conserva lo dibujado (estelas) reescalándolo.
     */
    resize(width, height, scale = 1, keepContent = false) {
        // drawImage falla con un lienzo de tamaño 0 (contenedor oculto)
        const copy = keepContent && this.canvas.width && this.canvas.height ? this.snapshot() : null;
        this.width = width;
        this.height = height;
        this.ratio = this.dpr * scale;
        this.canvas.width = Math.floor(width * this.ratio);
        this.canvas.height = Math.floor(height * this.ratio);
        this.canvas.style.width = width + 'px';
        this.canvas.style.height = height + 'px';
        if (copy) this.ctx.drawImage(copy, 0, 0, this.canvas.width, this.canvas.height);
    }

    /** Copia del lienzo actual (cambiar el tamaño lo borra). */
    snapshot() {
        const copy = document.createElement('canvas');
        copy.width = this.canvas.width;
        copy.height = this.canvas.height;
        copy.getContext('2d').drawImage(this.canvas, 0, 0);
        return copy;
    }
}
