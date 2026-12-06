'use strict';

/**
 * @fileoverview Etiquetas del <head> que necesitan la URL absoluta y por eso no pueden ir en el HTML
 * estático: canónico, og:url, og:image, twitter:image y hreflang. Solo en las páginas del sitemap
 * (config/seo-pages.js). La llama middlewares/assetVersioning.js al servir cada HTML.
 */

const { SITEMAP_PAGES } = require('../../config/seo-pages');
const { resolvePublicOrigin } = require('./public-origin');

const OG_IMAGE = { path: '/images/og-xiro.jpg', width: 1200, height: 630, type: 'image/jpeg' };
const OG_IMAGE_ALT = 'XiRo!: quiz multijugador en tiempo real';
const PAGES_BY_PATH = new Map(SITEMAP_PAGES.map(page => [page.path, page]));

function escapeAttr(value) {
    return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * @param {string} origin - Origen público
 * @param {{ path: string, alternates?: Object<string, string> }} page - Página del sitemap
 * @returns {string[]} Etiquetas HTML
 */
function buildTags(origin, page) {
    const url = origin + page.path;
    const image = origin + OG_IMAGE.path;
    const alternates = Object.entries(page.alternates || {});
    const hreflang = alternates.map(([lang, path]) => ['link', { rel: 'alternate', hreflang: lang, href: origin + path }]);
    if (alternates.length) hreflang.push(['link', { rel: 'alternate', hreflang: 'x-default', href: origin + alternates[0][1] }]);
    const tags = [
        ['link', { rel: 'canonical', href: url }],
        ...hreflang,
        ['meta', { property: 'og:url', content: url }],
        ['meta', { property: 'og:image', content: image }],
        ['meta', { property: 'og:image:type', content: OG_IMAGE.type }],
        ['meta', { property: 'og:image:width', content: OG_IMAGE.width }],
        ['meta', { property: 'og:image:height', content: OG_IMAGE.height }],
        ['meta', { property: 'og:image:alt', content: OG_IMAGE_ALT }],
        ['meta', { name: 'twitter:image', content: image }]
    ];
    return tags.map(([tag, attrs]) => {
        const rendered = Object.entries(attrs).map(([key, value]) => `${key}="${escapeAttr(value)}"`);
        return `<${tag} ${rendered.join(' ')}>`;
    });
}

/**
 * @param {import('express').Request} req - Petición del HTML
 * @param {string} html - HTML ya preparado para servir
 * @returns {string} El mismo HTML, con las etiquetas antes de </head> si es una página del sitemap
 */
function injectSeoHead(req, html) {
    const page = PAGES_BY_PATH.get(req.path === '/index.html' ? '/' : req.path);
    const headEnd = html.indexOf('</head>');
    if (!page || headEnd === -1) return html;
    const tags = buildTags(resolvePublicOrigin(req), page).map(tag => `    ${tag}\n`).join('');
    return html.slice(0, headEnd) + tags + html.slice(headEnd);
}

module.exports = { injectSeoHead };
