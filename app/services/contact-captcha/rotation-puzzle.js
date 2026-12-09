/**
 * @fileoverview Desafío antibot «Encaja la pieza en su sombra».
 *
 * Cada desafío inventa un polígono irregular y asimétrico y lo dibuja dos veces como PNG:
 * una sombra con ruido (girada un ángulo) y una pieza de color (girada otro). La persona
 * gira la pieza hasta que tapa la sombra; el giro necesario es la respuesta. Al ser una
 * forma abstracta nueva cada vez no hay «arriba» que reconocer: hay que comparar dos
 * imágenes, y en la página no queda ningún dato geométrico legible.
 */

'use strict';

const crypto = require('crypto');
const { encodeRgbaPng } = require('./png-encoder');

const PUZZLE_IMAGE_SIZE = 160;
const ROTATION_TOLERANCE_DEGREES = 12;
const MIN_TURN_DEGREES = 60;
const VERTEX_COUNT = 9;
const MIN_VERTEX_RADIUS = 0.45;
const SHAPE_RADIUS_PIXELS = 70;
const PROFILE_STEP_DEGREES = 5;
const MIN_SELF_MATCH_DISTANCE_DEGREES = 30;
const MIN_PROFILE_DIFFERENCE = 0.1;
const MAX_SHAPE_ATTEMPTS = 40;
const SUBSAMPLE_OFFSETS = [0.25, 0.75];
const SHADOW_INK = [64, 40, 86];
const SHADOW_PAPER = [238, 234, 244];
const PIECE_COLORS = [[236, 72, 153], [20, 184, 166], [249, 115, 22], [132, 204, 22], [139, 92, 246]];
const PIECE_ALPHA = 215;

function secureRandom() {
    return crypto.randomInt(0, 2 ** 32) / 2 ** 32;
}

function createRandomShape() {
    const angleStep = 360 / VERTEX_COUNT;
    const vertices = [];
    for (let index = 0; index < VERTEX_COUNT; index++) {
        vertices.push({
            angleDegrees: (index + (secureRandom() - 0.5) * 0.6) * angleStep,
            radius: MIN_VERTEX_RADIUS + secureRandom() * (1 - MIN_VERTEX_RADIUS)
        });
    }
    return vertices;
}

function radiusAtAngle(vertices, angleDegrees) {
    for (let index = 0; index < vertices.length; index++) {
        const current = vertices[index];
        const next = vertices[(index + 1) % vertices.length];
        const nextAngle = next.angleDegrees + (index === vertices.length - 1 ? 360 : 0);
        const relativeAngle = angleDegrees < current.angleDegrees ? angleDegrees + 360 : angleDegrees;
        if (relativeAngle >= current.angleDegrees && relativeAngle <= nextAngle) {
            const progress = (relativeAngle - current.angleDegrees) / (nextAngle - current.angleDegrees);
            return current.radius + (next.radius - current.radius) * progress;
        }
    }
    return vertices[0].radius;
}

/** Una forma casi simétrica encajaría en varios giros: se descarta. */
function hasSingleFit(vertices) {
    const profile = [];
    for (let angle = 0; angle < 360; angle += PROFILE_STEP_DEGREES) profile.push(radiusAtAngle(vertices, angle));
    const firstShift = MIN_SELF_MATCH_DISTANCE_DEGREES / PROFILE_STEP_DEGREES;
    for (let shift = firstShift; shift <= profile.length - firstShift; shift++) {
        let totalDifference = 0;
        for (let index = 0; index < profile.length; index++) {
            totalDifference += Math.abs(profile[index] - profile[(index + shift) % profile.length]);
        }
        if (totalDifference / profile.length < MIN_PROFILE_DIFFERENCE) return false;
    }
    return true;
}

function createAsymmetricShape() {
    let shape = createRandomShape();
    for (let attempt = 1; attempt < MAX_SHAPE_ATTEMPTS && !hasSingleFit(shape); attempt++) {
        shape = createRandomShape();
    }
    return shape;
}

function toPixelPolygon(vertices, rotationDegrees) {
    const center = (PUZZLE_IMAGE_SIZE - 1) / 2;
    return vertices.map(({ angleDegrees, radius }) => {
        const radians = ((angleDegrees + rotationDegrees) * Math.PI) / 180;
        const distance = radius * SHAPE_RADIUS_PIXELS;
        return [center + Math.cos(radians) * distance, center + Math.sin(radians) * distance];
    });
}

function isPointInPolygon(pointX, pointY, polygon) {
    let isInside = false;
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
        const [currentX, currentY] = polygon[index];
        const [previousX, previousY] = polygon[previous];
        const crossesRay = currentY > pointY !== previousY > pointY;
        if (crossesRay && pointX < ((previousX - currentX) * (pointY - currentY)) / (previousY - currentY) + currentX) {
            isInside = !isInside;
        }
    }
    return isInside;
}

function coverageAt(pixelX, pixelY, polygon) {
    let insideSamples = 0;
    for (const offsetY of SUBSAMPLE_OFFSETS) {
        for (const offsetX of SUBSAMPLE_OFFSETS) {
            if (isPointInPolygon(pixelX + offsetX, pixelY + offsetY, polygon)) insideSamples++;
        }
    }
    return insideSamples / (SUBSAMPLE_OFFSETS.length * SUBSAMPLE_OFFSETS.length);
}

function boundingBox(polygon) {
    const xs = polygon.map(([pointX]) => pointX);
    const ys = polygon.map(([, pointY]) => pointY);
    return { minX: Math.min(...xs) - 1, maxX: Math.max(...xs), minY: Math.min(...ys) - 1, maxY: Math.max(...ys) };
}

/**
 * Pinta en un Uint8ClampedArray (redondea y recorta a 0–255 solo). El grano sale de un único bloque
 * aleatorio por imagen y fuera del contorno no se prueba el polígono: así cuesta pocos milisegundos.
 */
function renderPolygon(polygon, paintPixel) {
    const pixelCount = PUZZLE_IMAGE_SIZE * PUZZLE_IMAGE_SIZE;
    const grainBytes = crypto.randomBytes(pixelCount);
    const pixels = new Uint8ClampedArray(pixelCount * 4);
    const box = boundingBox(polygon);
    for (let pixelY = 0; pixelY < PUZZLE_IMAGE_SIZE; pixelY++) {
        for (let pixelX = 0; pixelX < PUZZLE_IMAGE_SIZE; pixelX++) {
            const pixelIndex = pixelY * PUZZLE_IMAGE_SIZE + pixelX;
            const isNearShape = pixelX >= box.minX && pixelX <= box.maxX && pixelY >= box.minY && pixelY <= box.maxY;
            const coverage = isNearShape ? coverageAt(pixelX, pixelY, polygon) : 0;
            paintPixel(pixels, pixelIndex * 4, coverage, grainBytes[pixelIndex] / 255 - 0.5);
        }
    }
    return encodeRgbaPng(PUZZLE_IMAGE_SIZE, PUZZLE_IMAGE_SIZE, Buffer.from(pixels.buffer));
}

/** Ruido de grano para que la sombra no sea un recorte limpio que umbralizar sin más. */
function paintShadowPixel(pixels, offset, coverage, grain) {
    for (let channel = 0; channel < 3; channel++) {
        const paper = SHADOW_PAPER[channel];
        pixels[offset + channel] = paper + (SHADOW_INK[channel] - paper) * coverage + grain * 30;
    }
    pixels[offset + 3] = 255;
}

function createPiecePainter(pieceColor) {
    return (pixels, offset, coverage, grain) => {
        const shade = 1 + grain * 0.12;
        for (let channel = 0; channel < 3; channel++) pixels[offset + channel] = pieceColor[channel] * shade;
        pixels[offset + 3] = PIECE_ALPHA * coverage;
    };
}

/**
 * Crea un desafío nuevo.
 * @returns {{answerDegrees: number, shadowPng: Buffer, piecePng: Buffer}} Giro en grados (sentido horario,
 *   entre 60 y 300) que hace encajar la pieza sobre la sombra, y las dos imágenes
 */
function createRotationPuzzle() {
    const shape = createAsymmetricShape();
    const answerDegrees = MIN_TURN_DEGREES + crypto.randomInt(0, 361 - 2 * MIN_TURN_DEGREES);
    const shadowRotation = crypto.randomInt(0, 360);
    const pieceColor = PIECE_COLORS[crypto.randomInt(0, PIECE_COLORS.length)];
    return {
        answerDegrees,
        shadowPng: renderPolygon(toPixelPolygon(shape, shadowRotation), paintShadowPixel),
        piecePng: renderPolygon(toPixelPolygon(shape, shadowRotation - answerDegrees), createPiecePainter(pieceColor))
    };
}

/**
 * Comprueba el giro enviado, con tolerancia y dando la vuelta en 360°.
 * @param {number} answerDegrees - Giro correcto
 * @param {*} submittedDegrees - Giro enviado por el cliente (entero 0–359)
 * @returns {boolean}
 */
function isRotationCorrect(answerDegrees, submittedDegrees) {
    if (!Number.isInteger(submittedDegrees) || submittedDegrees < 0 || submittedDegrees > 359) return false;
    const difference = Math.abs(answerDegrees - submittedDegrees) % 360;
    return Math.min(difference, 360 - difference) <= ROTATION_TOLERANCE_DEGREES;
}

module.exports = { createRotationPuzzle, isRotationCorrect, PUZZLE_IMAGE_SIZE };
