/**
 * @fileoverview Codificador PNG mínimo (RGBA de 8 bits) sin dependencias.
 *
 * El desafío antibot se entrega como imagen rasterizada a propósito: un SVG o un <canvas>
 * dibujado en el cliente dejarían las coordenadas de la forma legibles para un bot.
 */

'use strict';

const zlib = require('zlib');

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const BIT_DEPTH = 8;
const COLOR_TYPE_RGBA = 6;
const BYTES_PER_PIXEL = 4;
const FILTER_NONE = 0;
// El grano del desafío apenas se comprime: subir el nivel solo gasta CPU.
const FAST_COMPRESSION_LEVEL = 1;

function buildChunk(chunkType, chunkData) {
    const lengthBytes = Buffer.alloc(4);
    lengthBytes.writeUInt32BE(chunkData.length);
    const typeAndData = Buffer.concat([Buffer.from(chunkType, 'ascii'), chunkData]);
    const crcBytes = Buffer.alloc(4);
    crcBytes.writeUInt32BE(zlib.crc32(typeAndData));
    return Buffer.concat([lengthBytes, typeAndData, crcBytes]);
}

function buildHeader(width, height) {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header[8] = BIT_DEPTH;
    header[9] = COLOR_TYPE_RGBA;
    return header;
}

function addFilterBytes(width, height, rgbaPixels) {
    const rowLength = width * BYTES_PER_PIXEL;
    const filteredRows = Buffer.alloc((rowLength + 1) * height);
    for (let row = 0; row < height; row++) {
        const rowStart = row * (rowLength + 1);
        filteredRows[rowStart] = FILTER_NONE;
        rgbaPixels.copy(filteredRows, rowStart + 1, row * rowLength, (row + 1) * rowLength);
    }
    return filteredRows;
}

/**
 * Codifica píxeles RGBA como PNG.
 * @param {number} width - Ancho en píxeles (entero > 0)
 * @param {number} height - Alto en píxeles (entero > 0)
 * @param {Buffer} rgbaPixels - width × height × 4 bytes, fila a fila
 * @returns {Buffer} Fichero PNG
 * @throws {TypeError} Si las dimensiones o el tamaño del búfer no cuadran
 */
function encodeRgbaPng(width, height, rgbaPixels) {
    const hasValidSize = Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0;
    if (!hasValidSize || !Buffer.isBuffer(rgbaPixels) || rgbaPixels.length !== width * height * BYTES_PER_PIXEL) {
        throw new TypeError('encodeRgbaPng: dimensiones o píxeles no válidos');
    }
    const compressedPixels = zlib.deflateSync(addFilterBytes(width, height, rgbaPixels), {
        level: FAST_COMPRESSION_LEVEL
    });
    return Buffer.concat([
        PNG_SIGNATURE,
        buildChunk('IHDR', buildHeader(width, height)),
        buildChunk('IDAT', compressedPixels),
        buildChunk('IEND', Buffer.alloc(0))
    ]);
}

module.exports = { encodeRgbaPng };
