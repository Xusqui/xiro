/**
 * @fileoverview Referencias a SVG que no van en atributos src/href, para que
 * assetVersioning.js también las versione: literales con ruta absoluta en .js
 * (p. ej. fetch('/images/hojas3.svg')) y url() en .css. Si el literal ya trae
 * un ?v= escrito a mano, se sustituye por el hash del contenido.
 */

// Solo rutas absolutas locales: un literal relativo se resolvería contra la página, no contra el .js.
// Se excluyen $ { } % para no tocar plantillas (`/images/flags/${code}.svg`) ni rutas codificadas.
const JS_SVG_LITERAL_REGEX = /(['"`])(\/(?!\/)[^'"`\s()${}%]+\.svg)(?:\?v=[a-zA-Z0-9_-]+)?\1/g;
const CSS_SVG_URL_REGEX = /url\(\s*(['"]?)(?!https?:|data:|\/\/)([^'"()\s${}%]+\.svg)(?:\?v=[a-zA-Z0-9_-]+)?\1\s*\)/g;

function regexFor(filePath) {
    return filePath.endsWith('.css') ? CSS_SVG_URL_REGEX : JS_SVG_LITERAL_REGEX;
}

/**
 * Rutas de SVG referenciadas por un .js (literales absolutos) o un .css (url()).
 * @param {string} content - Contenido del fichero
 * @param {string} filePath - Ruta del fichero; su extensión decide qué se busca
 * @returns {string[]} Rutas tal como aparecen, sin el ?v=
 */
function svgRefs(content, filePath) {
    return [...content.matchAll(regexFor(filePath))].map(match => match[2]);
}

/**
 * Añade ?v=<hash> a cada SVG referenciado (sustituye el ?v= previo, si lo hay).
 * @param {string} content - Contenido del fichero
 * @param {string} filePath - Ruta del fichero; su extensión decide qué se busca
 * @param {(assetPath: string) => (string|null)} hashFor - Hash de una ruta, o null si no existe
 * @returns {string} Contenido con las referencias versionadas; las que no existen quedan igual
 */
function versionSvgRefs(content, filePath, hashFor) {
    return content.replace(regexFor(filePath), (match, quote, assetPath) => {
        const hash = hashFor(assetPath);
        if (!hash) return match;
        const ref = `${quote}${assetPath}?v=${hash}${quote}`;
        return filePath.endsWith('.css') ? `url(${ref})` : ref;
    });
}

module.exports = { svgRefs, versionSvgRefs };
