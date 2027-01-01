/**
 * @fileoverview Versiona automáticamente los assets (.js, .css, .svg) referenciados en
 * HTML y en imports ES6 de JS, añadiendo ?v=<hash-del-contenido>. Sustituye a
 * scripts/update-assets-version.js: no requiere ejecutar nada, el hash se recalcula
 * solo cuando el fichero referenciado cambia (detectado por mtime).
 *
 * En los .js el hash cubre también todo lo que el módulo importa (directa o
 * indirectamente): ver getModuleVersion(). Los SVG que un .js nombra en un
 * literal (fetch) o un .css en url() también se versionan y cuentan como
 * dependencias de ese fichero: ver svgAssetRefs.js.
 *
 * IMPORTANTE: en los HTML solo se versionan referencias a assets EXTERNOS
 * (src="...js", href="...css"/"...svg"). El contenido de bloques <script
 * type="module"> INLINE nunca se toca, porque algunas páginas (p. ej.
 * xiro-results-viewer.html) fijan esos scripts inline en el CSP mediante un hash
 * sha256 calculado sobre el fichero fuente sin modificar. Si se reescribiera
 * el "import ... from" dentro de ese bloque (añadiendo ?v=hash), el contenido
 * servido dejaría de coincidir con el hash del CSP y el navegador bloquearía
 * el script silenciosamente (sin excepción JS visible), rompiendo cualquier
 * lógica que dependa de él.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { svgRefs, versionSvgRefs } = require('./svgAssetRefs');
const { injectModulePreloads, staticImportPaths } = require('./modulePreload');
const { createScriptBundles, isStrictScript } = require('./scriptBundles');
const { createI18nBundles } = require('./i18nBundles');
const { createModuleBundles } = require('./moduleBundles');
const { currentEdition, editionFileFor } = require('./logoEdition');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Módulos que se sirven en un solo fichero: las dos páginas de la partida y lo que cargan bajo demanda.
// Un módulo compartido por dos de ellos se ejecuta dos veces: no puede guardar estado.
const MODULE_BUNDLE_ENTRIES = [
    '/js/player/player-main.js',
    '/js/presenter/presenter-main.js',
    '/js/audio/music-engine.js',
    '/js/presenter/podium3d/podium3d-runtime.js'
];

const JS_REGEX = /src="(?!https?:\/\/)([^"]+\.js)(?:\?v=[a-zA-Z0-9_-]+)?"/g;
const CSS_REGEX = /href="(?!https?:\/\/)([^"]+\.css)(?:\?v=[a-zA-Z0-9_-]+)?"/g;
const SVG_REGEX = /(src|href)="(?!https?:\/\/)([^"]+\.svg)(?:\?v=[a-zA-Z0-9_-]+)?"/g;
const JS_IMPORT_REGEX = /(from\s+|import\s+|import\s*\(\s*)(['"])(?!https?:\/\/)([^'"]+\.js)(?:\?v=[a-zA-Z0-9_-]+)?\2/g;
// Mismo patrón sin /g: ¿el fichero importa o reexporta (export … from) algún módulo local?
const HAS_JS_IMPORT_REGEX = new RegExp(JS_IMPORT_REGEX.source);

// Recalcular el árbol de un módulo en cada petición sería caro (el presentador
// importa ~40 módulos); dentro de una misma carga de página basta con uno.
const MODULE_VERSION_TTL_MS = 1000;

const fileInfoCache = new Map(); // abs → { mtimeMs, hash, imports }
const moduleVersionCache = new Map(); // abs → { hash, at, edition }

// i18n-core.js pide los diccionarios JSON con ?v=CONFIG.version; esas URLs no
// pasan por aquí, así que se sustituye CONFIG.version por un hash de todos los
// JSON y ese hash entra también en el ?v= de i18n-core.js.
const I18N_DIR = path.join(PUBLIC_DIR, 'js', 'i18n');
const I18N_CORE = path.join(I18N_DIR, 'i18n-core.js');
const I18N_VERSION_REGEX = /(version:\s*)(['"])[^'"]*\2/;

// Se recalcula en caliente (como mucho una vez por segundo; solo relee los JSON cuya fecha cambió).
// Antes se fijaba al arrancar cada proceso: con varios workers de PM2, uno generaba el HTML con el
// ?v= nuevo de i18n-core.js y otro servía ese mismo URL con la versión vieja dentro, y el navegador
// lo guardaba un año (immutable). Ver también cacheControlFor().
const I18N_HASH_TTL_MS = 1000;
let i18nJsonCache = null; // { hash, at }
// Cambiarlo cambia una vez la URL de i18n-core.js en todos los navegadores. Se subió a 2 para que
// descarten las copias «URL nueva, contenido viejo» que dejó el hash fijado por proceso.
const I18N_URL_GENERATION = 2;

function sha1(data) {
    return crypto.createHash('sha1').update(data).digest('hex').slice(0, 10);
}

/** Hash de todos los JSON de i18n, o null si no hay ninguno legible. */
function computeI18nJsonHash() {
    try {
        const files = fs
            .readdirSync(I18N_DIR, { recursive: true })
            .filter(file => file.endsWith('.json'))
            .sort();
        const parts = files.map(file => `${file}:${getFileInfo(path.join(I18N_DIR, file))?.hash ?? ''}`);
        return files.length ? sha1(parts.join('\n')) : null;
    } catch {
        return null;
    }
}

function getI18nJsonHash() {
    if (!i18nJsonCache || Date.now() - i18nJsonCache.at >= I18N_HASH_TTL_MS) {
        i18nJsonCache = { hash: computeI18nJsonHash(), at: Date.now() };
    }
    return i18nJsonCache.hash;
}

// Dependencias de un .js (imports y SVG en literales) o de un .css (SVG en url()).
function parseDeps(content, absPath) {
    const baseDir = path.dirname(absPath);
    const imports = absPath.endsWith('.js') ? [...content.matchAll(JS_IMPORT_REGEX)].map(match => match[3]) : [];
    return [...imports, ...svgRefs(content, absPath)]
        .map(assetPath => resolveAssetAbsPath(baseDir, assetPath))
        .filter(Boolean);
}

function getFileInfo(requestedPath) {
    const absPath = editionFileFor(requestedPath);
    try {
        const stat = fs.statSync(absPath);
        const cached = fileInfoCache.get(absPath);
        if (cached && cached.mtimeMs === stat.mtimeMs) {
            return cached;
        }
        const buffer = fs.readFileSync(absPath);
        const text = /\.(js|css)$/.test(absPath) ? buffer.toString('utf8') : '';
        const info = {
            mtimeMs: stat.mtimeMs,
            hash: sha1(buffer),
            imports: parseDeps(text, absPath),
            isStrict: isStrictScript(text)
        };
        fileInfoCache.set(absPath, info);
        return info;
    } catch {
        return null;
    }
}

// Versión de un módulo JS: hash de su contenido y del de todo lo que importa.
// Si dependiera solo de su propio contenido, un módulo sin cambios conservaría
// su URL (servida immutable) y seguiría apuntando a la versión antigua de sus
// dependencias, mientras los módulos modificados apuntan a la nueva: el navegador
// cargaría dos copias del mismo módulo, cada una con su propio estado.
// Se recorre el conjunto de ficheros alcanzables, así que los ciclos no son problema.
function getModuleVersion(absPath) {
    // Con otra edición del logo cambia el contenido servido: la versión de antes lo guardaría un año
    const edition = currentEdition();
    const cached = moduleVersionCache.get(absPath);
    if (cached && cached.edition === edition && Date.now() - cached.at < MODULE_VERSION_TTL_MS) {
        return cached.hash;
    }
    const seen = new Map();
    const pending = [absPath];
    while (pending.length) {
        const current = pending.pop();
        if (seen.has(current)) continue;
        const info = getFileInfo(current);
        if (!info) {
            if (current === absPath) return null;
            continue;
        }
        seen.set(current, info.hash);
        pending.push(...info.imports);
    }
    const digest = [...seen.entries()]
        .map(([file, hash]) => `${path.relative(PUBLIC_DIR, file)}:${hash}`)
        .sort()
        .join('\n');
    const hash = sha1(digest);
    moduleVersionCache.set(absPath, { hash, at: Date.now(), edition });
    return hash;
}

function resolveAssetAbsPath(baseDir, assetPath) {
    const cleanPath = decodeURIComponent(assetPath.split('?')[0]);
    const abs = cleanPath.startsWith('/') ? path.join(PUBLIC_DIR, cleanPath) : path.resolve(baseDir, cleanPath);

    if (abs !== PUBLIC_DIR && !abs.startsWith(PUBLIC_DIR + path.sep)) {
        return null; // fuera de public/, posible path traversal
    }
    return abs;
}

function hashFor(assetPath, baseDir) {
    const abs = resolveAssetAbsPath(baseDir, assetPath);
    if (!abs) return null;
    if (!/\.(js|css)$/.test(abs)) return getFileInfo(abs)?.hash ?? null;
    const hash = getModuleVersion(abs);
    return hash && abs === I18N_CORE ? sha1(`${hash}:${getI18nJsonHash()}:${I18N_URL_GENERATION}`) : hash;
}

// Versiona referencias a assets externos: src="...js", href="...css", src/href="...svg".
// Se usa tanto para HTML como para JS (por si un .js referencia un .svg, etc.), pero
// NUNCA para el "import ... from" de un módulo, que se trata aparte.
function versionExternalRefs(content, baseDir) {
    return content
        .replace(JS_REGEX, (match, assetPath) => {
            const hash = hashFor(assetPath, baseDir);
            return hash ? `src="${assetPath}?v=${hash}"` : match;
        })
        .replace(CSS_REGEX, (match, assetPath) => {
            const hash = hashFor(assetPath, baseDir);
            return hash ? `href="${assetPath}?v=${hash}"` : match;
        })
        .replace(SVG_REGEX, (match, attr, assetPath) => {
            const hash = hashFor(assetPath, baseDir);
            return hash ? `${attr}="${assetPath}?v=${hash}"` : match;
        });
}

const INLINE_SCRIPT_REGEX = /<script(?![^>]*\bsrc\b)[^>]*>[\s\S]*?<\/script>/gi;

// Igual que versionExternalRefs, pero para HTML: preserva intacto el contenido
// de los bloques <script> inline (sin src). Ese contenido es JS, no HTML, y
// puede incluir literales como src="foo.svg" dentro de plantillas de cadena
// que no son atributos reales. Si se reescribieran, el SHA-256 servido dejaría
// de coincidir con el hash fijado en el CSP (middlewares/security.js) y el
// navegador bloquearía el script inline sin excepción JS visible.
function versionHtmlExternalRefs(content, baseDir) {
    let result = '';
    let lastIndex = 0;
    let match;
    INLINE_SCRIPT_REGEX.lastIndex = 0;
    while ((match = INLINE_SCRIPT_REGEX.exec(content))) {
        result += versionExternalRefs(content.slice(lastIndex, match.index), baseDir);
        result += match[0];
        lastIndex = INLINE_SCRIPT_REGEX.lastIndex;
    }
    result += versionExternalRefs(content.slice(lastIndex), baseDir);
    return result;
}

// Versiona imports ES6 ("import ... from '/x.js'"). Solo se invoca sobre ficheros
// .js reales servidos como archivo (nunca sobre HTML), para no tocar el contenido
// de <script type="module"> inline protegidos por hash en el CSP.
function versionJsImports(content, baseDir) {
    return content.replace(JS_IMPORT_REGEX, (match, prefix, quote, assetPath) => {
        const hash = hashFor(assetPath, baseDir);
        return hash ? `${prefix}${quote}${assetPath}?v=${hash}${quote}` : match;
    });
}

/** Ficheros que un módulo importa de forma estática; se relee solo cuando cambia. */
function staticImportsOf(absPath) {
    const info = getFileInfo(absPath);
    if (!info) return [];
    if (!info.staticImports) {
        const baseDir = path.dirname(absPath);
        info.staticImports = staticImportPaths(fs.readFileSync(absPath, 'utf8'))
            .map(assetPath => resolveAssetAbsPath(baseDir, assetPath))
            .filter(Boolean);
    }
    return info.staticImports;
}

function versionedUrlFor(absPath) {
    const hash = hashFor(absPath.slice(PUBLIC_DIR.length), PUBLIC_DIR);
    return hash && `${absPath.slice(PUBLIC_DIR.length).split(path.sep).join('/')}?v=${hash}`;
}

/** Código de un .js tal como se sirve suelto, con sus referencias versionadas. */
async function readVersionedScript(absFile) {
    const code = await fs.promises.readFile(absFile, 'utf8');
    return versionFile('js', absFile, code) ?? code;
}

const scriptBundles = createScriptBundles({
    publicDir: PUBLIC_DIR,
    describeScript(src) {
        const file = resolveAssetAbsPath(PUBLIC_DIR, src);
        const info = file && getFileInfo(file);
        return { exists: Boolean(info), isStrict: Boolean(info?.isStrict) };
    },
    versionOf: srcs => sha1(srcs.map(src => `${src}:${hashFor(src, PUBLIC_DIR)}`).join('\n')),
    readScript: src => readVersionedScript(resolveAssetAbsPath(PUBLIC_DIR, src))
});

const moduleBundles = createModuleBundles({
    publicDir: PUBLIC_DIR,
    entries: MODULE_BUNDLE_ENTRIES,
    versionOf: src => hashFor(src, PUBLIC_DIR),
    readModule: readVersionedScript,
    loadEsbuild: () => require('esbuild')
});

const i18nBundles = createI18nBundles({ i18nDir: I18N_DIR, getVersion: getI18nJsonHash });

function versionHtml(content, absFile) {
    const baseDir = path.dirname(absFile);
    const bundledPage = moduleBundles.rewritePage(scriptBundles.rewritePage(content, absFile));
    return injectModulePreloads(versionHtmlExternalRefs(bundledPage, baseDir), {
        resolveEntry: src => resolveAssetAbsPath(baseDir, src),
        staticImportsOf,
        urlFor: versionedUrlFor
    });
}

const CONTENT_TYPES = { html: 'html', js: 'application/javascript', css: 'css' };

// Contenido versionado de un .html/.js/.css, o null si no hay nada que reescribir.
function versionFile(kind, absFile, content) {
    const baseDir = path.dirname(absFile);
    const hashFromHere = assetPath => hashFor(assetPath, baseDir);
    if (kind === 'html') return versionHtml(content, absFile);
    if (kind === 'css') return svgRefs(content, absFile).length ? versionSvgRefs(content, absFile, hashFromHere) : null;

    const isI18nCore = absFile === I18N_CORE;
    if (!isI18nCore && !HAS_JS_IMPORT_REGEX.test(content) && !svgRefs(content, absFile).length) {
        return null; // script sin imports locales ni SVG: static lo sirve tal cual
    }
    if (isI18nCore) {
        const jsonHash = getI18nJsonHash();
        if (jsonHash) content = content.replace(I18N_VERSION_REGEX, `$1$2${jsonHash}$2`);
    }
    // Solo los ficheros .js externos versionan sus "import ... from"; el
    // contenido de scripts inline en HTML (fijados por hash CSP) no se toca.
    const versioned = versionJsImports(versionExternalRefs(content, baseDir), baseDir);
    return versionSvgRefs(versioned, absFile, hashFromHere);
}

/**
 * immutable solo si el ?v= pedido es el del contenido que se sirve. Si no coincide (otro worker
 * acaba de ver un cambio, o el HTML es de antes), se sirve sin caché larga: así nunca se guarda
 * un año una URL con un contenido que no le corresponde.
 * @param {string} kind 'html' | 'js' | 'css'
 * @param {import("express").Request} req
 * @param {string} absFile
 * @returns {string} Valor de Cache-Control
 */
function cacheControlFor(kind, req, absFile) {
    if (kind === 'html') return 'no-cache';
    const requested = req.query && req.query.v;
    if (requested && !isCurrentVersion(req, absFile)) return 'no-cache';
    return 'public, max-age=31536000, immutable';
}

function isCurrentVersion(req, absFile) {
    const requested = req.query && req.query.v;
    const own = hashFor('/' + path.relative(PUBLIC_DIR, absFile).split(path.sep).join('/'), PUBLIC_DIR);
    return Boolean(requested) && requested === own;
}

/**
 * Sirve HTML, JS y CSS con las referencias a assets versionadas por contenido (ver @fileoverview). Solo actúa en GET y HEAD.
 * @param {import("express").Request} req - Petición
 * @param {import("express").Response} res - Respuesta
 * @param {import("express").NextFunction} next - Siguiente middleware
 * @returns {void}
 */
function assetVersioningMiddleware(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
    }

    if (req.path.startsWith('/js/bundles/modules/')) {
        return moduleBundles.serve(req, res, next);
    }
    if (req.path.startsWith('/js/bundles/')) {
        return scriptBundles.serve(req, res, next);
    }
    if (req.path.startsWith('/js/i18n/bundles/')) {
        return i18nBundles.serve(req, res, next);
    }

    const reqPath = req.path === '/' ? '/index.html' : req.path;
    const kind = path.extname(reqPath).slice(1);
    if (!CONTENT_TYPES[kind]) {
        return next();
    }

    const absFile = path.join(PUBLIC_DIR, decodeURIComponent(reqPath));
    if (absFile !== PUBLIC_DIR && !absFile.startsWith(PUBLIC_DIR + path.sep)) {
        return next();
    }

    fs.readFile(absFile, 'utf8', (err, content) => {
        // No existe / no legible, o nada que reescribir: static lo sirve (o devuelve 404)
        const versioned = err ? null : versionFile(kind, absFile, content);
        // Lo lee compressedAssetCache: solo se guarda lo que corresponde a su ?v=
        res.locals.isCurrentAssetVersion = !err && kind !== 'html' && isCurrentVersion(req, absFile);
        if (versioned === null) {
            return next();
        }
        res.type(CONTENT_TYPES[kind]);
        res.setHeader('Cache-Control', cacheControlFor(kind, req, absFile));
        res.send(versioned);
    });
}

module.exports = assetVersioningMiddleware;

/** Hash actual de un asset ("/images/logo.svg"), o null si no existe. Lo usa logoEdition.js. */
module.exports.versionOf = assetPath => hashFor(assetPath, PUBLIC_DIR);
