/**
 * @fileoverview Mide el uso de memoria del cgroup del backend, común a sus workers.
 */

const { readFile } = require('node:fs/promises');
const { join } = require('node:path');

const MB = 1024 ** 2;
const WARN_PERCENT = 85;
const WARN_AFTER_MS = 60000;
// El chequeo de salud se ejecuta cada 30 s. Un salto mayor rompe la secuencia de lecturas.
const MAX_SAMPLE_GAP_MS = 45000;

const V1 = {
    root: '/sys/fs/cgroup/memory',
    usage: 'memory.usage_in_bytes',
    limit: 'memory.limit_in_bytes',
    inactive: /^total_inactive_file (\d+)$/m
};
const V2 = {
    root: '/sys/fs/cgroup',
    usage: 'memory.current',
    limit: 'memory.max',
    inactive: /^inactive_file (\d+)$/m
};

function getMemoryCgroup(membership) {
    const groups = membership.trim().split('\n').map(line => line.split(':'));
    const v1 = groups.find(([, controllers]) => controllers?.split(',').includes('memory'));
    const group = v1 || groups.find(([id, controllers]) => id === '0' && controllers === '');
    return group?.[2]?.startsWith('/') ? { files: v1 ? V1 : V2, path: group[2] } : null;
}

function readMemoryFiles(directory, files) {
    return Promise.all([files.usage, files.limit, 'memory.stat'].map(file => readFile(join(directory, file), 'utf8')));
}

async function readCgroupFiles({ files, path }) {
    try {
        return await readMemoryFiles(join(files.root, path), files);
    } catch (error) {
        // Docker también puede montar solo el subárbol del contenedor en la raíz del controlador.
        if (error.code !== 'ENOENT' || path === '/') throw error;
        return readMemoryFiles(files.root, files);
    }
}

function toBytes(value) {
    const bytes = Number(value);
    return /^\d+$/.test(value) && Number.isSafeInteger(bytes) ? bytes : null;
}

async function readContainerMemory() {
    try {
        const cgroup = getMemoryCgroup(await readFile('/proc/self/cgroup', 'utf8'));
        if (!cgroup) return null;
        const [usageText, limitText, stats] = await readCgroupFiles(cgroup);
        const usage = toBytes(usageText.trim());
        const limit = toBytes(limitText.trim());
        const inactive = toBytes(stats.match(cgroup.files.inactive)?.[1]);
        if (usage === null || !limit || inactive === null) return null;
        const used = inactive < usage ? usage - inactive : usage;
        return { limit, used };
    } catch {
        // Sin cgroup accesible (o en otros sistemas), la memoria del contenedor no está disponible.
        return null;
    }
}

/**
 * Crea el muestreador para el chequeo periódico de salud.
 * @returns {{sample: function(): Promise<void>, get: function(): Object|null}}
 */
function createContainerMemoryMonitor() {
    let last = null;
    let pending = null;

    async function recordSample() {
        const memory = await readContainerMemory();
        const now = performance.now();

        if (!memory) {
            last = null;
            return;
        }

        const { limit, used } = memory;
        const percentUsed = 100 * used / limit;
        const previousHigh = now - last?.time <= MAX_SAMPLE_GAP_MS && last.limit === limit ? last.highSince : null;
        const highSince = percentUsed >= WARN_PERCENT ? previousHigh ?? now : null;
        last = { time: now, limit, highSince, value: {
            usedMB: Math.round(used / MB),
            limitMB: Math.round(limit / MB),
            percentUsed,
            warning: highSince !== null && now - highSince >= WARN_AFTER_MS
        } };
    }

    return {
        sample() {
            pending ??= recordSample().finally(() => { pending = null; });
            return pending;
        },
        get() {
            return last && performance.now() - last.time <= MAX_SAMPLE_GAP_MS ? last.value : null;
        }
    };
}

module.exports = { createContainerMemoryMonitor, containerMemoryMonitor: createContainerMemoryMonitor() };
