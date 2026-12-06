'use strict';

/**
 * @fileoverview robots.txt y sitemap.xml generados al vuelo.
 * Las URL absolutas usan la «URL pública del servidor» (PUBLIC_BASE_URL, Configuración → Licencia);
 * si está vacía, el dominio desde el que se pide, igual que los enlaces de los correos.
 * GET /robots.txt, GET /sitemap.xml
 */

const express = require('express');
const runtimeConfig = require('../config/runtime-config');
const { SITEMAP_PAGES, ROBOTS_DISALLOW } = require('../config/seo-pages');

const router = express.Router();

const CACHE_CONTROL = 'public, max-age=3600';
const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/i;

/**
 * @param {string} value - URL candidata
 * @returns {string|null} Su origen (sin barra final) o null si no es http(s)
 */
function toOrigin(value) {
    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) ? url.origin : null;
    } catch (_error) {
        return null;
    }
}

/**
 * @param {import('express').Request} req - Petición
 * @returns {string} Origen público, p. ej. https://xiro.pro
 */
function resolveBaseUrl(req) {
    const configured = toOrigin(String(runtimeConfig.get('PUBLIC_BASE_URL') || '').trim());
    if (configured) return configured;
    const host = String(req.get('host') || '');
    const protocol = req.protocol === 'https' ? 'https' : 'http';
    return HOST_PATTERN.test(host) ? `${protocol}://${host.toLowerCase()}` : 'https://xiro.pro';
}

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
    res.set('Cache-Control', CACHE_CONTROL).type('text/plain').send(buildRobotsTxt(resolveBaseUrl(req)));
});

router.get('/sitemap.xml', (req, res) => {
    res.set('Cache-Control', CACHE_CONTROL).type('application/xml').send(buildSitemapXml(resolveBaseUrl(req)));
});

module.exports = router;
module.exports.buildRobotsTxt = buildRobotsTxt;
module.exports.buildSitemapXml = buildSitemapXml;
module.exports.resolveBaseUrl = resolveBaseUrl;
