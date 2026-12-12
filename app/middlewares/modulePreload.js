/**
 * @fileoverview Anuncia en el <head> (modulepreload) todos los módulos que importa una página.
 * Sin esto el navegador descubre los imports nivel a nivel: en un móvil con red lenta, cada
 * nivel cuesta una ida y vuelta entera. Solo cuenta los imports estáticos: lo que se carga
 * con import() (podio 3D, música) sigue bajando cuando hace falta.
 */

const MODULE_ENTRY_REGEX = /<script type="module" src="(?!https?:\/\/)([^"?]+\.js)(?:\?[^"]*)?"/g;
const STATIC_IMPORT_REGEX = /\b(?:from|import)\s+(['"])(?!https?:\/\/)([^'"?]+\.js)(?:\?[^'"]*)?\1/g;

/**
 * @param {string} source - Código de un módulo
 * @returns {string[]} Rutas que importa de forma estática, tal como están escritas
 */
function staticImportPaths(source) {
    return [...source.matchAll(STATIC_IMPORT_REGEX)].map(match => match[2]);
}

/** Recorre el árbol por niveles; los ciclos no son problema porque cada fichero entra una vez. */
function collectModules(entryFiles, staticImportsOf) {
    const modules = new Set(entryFiles);
    for (const file of modules) {
        staticImportsOf(file).forEach(imported => modules.add(imported));
    }
    return [...modules];
}

/**
 * @param {string} html - Página ya versionada
 * @param {Object} graph
 * @param {(src: string) => string|null} graph.resolveEntry - Ruta de un src a fichero
 * @param {(file: string) => string[]} graph.staticImportsOf - Ficheros que importa un fichero
 * @param {(file: string) => string|null} graph.urlFor - URL versionada, la misma que pide el import
 * @returns {string} La página con las precargas antes de </head>; igual si no usa módulos
 */
function injectModulePreloads(html, { resolveEntry, staticImportsOf, urlFor }) {
    const entryFiles = [...html.matchAll(MODULE_ENTRY_REGEX)].map(match => resolveEntry(match[1])).filter(Boolean);
    const links = collectModules(entryFiles, staticImportsOf)
        .map(urlFor)
        .filter(Boolean)
        .map(url => `<link rel="modulepreload" fetchpriority="low" href="${url}">`);
    return links.length ? html.replace('</head>', () => `${links.join('\n')}\n</head>`) : html;
}

module.exports = { injectModulePreloads, staticImportPaths };
