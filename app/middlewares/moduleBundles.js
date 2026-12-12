/**
 * @fileoverview Sirve en un solo fichero los módulos ES de las páginas grandes (jugador, presentador) y de
 * las piezas que se cargan bajo demanda (música, podio 3D): /js/bundles/modules/<entrada>.js. Suelto,
 * cada módulo es una petición, y en la LAN (HTTP/1.1) el navegador solo abre 6 a la vez.
 *
 * Los ficheros del disco siguen sueltos: se juntan al servirlos, una vez por versión y en memoria. Si no
 * se puede (esbuild sin instalar, un módulo roto), la página carga los módulos sueltos, como siempre.
 */

const path = require('path');
const logger = require('../config/logger');
const { createModuleBundler } = require('./moduleBundler');

const MODULE_SCRIPT_REGEX = /(<script type="module" src=")([^"?]+\.js)(?:\?[^"]*)?(")/g;

const bundlePathOf = src => `/js/bundles/modules/${path.posix.basename(src)}`;

/** Sin código que enviar, el propio fichero remite al módulo suelto: la página funciona igual. */
function sendModule(res, code, { isCurrent, looseModuleUrl }) {
    const isCacheable = code !== null && isCurrent;
    // Lo lee compressedAssetCache: solo se guarda lo que corresponde a su ?v=
    res.locals.isCurrentAssetVersion = isCacheable;
    res.type('application/javascript');
    res.setHeader('Cache-Control', isCacheable ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.send(code ?? `export * from ${JSON.stringify(looseModuleUrl)};`);
}

/** Carga esbuild la primera vez que hace falta; si no está, lo avisa una vez y devuelve siempre null. */
function createEsbuildLoader(loadEsbuild) {
    let esbuild;
    return function getEsbuild() {
        if (esbuild !== undefined) return esbuild;
        try {
            esbuild = loadEsbuild();
        } catch (error) {
            logger.warn('esbuild no está disponible; los módulos se sirven sueltos', { error: error.message });
            esbuild = null;
        }
        return esbuild;
    };
}

/** Guarda el último resultado de cada entrada y recuerda qué versiones no se pudieron juntar. */
function createBuildCache(bundleModule) {
    const builds = new Map(); // src → { version, code: Promise<string|null> }
    const failedVersions = new Map(); // src → versión

    async function build(src, version) {
        try {
            return await bundleModule(src);
        } catch (error) {
            failedVersions.set(src, version);
            logger.error('No se pudieron juntar los módulos; se sirven sueltos', { src, error: error.message });
            return null;
        }
    }

    function codeOf(src, version) {
        if (builds.get(src)?.version !== version) builds.set(src, { version, code: build(src, version) });
        return builds.get(src).code;
    }

    return { codeOf, hasFailed: (src, version) => failedVersions.get(src) === version };
}

/**
 * @param {Object} assets - Piezas de assetVersioning
 * @param {string} assets.publicDir
 * @param {string[]} assets.entries - Módulos con fichero propio, con su ruta pública
 * @param {(src: string) => string|null} assets.versionOf - Hash de un módulo y de todo lo que importa
 * @param {(file: string) => Promise<string>} assets.readModule - Código con sus referencias versionadas
 * @param {() => Object} assets.loadEsbuild
 * @param {number} [assets.buildTimeoutMs]
 * @returns {{rewritePage: (html: string) => string, bundleUrlOf: (src: string) => string|null,
 *            serve: import("express").RequestHandler}}
 */
function createModuleBundles({ publicDir, entries, versionOf, readModule, loadEsbuild, buildTimeoutMs }) {
    const entryByBundlePath = new Map(entries.map(src => [bundlePathOf(src), src]));
    const getEsbuild = createEsbuildLoader(loadEsbuild);
    const bundleModule = createModuleBundler({
        getEsbuild,
        publicDir,
        readModule,
        ownBundleUrl: bundleUrlOf,
        timeoutMs: buildTimeoutMs
    });
    const { codeOf, hasFailed } = createBuildCache(bundleModule);

    /** Lleva la versión de esbuild: otra versión puede dar otro código con los mismos módulos. */
    function bundleVersionOf(src) {
        const contentVersion = versionOf(src);
        return contentVersion && getEsbuild() ? `${contentVersion}-${getEsbuild().version}` : null;
    }

    function bundleUrlOf(src) {
        const version = entries.includes(src) ? bundleVersionOf(src) : null;
        return version && !hasFailed(src, version) ? `${bundlePathOf(src)}?v=${version}` : null;
    }

    function rewritePage(html) {
        return html.replace(MODULE_SCRIPT_REGEX, (tag, start, src, end) => {
            const url = bundleUrlOf(src);
            if (!url) return tag;
            void codeOf(src, bundleVersionOf(src)); // Se va preparando mientras el navegador lee la página
            return `${start}${url}${end}`;
        });
    }

    async function serve(req, res, next) {
        const src = entryByBundlePath.get(req.path);
        const version = src && bundleVersionOf(src);
        if (!version) return next();
        const looseModuleUrl = `${src}?v=${versionOf(src)}`;
        const code = await codeOf(src, version);
        return sendModule(res, code, { isCurrent: req.query.v === version, looseModuleUrl });
    }

    return { rewritePage, bundleUrlOf, serve };
}

module.exports = { createModuleBundles };
