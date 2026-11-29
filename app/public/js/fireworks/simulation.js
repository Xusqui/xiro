/**
 * @fileoverview Paso de simulación de las partículas de los fuegos (estrellas y chispas). Las
 * operaciones y su orden son los del código original: cambiarlos alteraría el reparto de los
 * números aleatorios y, con él, el dibujo (el test de referencia lo vigila).
 */

'use strict';

/** Suelta las chispas que tocan a una estrella encendida en este paso. */
function emitStarSparks(star, timeStep, burnRate) {
    const burnRateInverse = 1 - burnRate;
    star.sparkTimer -= timeStep;
    while (star.sparkTimer < 0) {
        star.sparkTimer += star.sparkFreq * 0.75 + star.sparkFreq * burnRateInverse * 4;
        Spark.add(
            star.x,
            star.y,
            star.sparkColor,
            Math.random() * Math.PI * 2,
            Math.random() * star.sparkSpeed * burnRate,
            star.sparkLife * 0.8 + Math.random() * star.sparkLifeVariation * star.sparkLife
        );
    }
}

/** Cambio de color y parpadeo al final de la vida de una estrella. */
function transitionStar(star, stars, index) {
    if (star.secondColor && !star.colorChanged) {
        star.colorChanged = true;
        star.color = star.secondColor;
        stars.splice(index, 1);
        Star.active[star.secondColor].push(star);
        if (star.secondColor === INVISIBLE) {
            star.sparkFreq = 0;
        }
    }

    if (star.strobe) {
        star.visible = Math.floor(star.life / star.strobeFreq) % 3 === 0;
    }
}

function moveStar(star, k) {
    star.prevX = star.x;
    star.prevY = star.y;
    star.x += star.speedX * k.speed;
    star.y += star.speedY * k.speed;

    const drag = star.heavy ? k.starDragHeavy : k.starDrag;
    star.speedX *= drag;
    star.speedY *= drag;
    star.speedY += k.gAcc;

    if (star.spinRadius) {
        star.spinAngle += star.spinSpeed * k.speed;
        star.x += Math.sin(star.spinAngle) * star.spinRadius * k.speed;
        star.y += Math.cos(star.spinAngle) * star.spinRadius * k.speed;
    }
}

function stepStars(stars, k) {
    for (let i = stars.length - 1; i >= 0; i--) {
        const star = stars[i];
        if (star.updateFrame === k.frame) continue;
        star.updateFrame = k.frame;

        star.life -= k.timeStep;
        if (star.life <= 0) {
            stars.splice(i, 1);
            Star.returnInstance(star);
            continue;
        }
        const burnRate = Math.pow(star.life / star.fullLife, 0.5);
        moveStar(star, k);
        if (star.sparkFreq) emitStarSparks(star, k.timeStep, burnRate);
        if (star.life < star.transitionTime) transitionStar(star, stars, i);
    }
}

function stepSparks(sparks, k) {
    for (let i = sparks.length - 1; i >= 0; i--) {
        const spark = sparks[i];
        spark.life -= k.timeStep;
        if (spark.life <= 0) {
            sparks.splice(i, 1);
            Spark.returnInstance(spark);
        } else {
            spark.prevX = spark.x;
            spark.prevY = spark.y;
            spark.x += spark.speedX * k.speed;
            spark.y += spark.speedY * k.speed;
            spark.speedX *= k.sparkDrag;
            spark.speedY *= k.sparkDrag;
            spark.speedY += k.gAcc;
        }
    }
}

/**
 * Avanza todas las partículas activas un paso de tiempo.
 * @param {{ timeStep: number, lag: number, simSpeed: number, frame: number }} step - Duración del
 *   paso (ms), proporción frente a 60 fps, velocidad de simulación y número de frame.
 */
function stepParticles(step) {
    const speed = step.simSpeed * step.lag;
    const k = {
        frame: step.frame,
        timeStep: step.timeStep,
        speed,
        gAcc: (step.timeStep / 1000) * GRAVITY,
        starDrag: 1 - (1 - Star.airDrag) * speed,
        starDragHeavy: 1 - (1 - Star.airDragHeavy) * speed,
        sparkDrag: 1 - (1 - Spark.airDrag) * speed
    };
    COLOR_CODES_W_INVIS.forEach(color => {
        stepStars(Star.active[color], k);
        stepSparks(Spark.active[color], k);
    });
}
