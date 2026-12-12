/**
 * @fileoverview Junta un módulo ES y todo lo que importa en un solo código, con esbuild. Cómo se sirve
 * está en moduleBundles.js.
 *
 * Se ejecuta lo mismo que con los módulos sueltos: mismo orden, un solo estado por módulo y las mismas
 * variables globales. Quedan fuera vendor/ (ya viene minificado) y lo que tiene fichero propio.
 */

const path = require('path');

const REMOTE_URL_REGEX = /^https?:\/\//;
const VENDOR_PREFIX = '/vendor/';
const DEFAULT_TIMEOUT_MS = 10000;

// Solo quita espacios y comentarios. Cambiar los nombres haría ilegibles los errores del navegador, y
// minifySyntax usa sintaxis más moderna que la original («??=»), que un móvil antiguo no entiende
const BUILD_OPTIONS = {
    bundle: true,
    write: false,
    format: 'esm',
    target: 'esnext',
    charset: 'utf8',
    minifyWhitespace: true,
    logLevel: 'silent'
};

// De todo el proceso, no de cada agrupador: esbuild usa un único proceso hijo, y cerrarlo mientras
// otro está juntando módulos deja su promesa sin resolver para siempre
let activeBuilds = 0;

/** Dirección pública de lo que pide un import y su ?v=, que no cuenta para saber si es el mismo módulo. */
function resolveImport({ path: specifier, resolveDir }, publicDir) {
    const [cleanPath, query] = specifier.split('?');
    const file = cleanPath.startsWith('/') ? path.join(publicDir, cleanPath) : path.resolve(resolveDir, cleanPath);
    const url = `/${path.relative(publicDir, file).split(path.sep).join('/')}`;
    return { file, url, versionedUrl: query ? `${url}?${query}` : url };
}

function publicFilesPlugin({ publicDir, readModule, ownBundleUrl }) {
    function onResolve(request) {
        if (REMOTE_URL_REGEX.test(request.path)) return { path: request.path, external: true };
        if (request.kind === 'entry-point') return { path: request.path };
        const { file, url, versionedUrl } = resolveImport(request, publicDir);
        if (url.startsWith('/../')) return { errors: [{ text: `Import fuera de public/: ${request.path}` }] };
        if (url.startsWith(VENDOR_PREFIX)) return { path: versionedUrl, external: true };
        const bundleUrl = request.kind === 'dynamic-import' && ownBundleUrl(url);
        return bundleUrl ? { path: bundleUrl, external: true } : { path: file };
    }

    // «export {}» lo marca como módulo ES. Sin eso, esbuild toma los ficheros UMD por CommonJS, les
    // da un «module» que en el navegador no existe y dejan de crear su variable global.
    async function onLoad({ path: file }) {
        return { contents: `${await readModule(file)}\nexport {};`, loader: 'js', resolveDir: path.dirname(file) };
    }

    return {
        name: 'public-files',
        setup(build) {
            build.onResolve({ filter: /.*/ }, onResolve);
            build.onLoad({ filter: /.*/ }, onLoad);
        }
    };
}

async function runBuild(esbuild, options) {
    activeBuilds += 1;
    try {
        const result = await esbuild.build(options);
        return result.outputFiles[0].text;
    } finally {
        activeBuilds -= 1;
        // Si no se cierra, cada worker tendría ocupada la memoria de un proceso que no hace nada
        if (activeBuilds === 0) await esbuild.stop();
    }
}

function rejectAfter(timeoutMs) {
    let timer;
    const expired = new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`esbuild no ha terminado en ${timeoutMs} ms`)), timeoutMs);
    });
    return { expired, cancel: () => clearTimeout(timer) };
}

/**
 * @param {Object} options
 * @param {() => Object} options.getEsbuild
 * @param {string} options.publicDir
 * @param {(file: string) => Promise<string>} options.readModule - Código de un módulo
 * @param {(url: string) => string|null} options.ownBundleUrl - Fichero propio de un módulo, si lo tiene
 * @param {number} [options.timeoutMs]
 * @returns {(entryUrl: string) => Promise<string>} Código de la entrada con todo lo que importa
 * @throws {Error} Si un módulo no existe o no es válido, o si esbuild tarda demasiado
 */
function createModuleBundler({ getEsbuild, publicDir, readModule, ownBundleUrl, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    const plugins = [publicFilesPlugin({ publicDir, readModule, ownBundleUrl })];

    return async function bundleModule(entryUrl) {
        const entryPoints = [path.join(publicDir, entryUrl)];
        const { expired, cancel } = rejectAfter(timeoutMs);
        try {
            const build = runBuild(getEsbuild(), { ...BUILD_OPTIONS, entryPoints, absWorkingDir: publicDir, plugins });
            return await Promise.race([build, expired]);
        } finally {
            cancel();
        }
    };
}

module.exports = { createModuleBundler };
