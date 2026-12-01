'use strict';

const { randomUUID } = require('crypto');
const logger = require('../config/logger');

async function requestLease(url, method, timeout) {
    const response = await fetch(url, {
        method,
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + (process.env.UPDATER_TOKEN || '') },
        signal: AbortSignal.timeout(timeout)
    });
    if (response.status !== 204) {
        await response.body?.cancel();
        throw new Error(`El controlador de Chrome devolvió HTTP ${response.status} (${method})`);
    }
}

/**
 * Mantiene Chrome disponible mientras se renderiza el PDF.
 * @param {Function} render - Operación asíncrona que usa el navegador.
 * @returns {Promise<Uint8Array>} PDF renderizado.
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
