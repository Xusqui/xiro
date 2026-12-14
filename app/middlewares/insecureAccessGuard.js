/**
 * @fileoverview Aviso para quien abre XiRo! por http:// directamente en el servidor (IP, localhost o nombre del equipo).
 * Ahí no se puede iniciar sesión ni jugar: el navegador pediría los estilos y scripts por https y el servidor
 * rechazaría la dirección. Sin este aviso solo se vería una página rota.
 */

'use strict';

const runtimeConfig = require('../config/runtime-config');
const { DEFAULT_ORIGINS, parseOriginList } = require('../config/origin-list');
const { PAGE_LANGUAGES, renderInsecureAccessPage } = require('./insecureAccessPage');

const FALLBACK_LANGUAGE = 'es';
const PAGE_PATH = /(\/|\.html)$/i;
// Con cualquiera de ellas hay un proxy delante, que es quien pone el HTTPS
const PROXY_HEADERS = ['x-forwarded-proto', 'x-forwarded-for', 'x-forwarded-host', 'forwarded', 'via'];

function isPageRequest(req) {
    return (req.method === 'GET' || req.method === 'HEAD') && PAGE_PATH.test(req.path);
}

function isDirectInsecureRequest(req) {
    return !req.secure && !PROXY_HEADERS.some(header => req.headers[header]);
}

function getOriginHost(origin) {
    return origin.replace(/^https?:\/\//i, '').toLowerCase();
}

function getConfiguredDomain(allowedOrigins) {
    // Sin dominio propio la lista es la de serie, con direcciones que no son de este servidor
    const ownOrigins = allowedOrigins.filter(origin => !DEFAULT_ORIGINS.includes(origin));
    return ownOrigins.find(origin => origin.startsWith('https://')) || null;
}

/**
 * Responde con el aviso en las páginas pedidas por http:// sin proxy y con una dirección no autorizada.
 * @param {import('express').Request} req - Petición
 * @param {import('express').Response} res - Respuesta
 * @param {import('express').NextFunction} next - Siguiente middleware
 * @returns {void}
 */
function insecureAccessGuard(req, res, next) {
    if (process.env.NODE_ENV !== 'production' || !isPageRequest(req) || !isDirectInsecureRequest(req)) return next();

    const requestedHost = String(req.headers.host || '').toLowerCase();
    const allowedOrigins = parseOriginList(runtimeConfig.get('CORS_ORIGIN'));
    if (allowedOrigins.some(origin => getOriginHost(origin) === requestedHost)) return next();

    const domain = getConfiguredDomain(allowedOrigins);
    res.set('Cache-Control', 'no-store');
    res.vary('Accept-Language');
    res.status(403).send(
        renderInsecureAccessPage({
            language: req.acceptsLanguages(PAGE_LANGUAGES) || FALLBACK_LANGUAGE,
            insecureAddress: `http://${requestedHost}`,
            secureAddress: domain,
            secureUrl: domain && domain + req.originalUrl
        })
    );
}

module.exports = insecureAccessGuard;
