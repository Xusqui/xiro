'use strict';

/**
 * @fileoverview robots.txt y sitemap.xml generados al vuelo.
 * Las URL absolutas salen de services/seo/public-origin.js.
 * GET /robots.txt, GET /sitemap.xml
 */

const express = require('express');
const { SITEMAP_PAGES, ROBOTS_DISALLOW } = require('../config/seo-pages');
const { resolvePublicOrigin } = require('../services/seo/public-origin');

const router = express.Router();

const CACHE_CONTROL = 'public, max-age=3600';

/**
 * @param {string} baseUrl - Origen público
 * @returns {string} Contenido de robots.txt
 */
function buildRobotsTxt(baseUrl) {
    const disallow = ROBOTS_DISALLOW.map(path => `Disallow: ${path}`);
    return ['User-agent: *', 'Allow: /', ...disallow, '', `Sitemap: ${baseUrl}/sitemap.xml`, ''].join('\n');
}

/**
 * @param {string} baseUrl - Origen público
 * @returns {string} Contenido de sitemap.xml
 */
function buildSitemapXml(baseUrl) {
    const entries = SITEMAP_PAGES.map(page => {
        const alternates = Object.entries(page.alternates || {}).map(
            ([lang, path]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${baseUrl}${path}"/>`
        );
        return [
            '  <url>',
            `    <loc>${baseUrl}${page.path}</loc>`,
            ...alternates,
            `    <priority>${page.priority}</priority>`,
            '  </url>'
        ].join('\n');
    });
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        ...entries,
        '</urlset>',
        ''
    ].join('\n');
}

router.get('/robots.txt', (req, res) => {
    res.set('Cache-Control', CACHE_CONTROL).type('text/plain').send(buildRobotsTxt(resolvePublicOrigin(req)));
});

router.get('/sitemap.xml', (req, res) => {
    res.set('Cache-Control', CACHE_CONTROL).type('application/xml').send(buildSitemapXml(resolvePublicOrigin(req)));
});

module.exports = router;
module.exports.buildRobotsTxt = buildRobotsTxt;
module.exports.buildSitemapXml = buildSitemapXml;
