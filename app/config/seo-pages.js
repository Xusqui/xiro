'use strict';

/**
 * @fileoverview Qué páginas de public/ deben indexar los buscadores y cuáles no.
 * Lo usan routes/seo.routes.js (sitemap.xml, robots.txt) y middlewares/seo-noindex.js.
 * Al añadir una página pública nueva: si es contenido para leer, va en SITEMAP_PAGES;
 * si es una pantalla de juego o del panel, su ruta debe caer en NOINDEX_PATTERNS.
 */

/** Páginas legales: [nombre en español, nombre en inglés]. */
const LEGAL_PAIRS = [
    ['privacidad', 'privacy'],
    ['terminos', 'terms'],
    ['cookies', 'cookies'],
    ['aviso-legal', 'legal-notice'],
    ['accesibilidad', 'accessibility'],
    ['reembolsos', 'refunds']
];

function legalEntries() {
    return LEGAL_PAIRS.flatMap(([es, en]) => {
        const alternates = { es: `/legal/${es}.html`, en: `/legal/en/${en}.html` };
        return [
            { path: alternates.es, priority: '0.3', alternates },
            { path: alternates.en, priority: '0.3', alternates }
        ];
    });
}

/**
 * Páginas del sitemap. `alternates` enlaza la misma página en otros idiomas (hreflang).
 * @type {ReadonlyArray<{ path: string, priority: string, alternates?: Object<string, string> }>}
 */
const SITEMAP_PAGES = Object.freeze([
    { path: '/', priority: '1.0' },
    { path: '/about.html', priority: '0.8' },
    { path: '/manual-jugador.html', priority: '0.7' },
    { path: '/manual-presentador.html', priority: '0.7' },
    { path: '/manual-admin.html', priority: '0.6' },
    { path: '/contact.html', priority: '0.5' },
    { path: '/credits.html', priority: '0.3' },
    ...legalEntries()
]);

/**
 * Rutas que nunca deben salir en Google: pantallas de juego, panel, utilidades y errores.
 * Se marcan con la cabecera X-Robots-Tag (no con Disallow) para que el buscador pueda leerla.
 */
const NOINDEX_PATTERNS = Object.freeze([
    /^\/(admin|presentador|jugador|tv|standalone|health|instrucciones)\.html$/,
    /^\/(account-deleted|fireworks-preview|ppt-redirect|xiro-results-viewer)\.html$/,
    /^\/juego-[\w-]+\.html$/,
    /^\/(error|autorun|ppt-addin|uploads)\//
]);

/** Rutas que no tiene sentido rastrear (respuestas JSON, sockets). */
const ROBOTS_DISALLOW = Object.freeze(['/api/', '/socket.io/']);

module.exports = { SITEMAP_PAGES, NOINDEX_PATTERNS, ROBOTS_DISALLOW };
