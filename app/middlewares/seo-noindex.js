'use strict';

/**
 * @fileoverview Añade `X-Robots-Tag: noindex, nofollow` a las páginas que no deben aparecer
 * en buscadores (lista en config/seo-pages.js). Va antes de express.static.
 */

const { NOINDEX_PATTERNS } = require('../config/seo-pages');

/**
 * @param {string} path - Ruta de la petición
 * @returns {boolean} true si la página no debe indexarse
 */
function isNoindexPath(path) {
    return NOINDEX_PATTERNS.some(pattern => pattern.test(path));
}

function seoNoindex(req, res, next) {
    if (isNoindexPath(req.path)) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
}

module.exports = { seoNoindex, isNoindexPath };
