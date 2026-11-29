/**
 * @fileoverview Dibujo de un frame de los fuegos. Dos lienzos: el de estelas se funde poco a poco
 * y acumula los trazos de las estrellas; el principal se borra cada frame y lleva lo que no debe
 * dejar rastro (cabezas de estrella, chispas y destellos). Del principal se borra solo la zona
 * ensuciada en el frame anterior: en 4K el borrado completo es de lo más caro de cada frame.
 */

'use strict';

/**
 * Funde las estelas. Con estelas opacas (podio clásico, mezcla screen) basta un relleno negro
 * semitransparente source-over: sobre un lienzo opaco equivale a reducir la alpha y rellenar de
 * negro por debajo, en una sola pasada (en 4K, de ~12,8 a ~1,5 ms por frame), y además apaga del
 * todo los restos casi negros que el par destination-in + destination-over dejaba atascados por
 * redondeo. El lienzo debe ser opaco: tras cambiar de tamaño se rellena de negro por debajo una vez
 * (screen con negro deja el fondo exacto). Con transparentTrails (detrás del podio 3D, sin mezcla)
 * se reduce la alpha con destination-in, porque ahí el fondo tiene que verse a través.
 */
function fadeTrails(fw, ctx, speed) {
    if (fw.transparentTrails) {
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0, 1 - fw.trailIntensity * speed)})`;
        ctx.fillRect(0, 0, fw.stageW, fw.stageH);
    } else {
        if (fw.trailsNeedBlack) {
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = 'rgb(0, 0, 0)';
            ctx.fillRect(0, 0, fw.stageW, fw.stageH);
            fw.trailsNeedBlack = false;
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, fw.trailIntensity * speed)})`;
        ctx.fillRect(0, 0, fw.stageW, fw.stageH);
    }
    ctx.globalCompositeOperation = 'source-over';
}

/** Borra lo dibujado en el frame anterior del lienzo principal (con transformación identidad). */
function clearMain(fw, ctx) {
    const canvas = fw.mainStage.canvas;
    if (fw.mainClearAll) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        fw.mainClearAll = false;
    } else {
        const pad = Math.max(1, fw.sparkWidth) + 2;
        const rect = fw.mainBounds.toRect(pad, fw.mainStage.ratio, canvas.width, canvas.height);
        if (rect) ctx.clearRect(rect.x, rect.y, rect.w, rect.h);
    }
    fw.mainBounds.reset();
}

/**
 * Destellos en el lienzo principal (se borra cada frame): el gran degradado naranja nunca se
 * acumula en las estelas, donde persistiría como una mancha durante varios frames.
 */
function drawBurstFlashes(ctx, bounds) {
    while (BurstFlash.active.length) {
        const bf = BurstFlash.active.pop();
        const burstGradient = ctx.createRadialGradient(bf.x, bf.y, 0, bf.x, bf.y, bf.radius);
        burstGradient.addColorStop(0.024, 'rgba(255, 255, 255, 1)');
        burstGradient.addColorStop(0.125, 'rgba(255, 160, 20, 0.2)');
        burstGradient.addColorStop(0.32, 'rgba(255, 140, 20, 0.11)');
        burstGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = burstGradient;
        ctx.fillRect(bf.x - bf.radius, bf.y - bf.radius, bf.radius * 2, bf.radius * 2);
        bounds.addRect(bf.x - bf.radius, bf.y - bf.radius, bf.radius * 2, bf.radius * 2);
        BurstFlash.returnInstance(bf);
    }
}

/** Estelas de las estrellas (lighten sobre el lienzo de estelas) y sus cabezas en el principal. */
function drawStars(fw, trailsCtx, mainCtx) {
    trailsCtx.globalCompositeOperation = 'lighten';
    trailsCtx.lineWidth = fw.starWidth;
    trailsCtx.lineCap = 'round';
    mainCtx.strokeStyle = '#fff';
    mainCtx.lineWidth = 1;
    mainCtx.beginPath();

    COLOR_CODES.forEach(color => {
        trailsCtx.strokeStyle = color;
        trailsCtx.beginPath();
        Star.active[color].forEach(star => {
            if (!star.visible) return;
            const headX = star.x - star.speedX * 1.6;
            const headY = star.y - star.speedY * 1.6;
            trailsCtx.moveTo(star.x, star.y);
            trailsCtx.lineTo(star.prevX, star.prevY);
            mainCtx.moveTo(star.x, star.y);
            mainCtx.lineTo(headX, headY);
            fw.mainBounds.addPoint(star.x, star.y);
            fw.mainBounds.addPoint(headX, headY);
        });
        trailsCtx.stroke();
    });
    mainCtx.stroke();
}

/**
 * Chispas en el lienzo principal. En el de estelas, lighten devolvería sus píxeles a alpha 1 en
 * cada frame mientras vivan y anularía el fundido: quedaría una mancha brillante en toda la subida.
 */
function drawSparks(fw, ctx) {
    ctx.lineWidth = fw.sparkWidth;
    ctx.lineCap = 'butt';
    COLOR_CODES.forEach(color => {
        ctx.strokeStyle = color;
        ctx.beginPath();
        Spark.active[color].forEach(spark => {
            ctx.moveTo(spark.x, spark.y);
            ctx.lineTo(spark.prevX, spark.prevY);
            fw.mainBounds.addPoint(spark.x, spark.y);
            fw.mainBounds.addPoint(spark.prevX, spark.prevY);
        });
        ctx.stroke();
    });
}

/**
 * Dibuja un frame completo.
 * @param {FireworksController} fw - Controlador (lienzos, parámetros visuales y zona sucia).
 * @param {number} speed - Proporción del paso frente a un frame de 60 fps.
 */
function renderFrame(fw, speed) {
    const ratio = fw.mainStage.ratio;
    const trailsCtx = fw.trailsStage.ctx;
    const mainCtx = fw.mainStage.ctx;

    clearMain(fw, mainCtx);
    trailsCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    mainCtx.setTransform(ratio, 0, 0, ratio, 0, 0);

    fadeTrails(fw, trailsCtx, speed);
    drawBurstFlashes(mainCtx, fw.mainBounds);
    drawStars(fw, trailsCtx, mainCtx);
    drawSparks(fw, mainCtx);

    trailsCtx.setTransform(1, 0, 0, 1, 0, 0);
    mainCtx.setTransform(1, 0, 0, 1, 0, 0);
}
