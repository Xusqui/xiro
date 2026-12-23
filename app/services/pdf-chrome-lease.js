'use strict';

const { randomUUID } = require('crypto');
const logger = require('../config/logger');

async function readErrorCode(response) {
    try {
        return (await response.json()).code;
    } catch {
        // Un proxy o un controlador antiguo pueden responder sin JSON: basta con el estado HTTP
        return undefined;
    }
}

async function requestLease(url, method, timeout) {
    const response = await fetch(url, {
        method,
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + (process.env.UPDATER_TOKEN || '') },
        signal: AbortSignal.timeout(timeout)
    });
    if (response.status !== 204) {
        const code = await readErrorCode(response);
        throw Object.assign(new Error(`El controlador de Chrome devolvió HTTP ${response.status} (${method})`), { code });
    }
}

/**
 * Mantiene Chrome disponible mientras se renderiza el PDF.
 * @param {Function} render - Operación asíncrona que usa el navegador.
 * @returns {Promise<Uint8Array>} PDF renderizado.
 * @throws {Error} Con code PDF_ENGINE_PREPARING mientras el controlador descarga la imagen de Chrome.
 */
async function withPdfChrome(render) {
    const controller = process.env.CHROME_CONTROL_URL;
    if (!controller) return render();

    const url = controller.replace(/\/+$/, '') + '/chrome/leases/' + randomUUID();
    try {
        await requestLease(url, 'PUT', 60000);
        return await render();
    } finally {
        // El PUT puede haber llegado al controlador aunque el backend no recibiera la respuesta.
        await requestLease(url, 'DELETE', 10000).catch(error => {
            logger.error('Error al liberar Chrome después de exportar PDF:', error);
        });
    }
}

module.exports = { withPdfChrome };
