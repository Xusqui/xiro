'use strict';

const { setTimeout: delay } = require('timers/promises');
const { runDocker } = require('./docker');
const { composeArgs } = require('./deployment');
const { createChromeLifecycle } = require('./chrome-lifecycle');

const READY_URL = 'http://chrome:3000/';
const READY_TIMEOUT_MS = 12000;
const PROBE_TIMEOUT_MS = 1000;
const START_TIMEOUT_MS = 35000;
const STOP_TIMEOUT_MS = 8000;

async function isChromeReady(fetchImpl, timeoutMs) {
    try {
        const response = await fetchImpl(READY_URL, {
            redirect: 'manual',
            signal: AbortSignal.timeout(timeoutMs)
        });
        await response.body?.cancel();
        return response.status < 500;
    } catch {
        // Durante el arranque todavía puede fallar DNS o la conexión HTTP.
        return false;
    }
}

async function waitForChrome(fetchImpl) {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (Date.now() < deadline) {
        const probeTimeout = Math.min(PROBE_TIMEOUT_MS, Math.max(1, deadline - Date.now()));
        if (await isChromeReady(fetchImpl, probeTimeout)) return;
        await delay(250);
    }
    throw new Error('Chrome no aceptó conexiones dentro del tiempo previsto');
}

async function startChrome(compose) {
    const deadline = Date.now() + START_TIMEOUT_MS;
    const up = ['up', '-d', '--no-deps'];
    try {
        await compose([...up, '--pull', 'never', 'chrome'], START_TIMEOUT_MS);
    } catch (error) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) throw error;
        await compose([...up, 'chrome'], remaining);
    }
}

/**
 * Vincula el ciclo de vida de Chrome con el proyecto Compose del actualizador.
 * @param {Object} deployment - Proyecto y archivos Compose detectados.
 * @param {Object} [options] - Límites externos sustituibles para pruebas.
 * @returns {Object} Controlador de Chrome para este despliegue.
 */
function createChromeService(deployment, { run = runDocker, fetchImpl = globalThis.fetch } = {}) {
    const compose = (args, timeoutMs) => run(composeArgs(deployment, ['--profile', 'pdf', ...args]), { timeoutMs });
    return createChromeLifecycle({
        start: async () => {
            await startChrome(compose);
            await waitForChrome(fetchImpl);
        },
        stop: () => compose(['stop', '-t', '2', 'chrome'], STOP_TIMEOUT_MS)
    });
}

module.exports = { createChromeService };
