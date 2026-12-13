/**
 * @fileoverview IP real del cliente detrás de Cloudflare y clave de los límites por IP. Sin esto, todos los
 * visitantes que entran por el mismo nodo de Cloudflare comparten IP y se gastan los intentos unos a otros.
 */

'use strict';

const net = require('net');

// Rangos publicados en https://www.cloudflare.com/ips/ (comprobados el 2026-12-13)
const CLOUDFLARE_RANGES = [
    '173.245.48.0/20',
    '103.21.244.0/22',
    '103.22.200.0/22',
    '103.31.4.0/22',
    '141.101.64.0/18',
    '108.162.192.0/18',
    '190.93.240.0/20',
    '188.114.96.0/20',
    '197.234.240.0/22',
    '198.41.128.0/17',
    '162.158.0.0/15',
    '104.16.0.0/13',
    '104.24.0.0/14',
    '172.64.0.0/13',
    '131.0.72.0/22',
    '2400:cb00::/32',
    '2606:4700::/32',
    '2803:f800::/32',
    '2405:b500::/32',
    '2405:8100::/32',
    '2a06:98c0::/29',
    '2c0f:f248::/32'
];

const IPV4_MAPPED_PREFIX = /^::ffff:(?=\d+\.)/i;

function ipFamily(ip) {
    return net.isIPv6(ip) ? 'ipv6' : 'ipv4';
}

const cloudflareNetworks = new net.BlockList();
for (const range of CLOUDFLARE_RANGES) {
    const [network, prefixLength] = range.split('/');
    cloudflareNetworks.addSubnet(network, Number(prefixLength), ipFamily(network));
}

function unmapIpv4(ip) {
    return String(ip || '').replace(IPV4_MAPPED_PREFIX, '');
}

function isCloudflareIp(ip) {
    const plainIp = unmapIpv4(ip);
    return net.isIP(plainIp) !== 0 && cloudflareNetworks.check(plainIp, ipFamily(plainIp));
}

/**
 * IP del cliente. La cabecera CF-Connecting-IP solo vale si la conexión viene de Cloudflare: en cualquier otro caso
 * la puede escribir el propio cliente para saltarse los límites.
 * @param {string|undefined} peerIp - IP que se conectó al proxy inverso
 * @param {Object} headers - Cabeceras de la petición, en minúsculas
 * @returns {string|undefined} IP del cliente, o peerIp si no hay otra fiable
 */
function resolveClientIp(peerIp, headers) {
    const reportedIp = headers['cf-connecting-ip'];
    if (typeof reportedIp !== 'string' || net.isIP(reportedIp) === 0) return peerIp;
    return isCloudflareIp(peerIp) ? reportedIp : peerIp;
}

/**
 * Deja en req.ip la IP real del cliente para todos los límites y logs. Va detrás de «trust proxy» y delante del resto.
 */
function clientIpMiddleware(req, _res, next) {
    Object.defineProperty(req, 'ip', {
        value: resolveClientIp(req.ip, req.headers),
        configurable: true,
        enumerable: true,
        writable: true
    });
    next();
}

function ipv6Network64(ip) {
    const [head, tail] = ip.split('%')[0].split('::');
    const headGroups = head ? head.split(':') : [];
    const tailGroups = tail ? tail.split(':') : [];
    const omittedGroups = Array(Math.max(0, 8 - headGroups.length - tailGroups.length)).fill('0');
    const networkGroups = [...headGroups, ...omittedGroups, ...tailGroups].slice(0, 4);
    return `${networkGroups.map(group => parseInt(group, 16).toString(16)).join(':')}::/64`;
}

/**
 * Clave de una IP para los límites. En IPv6 es la red /64: un solo abonado dispone de todas sus direcciones y podría
 * cambiar de una a otra en cada intento.
 * @param {string|undefined} ip - IP del cliente
 * @returns {string} IPv4, red /64 de IPv6 o «unknown»
 */
function toRateLimitKey(ip) {
    const plainIp = unmapIpv4(ip);
    if (!plainIp) return 'unknown';
    return net.isIPv6(plainIp) ? ipv6Network64(plainIp) : plainIp;
}

/**
 * Clave de IP de una petición HTTP para los límites.
 * @param {import('express').Request} req - Petición
 * @returns {string} Clave (ver toRateLimitKey)
 */
function getRateLimitIp(req) {
    return toRateLimitKey(req.ip || req.connection?.remoteAddress);
}

module.exports = { clientIpMiddleware, resolveClientIp, toRateLimitKey, getRateLimitIp };
