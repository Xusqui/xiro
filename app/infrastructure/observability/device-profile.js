/**
 * @fileoverview Perfil aproximado del dispositivo a partir del User-Agent.
 *
 * Solo para diagnóstico en logs (qué tipo de dispositivo da lags, avisos o
 * errores). Por privacidad nunca se guarda la cadena completa: el resultado
 * sale de listas cerradas y versiones mayores, compartidas por miles de
 * dispositivos, así que no sirve para identificar a nadie. Ver docs/DEVICE_LOGS.md.
 */

// Ningún UA real pasa de unos 300 caracteres; recortar acota el coste de las regex.
const MAX_UA_LENGTH = 512;
const MAX_VERSION = 999;

const OS_RULES = [
    { os: 'ios', test: /iPhone|iPad|iPod/, version: /OS (\d+)_/ },
    { os: 'android', test: /Android/, version: /Android (\d+)/ },
    { os: 'tizen', test: /Tizen/, version: /Tizen (\d+)/ },
    { os: 'webos', test: /Web0S|webOS/ },
    { os: 'chromeos', test: /CrOS/ },
    { os: 'windows', test: /Windows NT/, version: /Windows NT (\d+\.\d+)/ },
    { os: 'macos', test: /Macintosh/ },
    { os: 'linux', test: /Linux|X11/ }
];

// Orden importante: Edge, Opera y Samsung también dicen «Chrome/…».
const BROWSER_RULES = [
    { browser: 'samsung', version: /SamsungBrowser\/(\d+)/ },
    { browser: 'edge', version: /Edg(?:A|iOS)?\/(\d+)/ },
    { browser: 'opera', version: /OPR\/(\d+)/ },
    { browser: 'firefox', version: /(?:Firefox|FxiOS)\/(\d+)/ },
    { browser: 'chrome', version: /(?:CriOS|Chrome)\/(\d+)/ },
    { browser: 'safari', version: /Version\/(\d+)[.\d]* (?:Mobile\/\S+ )?Safari/ }
];

// Windows 11 se presenta como NT 10.0: no se puede distinguir por el UA.
const WINDOWS_VERSIONS = { '10.0': 10, 6.3: 8, 6.2: 8, 6.1: 7 };
const DESKTOP_OS = new Set(['windows', 'macos', 'linux', 'chromeos']);
// Desde iOS 26 el UA congela el sistema en 18_6 y Safari lleva la versión real en
// «Version/N», que coincide con la de iOS. Con otros navegadores no hay forma de saberla.
const FIRST_FROZEN_IOS = 26;

/**
 * Convierte el texto capturado en versión mayor, o null si es absurda.
 * @param {string|undefined} raw
 * @returns {number|null}
 */
function toMajorVersion(raw) {
    const major = Number.parseInt(raw, 10);
    return Number.isInteger(major) && major > 0 && major <= MAX_VERSION ? major : null;
}

function detectOs(userAgent) {
    const rule = OS_RULES.find(candidate => candidate.test.test(userAgent));
    if (!rule) return { os: 'other', osVersion: null };
    const captured = rule.version ? rule.version.exec(userAgent)?.[1] : undefined;
    const raw = rule.os === 'windows' ? WINDOWS_VERSIONS[captured] : captured;
    return { os: rule.os, osVersion: toMajorVersion(raw) };
}

function detectBrowser(userAgent) {
    for (const rule of BROWSER_RULES) {
        const match = rule.version.exec(userAgent);
        if (match) return { browser: rule.browser, browserVersion: toMajorVersion(match[1]) };
    }
    return { browser: 'other', browserVersion: null };
}

function detectDeviceClass(userAgent, os) {
    if (/SMART-TV|SmartTV|Tizen|Web0S|webOS|\bTV\b/.test(userAgent)) return 'tv';
    if (/iPad/.test(userAgent) || (os === 'android' && !/Mobile/.test(userAgent))) return 'tablet';
    if (/iPhone|iPod|Mobile/.test(userAgent)) return 'mobile';
    return DESKTOP_OS.has(os) ? 'desktop' : 'other';
}

/**
 * Perfil aproximado del dispositivo. Nunca lanza: un UA ausente o raro da «other».
 * @param {unknown} userAgent Cabecera User-Agent tal como llega
 * @returns {{os: string, osVersion: number|null, browser: string, browserVersion: number|null, deviceClass: string}}
 */
function parseDeviceProfile(userAgent) {
    const text = typeof userAgent === 'string' ? userAgent.slice(0, MAX_UA_LENGTH) : '';
    const { os, osVersion } = detectOs(text);
    const browser = detectBrowser(text);
    return { os, osVersion: realOsVersion(os, osVersion, browser), ...browser, deviceClass: detectDeviceClass(text, os) };
}

function realOsVersion(os, osVersion, { browser, browserVersion }) {
    const frozenIos = os === 'ios' && browser === 'safari' && browserVersion >= FIRST_FROZEN_IOS;
    return frozenIos ? browserVersion : osVersion;
}

/**
 * Etiqueta compacta para logs, p. ej. «ios17/safari17/mobile».
 * @param {ReturnType<typeof parseDeviceProfile>} profile
 * @returns {string}
 */
function deviceLabel(profile) {
    const osPart = `${profile.os}${profile.osVersion ?? ''}`;
    const browserPart = `${profile.browser}${profile.browserVersion ?? ''}`;
    return `${osPart}/${browserPart}/${profile.deviceClass}`;
}

module.exports = { parseDeviceProfile, deviceLabel };
