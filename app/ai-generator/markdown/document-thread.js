/**
 * @fileoverview Conversión de documentos a Markdown en un hilo aparte. Leer un PDF largo es cálculo puro
 * y, en el hilo principal, dejaría paradas las partidas de ese proceso mientras dura.
 */

'use strict';

const path = require('path');
const { Worker } = require('worker_threads');

const WORKER_FILE = path.join(__dirname, 'document-worker.js');
const CONVERSION_TIMEOUT_MS = 60000;
// PM2 reinicia el proceso al llegar a 1 GB: el hilo tiene que quedarse corto antes
const WORKER_MAX_MEMORY_MB = 384;

// De uno en uno por proceso: varios documentos a la vez se repartirían la CPU con las partidas
let previousConversion = Promise.resolve();

function toError({ message, stack, definitive }) {
    return Object.assign(new Error(message), { stack, definitive });
}

function tooHeavyError() {
    return toError({ message: 'El documento es demasiado grande o complejo. Divídelo y vuelve a intentarlo.', definitive: true });
}

function startWorker({ buffer, originalname, mimetype }) {
    return new Worker(WORKER_FILE, {
        workerData: { buffer, originalname, mimetype },
        resourceLimits: { maxOldGenerationSizeMb: WORKER_MAX_MEMORY_MB }
    });
}

function runConversion(file, { onFallback, timeoutMs }) {
    return new Promise((resolve, reject) => {
        const worker = startWorker(file);
        const timer = setTimeout(() => finish(reject, tooHeavyError()), timeoutMs);
        function finish(settle, value) {
            clearTimeout(timer);
            settle(value);
            void worker.terminate();
        }
        worker.on('message', ({ result, error, fallbackError }) => {
            if (fallbackError) onFallback?.(toError(fallbackError));
            else if (error) finish(reject, toError(error));
            else finish(resolve, result);
        });
        worker.on('error', error => {
            finish(reject, error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? tooHeavyError() : error);
        });
    });
}

/**
 * Convierte un fichero subido (multer memoryStorage) a Markdown sin ocupar el hilo principal.
 * @param {{ buffer: Buffer, mimetype?: string, originalname?: string }} file
 * @param {{ onFallback?: function(Error): void, timeoutMs?: number }} [options] - onFallback avisa de que el
 *   conversor propio falló y se usó el extractor de texto antiguo
 * @returns {Promise<{ markdown: string, format: string, fallback: boolean, stats: Object }>}
 * @throws {Error} Con `definitive: true` si el documento no se puede leer (formato, tamaño) y reintentar no sirve
 */
function convertDocumentInThread(file, { onFallback, timeoutMs = CONVERSION_TIMEOUT_MS } = {}) {
    const conversion = previousConversion.then(() => runConversion(file, { onFallback, timeoutMs }));
    // El fallo de un documento no impide convertir el siguiente
    previousConversion = conversion.catch(() => {});
    return conversion;
}

module.exports = { convertDocumentInThread };
