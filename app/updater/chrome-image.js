/** @fileoverview Descarga de la imagen de Chrome. Compose no la baja con el resto porque está en el perfil «pdf», y
 *  ocupa más de 1 GB: descargarla durante una exportación agotaría el tiempo de espera y no terminaría nunca. */
'use strict';

const CHECK_TIMEOUT_MS = 5000;
const PULL_TIMEOUT_MS = 60 * 60 * 1000;
const PREPARING_CODE = 'PDF_ENGINE_PREPARING';

function preparingError() {
    return Object.assign(new Error('La imagen de Chrome se está descargando'), { code: PREPARING_CODE });
}

/**
 * Gestiona la imagen de Chrome fuera de la cola de exportaciones.
 * @param {Object} docker - Ejecutores de Docker.
 * @param {Function} docker.run - Comando de docker: (args, { timeoutMs }).
 * @param {Function} docker.compose - Comando de compose con el perfil PDF: (args, timeoutMs).
 * @returns {{assertNotDownloading: Function, downloadIfMissing: Function}}
 */
function createChromeImage({ run, compose }) {
    let isDownloading = false;

    async function isMissing() {
        try {
            const { stdout } = await compose(['config', '--images', 'chrome'], CHECK_TIMEOUT_MS);
            const imageName = stdout.trim().split('\n')[0];
            await run(['image', 'inspect', '--format', '{{.Id}}', imageName], { timeoutMs: CHECK_TIMEOUT_MS });
            return false;
        } catch (error) {
            if (/no such image/i.test(error.message)) return true;
            console.error('No se pudo comprobar la imagen de Chrome:', error.message);
            return false;
        }
    }

    async function download() {
        console.log('Descargando la imagen de Chrome para exportar a PDF…');
        try {
            await compose(['pull', '--quiet', 'chrome'], PULL_TIMEOUT_MS);
            console.log('Imagen de Chrome descargada');
        } catch (error) {
            // La siguiente exportación vuelve a intentarlo
            console.error('No se pudo descargar la imagen de Chrome:', error.message);
        } finally {
            isDownloading = false;
        }
    }

    /**
     * Si falta la imagen, empieza a descargarla en segundo plano, una sola vez aunque se pida a la vez.
     * @returns {Promise<boolean>} true si se está descargando
     */
    async function downloadIfMissing() {
        const mustDownload = !isDownloading && (await isMissing());
        if (mustDownload && !isDownloading) {
            isDownloading = true;
            download();
        }
        return isDownloading;
    }

    /** @throws {Error} Con code PDF_ENGINE_PREPARING si hay una descarga en curso */
    function assertNotDownloading() {
        if (isDownloading) throw preparingError();
    }

    return { assertNotDownloading, downloadIfMissing };
}

module.exports = { createChromeImage, PREPARING_CODE };
