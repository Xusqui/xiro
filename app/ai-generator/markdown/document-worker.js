/**
 * @fileoverview Cuerpo del hilo que convierte un documento a Markdown. Lo lanza document-thread.js.
 * Un error no viaja entero entre hilos (pierde `definitive`), así que se manda desmontado.
 */

'use strict';

const { parentPort, workerData } = require('worker_threads');
const { documentToMarkdown } = require('./index');
const { extractText } = require('../document-parser');

const plainError = error => ({
    message: error.message,
    stack: error.stack,
    definitive: Boolean(error.definitive)
});

async function convert() {
    const file = { ...workerData, buffer: Buffer.from(workerData.buffer) };
    try {
        const result = await documentToMarkdown(file, {
            legacyExtract: extractText,
            onFallback: error => parentPort.postMessage({ fallbackError: plainError(error) })
        });
        parentPort.postMessage({ result });
    } catch (error) {
        parentPort.postMessage({ error: plainError(error) });
    }
}

void convert();
