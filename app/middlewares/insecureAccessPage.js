/**
 * @fileoverview Página del aviso de conexión no segura. Es autónoma (estilos e imágenes dentro, sin scripts): por
 * http:// el navegador no puede cargar ningún otro fichero del servidor.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { escapeHtml, readImageAsDataUri } = require('../services/pdf-html');
const NOTICES = require('./insecureAccessTexts');

const IMAGES_DIR = path.join(__dirname, '../public/images');
const STYLES = fs.readFileSync(path.join(__dirname, 'insecureAccessPage.css'), 'utf8');
const PAGE_LANGUAGES = NOTICES.map(notice => notice.lang);

const LOGO = readImageAsDataUri(path.join(IMAGES_DIR, 'logo.svg'));
const MASCOT = readImageAsDataUri(path.join(IMAGES_DIR, 'chamaleon/pointing.svg'));

function renderPadlock(shacklePath) {
    return `<svg class="padlock" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
        stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
        ><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="${shacklePath}"/></svg>`;
}

const OPEN_PADLOCK = renderPadlock('M8 11V7a4 4 0 0 1 7.7-1.5');
const CLOSED_PADLOCK = renderPadlock('M8 11V7a4 4 0 0 1 8 0v4');

/** Dirección escapada que, si no cabe, se parte por sus separadores y no por la mitad de una palabra. */
function renderAddress(address) {
    return escapeHtml(address).replace(/\/\/|[.:-](?!\/)/g, '$&<wbr>');
}

function renderSecureLink({ secureUrl, secureAddress }) {
    if (!secureUrl) return '';
    return `<a class="address address-secure" href="${escapeHtml(secureUrl)}">${CLOSED_PADLOCK}
        <span>${renderAddress(secureAddress)}</span></a>`;
}

function renderCard({ lang, name, title, body }) {
    return `<article class="card" lang="${lang}"><h2>${name}</h2>
        <p class="card-title">${title}</p><p>${body}</p></article>`;
}

/**
 * Página completa del aviso, con una tarjeta por idioma.
 * @param {Object} options
 * @param {string} options.language - Idioma de la primera tarjeta, uno de PAGE_LANGUAGES
 * @param {string} options.insecureAddress - Dirección que ha escrito la persona
 * @param {string|null} options.secureAddress - Dominio configurado con https://, si lo hay
 * @param {string|null} options.secureUrl - La misma página en ese dominio
 * @returns {string} HTML
 */
function renderInsecureAccessPage({ language, insecureAddress, secureAddress, secureUrl }) {
    const mainNotice = NOTICES.find(notice => notice.lang === language);
    const orderedNotices = [mainNotice, ...NOTICES.filter(notice => notice !== mainNotice)];

    return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="icon" href="data:,">
<title>${mainNotice.title} · XiRo!</title>
<style>${STYLES}</style>
</head>
<body>
<main>
<h1><img src="${LOGO}" alt="XiRo!" width="206" height="90"></h1>
<div class="signpost">
<img class="mascot" src="${MASCOT}" alt="" width="220" height="220">
<div class="addresses">
<p class="address address-insecure">${OPEN_PADLOCK} <s>${renderAddress(insecureAddress)}</s></p>
${renderSecureLink({ secureUrl, secureAddress })}
</div>
</div>
<div class="cards">
${orderedNotices.map(renderCard).join('\n')}
</div>
</main>
</body>
</html>`;
}

module.exports = { PAGE_LANGUAGES, renderInsecureAccessPage };
