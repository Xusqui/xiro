'use strict';

const LEASE_MS = 180000;
const STOP_RETRY_MS = 5000;

/**
 * Coordina un único contenedor Chrome entre los workers del backend.
 * @param {Object} options - Operaciones de arranque y apagado con tiempo límite.
 * @returns {Object} Operaciones asíncronas acquire, release y reconcile.
 */
function createChromeLifecycle({ start, stop, leaseMs = LEASE_MS, retryMs = STOP_RETRY_MS }) {
    const leases = new Map();
    let pending = Promise.resolve();
    let retry;

    // Serializar también el apagado evita que una exportación nueva entre durante docker stop.
    function serialize(operation) {
        const result = pending.then(operation);
        // El llamante recibe el error; la siguiente operación debe poder ejecutarse.
        pending = result.catch(() => undefined);
        return result;
    }

    async function stopIfIdle() {
        if (leases.size) return;
        clearTimeout(retry);
        try {
            await stop();
        } catch (error) {
            retry = setTimeout(() => reconcile().catch(logCleanupError), retryMs);
            retry.unref();
            throw error;
        }
    }

    function acquire(id) {
        return serialize(async () => {
            if (leases.has(id)) return;
            if (!leases.size) {
                try {
                    await start();
                } catch (error) {
                    await stopIfIdle().catch(logCleanupError);
                    throw error;
                }
            }
            const timer = setTimeout(() => release(id).catch(logCleanupError), leaseMs);
            timer.unref();
            leases.set(id, timer);
        });
    }

    function release(id) {
        return serialize(async () => {
            if (!leases.has(id)) return;
            clearTimeout(leases.get(id));
            leases.delete(id);
            await stopIfIdle();
        });
    }

    function reconcile() {
        return serialize(stopIfIdle);
    }

    return { acquire, release, reconcile };
}

function logCleanupError(error) {
    console.error('Error al apagar Chrome:', error.message);
}

module.exports = { createChromeLifecycle };
