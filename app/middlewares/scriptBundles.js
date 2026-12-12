/**
 * @fileoverview Junta en un solo fichero los scripts clásicos seguidos de las páginas grandes. Cada
 * petición de más es cola: en la LAN (HTTP/1.1) el navegador solo abre 6 a la vez. El HTML del disco
 * sigue con sus scripts sueltos; el lote se compone al servirlo, con los ficheros en el mismo orden.
 *
 * tv.html e index.html quedan fuera: en webOS 3.5 un solo token no soportado apagaría el lote entero.
 */

const fs = require('fs/promises');
const path = require('path');

const BUNDLED_PAGES = new Set(['admin', 'presentador', 'jugador', 'standalone']);
const BUNDLE_URL_REGEX = /^\/js\/bundles\/([a-z]+)-(\d{1,2})\.js$/;
const PLAIN_SCRIPT_REGEX = /<script( defer)? src="(?!https?:\/\/)([^"?]+\.js)(?:\?[^"]*)?"><\/script>/g;
const ONLY_BLANKS_OR_COMMENTS_REGEX = /^(?:\s|<!--[\s\S]*?-->)*$/;
const STRICT_FILE_REGEX = /^(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*(['"])use strict\1/;

/**
 * @param {string} source - Código de un script clásico
 * @returns {boolean} true si el fichero entero va en modo estricto
 */
function isStrictScript(source) {
    return STRICT_FILE_REGEX.test(source);
}

function plainScripts(html, describeScript) {
    return [...html.matchAll(PLAIN_SCRIPT_REGEX)].map(match => ({
        start: match.index,
        end: match.index + match[0].length,
        defer: match[1] || '',
        src: match[2],
        ...describeScript(match[2])
    }));
}

/** Solo se juntan si nada cambia: mismo modo de carga, mismo modo estricto y nada entre medias. */
function canFollow(previous, script, html) {
    return (
        previous.exists &&
        script.exists &&
        previous.defer === script.defer &&
        previous.isStrict === script.isStrict &&
        ONLY_BLANKS_OR_COMMENTS_REGEX.test(html.slice(previous.end, script.start))
    );
}

function scriptRuns(html, describeScript) {
    const runs = [];
    for (const script of plainScripts(html, describeScript)) {
        const currentRun = runs.at(-1);
        if (currentRun && canFollow(currentRun.at(-1), script, html)) currentRun.push(script);
        else runs.push([script]);
    }
    return runs.filter(run => run.length > 1);
}

/** El «;» evita que un fichero sin punto y coma final se pegue al siguiente. */
function joinScripts(files, isStrict) {
    const body = files.map(({ src, code }) => `/* ${src.replace(/^\.?\//, '')} */\n${code}\n;`).join('\n');
    return isStrict ? `'use strict';\n${body}` : `;\n${body}`;
}

/**
 * @param {Object} assets - Piezas de assetVersioning
 * @param {string} assets.publicDir
 * @param {(src: string) => {exists: boolean, isStrict: boolean}} assets.describeScript
 * @param {(srcs: string[]) => string} assets.versionOf - Hash del contenido de todos los ficheros
 * @param {(src: string) => Promise<string>} assets.readScript - Código con sus imports versionados
 * @returns {{rewritePage: (html: string, pageFile: string) => string, serve: import("express").RequestHandler}}
 */
function createScriptBundles({ publicDir, describeScript, versionOf, readScript }) {
    const srcsOf = run => run.map(script => script.src);

    function rewritePage(html, pageFile) {
        const page = path.basename(pageFile, '.html');
        if (!BUNDLED_PAGES.has(page) || path.dirname(pageFile) !== publicDir) return html;
        let rewritten = '';
        let copiedUntil = 0;
        scriptRuns(html, describeScript).forEach((run, index) => {
            const url = `/js/bundles/${page}-${index}.js?v=${versionOf(srcsOf(run))}`;
            rewritten += `${html.slice(copiedUntil, run[0].start)}<script${run[0].defer} src="${url}"></script>`;
            copiedUntil = run.at(-1).end;
        });
        return rewritten + html.slice(copiedUntil);
    }

    async function findRun(requestPath) {
        const [, page, index] = BUNDLE_URL_REGEX.exec(requestPath) || [];
        if (!BUNDLED_PAGES.has(page)) return null;
        const html = await fs.readFile(path.join(publicDir, `${page}.html`), 'utf8');
        return scriptRuns(html, describeScript)[Number(index)] || null;
    }

    async function sendRun(run, req, res) {
        const srcs = srcsOf(run);
        const files = await Promise.all(srcs.map(async src => ({ src, code: await readScript(src) })));
        const isCurrent = req.query.v === versionOf(srcs);
        // Lo lee compressedAssetCache: solo se guarda lo que corresponde a su ?v=
        res.locals.isCurrentAssetVersion = isCurrent;
        res.type('application/javascript');
        res.setHeader('Cache-Control', isCurrent ? 'public, max-age=31536000, immutable' : 'no-cache');
        res.send(joinScripts(files, run[0].isStrict));
    }

    async function serve(req, res, next) {
        try {
            const run = await findRun(req.path);
            if (!run) return next();
            await sendRun(run, req, res);
        } catch (error) {
            next(error);
        }
    }

    return { rewritePage, serve };
}

module.exports = { createScriptBundles, isStrictScript };
