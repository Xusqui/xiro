/**
 * @fileoverview Configuración de interfaz de usuario (visibilidad de elementos del menú, etc.)
 * Persiste en ui-overrides.json dentro del volumen de la app.
 */

'use strict';

const fs = require('fs');
const path = require('path');
// Mismas reglas que el admin y el presentador (módulo UMD compartido)
const musicSettings = require('../public/js/audio/music-settings.js');
const reactionsCatalog = require('../public/js/core/reactions-catalog.js');
const avatarsCatalog = require('../public/js/core/avatars-catalog.js');
const logoEditions = require('../public/js/core/logo-editions.js');

// UI_OVERRIDES_FILE: la plantilla de despliegue monta una carpeta (/data/config) en vez del fichero suelto
const SETTINGS_FILE = process.env.UI_OVERRIDES_FILE || path.join(__dirname, 'ui-overrides.json');

const TEAM_NAME_PATTERN = /^[a-zA-Z0-9áéíóúÁÉÍÓÚüÜñÑçÇàèìòùÀÈÌÒÙâêîôûÂÊÎÔÛäëïöüÄËÏÖÜœŒæÆ\s._-]+$/;
const TEAM_NAME_MIN = 2;
const TEAM_NAME_MAX = 30;

// Nombres de equipo por defecto (se usarán si el admin no personaliza)
const DEFAULT_TEAM_NAMES = [
    'Relámpagos',
    'Campeones',
    'Halcones',
    'Titanes',
    'Invencibles',
    'Guerreros',
    'Fénix',
    'Dragones',
    'Leones',
    'Lobos'
];

const TV_CARD_MODES = new Set(['never', 'always', 'old_devices_only']);

const DEFAULTS = {
    tvCardMode: 'always', // Visibilidad de la tarjeta "Versión TV": never | always | old_devices_only
    showStandaloneCard: true, // Muestra la tarjeta "Modo Standalone" en el menú principal
    animarFondo: true, // Anima el degradado y las hojas de fondo; si es false, el fondo queda estático
    animacionInicio: true, // Intro con el logo y cuenta atrás 3-2-1-0 antes de cada partida
    musicaPartida: true, // Música generativa en el presentador (el presentador puede pausarla)
    musicSettings: musicSettings.defaults(), // Sonidos, tempo, semilla, volumen, tic-tac y mezcla (pestaña Música)
    teamNames: [...DEFAULT_TEAM_NAMES], // Nombres personalizados de equipos (1-10)

    podio3d: true, // Podio final con los tres primeros en 3D (WebGL2) en el presentador; si no, filas

    // Configuración de fuegos artificiales del podio
    fireworksShellSize: 2, // Tamaño de fuegos: 0 (pequeño) - 16 (enorme)
    fireworksFinaleMode: true, // Modo finale (muchos fuegos simultáneos)
    fireworksSimSpeed: 1, // Velocidad de simulación (0.1 - 3)
    fireworksLaunchIntervalMin: 900, // Intervalo mínimo entre lanzamientos (ms)
    fireworksLaunchIntervalMax: 1500, // Intervalo máximo entre lanzamientos (ms)
    fireworksMaxFinaleCount: 32, // Máximo de fuegos en modo finale (8 - 64)
    fireworksTrailIntensity: 0.175, // Intensidad del rastro de partículas (0.05 - 0.3)
    fireworksStarWidth: 3, // Grosor de las estrellas (1 - 6)
    fireworksSparkWidth: 1, // Grosor de las chispas (0.5 - 4)
    fireworksSound: false, // Sonido de fuegos artificiales

    // Personalización de interfaz (branding de evento, ej. logo de un patrocinador)
    personalizationEnabled: false, // Activa la insignia de personalización en el frontend
    personalizationImage: null, // Nombre de fichero seleccionado dentro de public/images/personalizations/

    // Reacciones con emoji en directo (valor inicial de cada partida nueva)
    emojiReactions: true,
    reactionSet: reactionsCatalog.DEFAULT_SET.slice(), // Los 6 emojis de la barra del jugador

    // Dibujo del logo de XiRo! en todas las páginas (public/js/core/logo-editions.js)
    logoEdition: logoEditions.DEFAULT_ID,
    logoAnimationEnabled: true, // Animación de fondo de la edición (la nieve de Navidad), si la tiene

    // Avatar que el jugador elige al unirse (lobby, ranking y podio)
    playerAvatars: true,
    avatarSet: avatarsCatalog.DEFAULT_SET.slice() // Los avatares que se ofrecen (4 o más)
};

const PERSONALIZATIONS_DIR = path.join(__dirname, '../public/images/personalizations');
const PERSONALIZATION_IMAGE_PATTERN = /\.(png|jpe?g|svg|webp)$/i;

let _store = { ...DEFAULTS };

const BOOLEAN_SETTINGS = new Set([
    'showStandaloneCard',
    'animarFondo',
    'logoAnimationEnabled',
    'animacionInicio',
    'musicaPartida',
    'podio3d',
    'fireworksFinaleMode',
    'fireworksSound',
    'personalizationEnabled',
    'emojiReactions',
    'playerAvatars'
]);

const STRING_ARRAY_SETTINGS = new Set(['teamNames']);

const RANGE_SETTINGS = {
    fireworksShellSize: {
        min: 0,
        max: 16,
        message: 'fireworksShellSize debe estar entre 0 y 16'
    },
    fireworksSimSpeed: {
        min: 0.1,
        max: 3,
        message: 'fireworksSimSpeed debe estar entre 0.1 y 3'
    },
    fireworksLaunchIntervalMin: {
        min: 100,
        max: 3000,
        message: 'fireworksLaunchIntervalMin debe estar entre 100 y 3000 ms'
    },
    fireworksLaunchIntervalMax: {
        min: 100,
        max: 3000,
        message: 'fireworksLaunchIntervalMax debe estar entre 100 y 3000 ms'
    },
    fireworksMaxFinaleCount: {
        min: 8,
        max: 64,
        message: 'fireworksMaxFinaleCount debe estar entre 8 y 64'
    },
    fireworksTrailIntensity: {
        min: 0.05,
        max: 0.3,
        message: 'fireworksTrailIntensity debe estar entre 0.05 y 0.3'
    },
    fireworksStarWidth: {
        min: 1,
        max: 6,
        message: 'fireworksStarWidth debe estar entre 1 y 6'
    },
    fireworksSparkWidth: {
        min: 0.5,
        max: 4,
        message: 'fireworksSparkWidth debe estar entre 0.5 y 4'
    }
};

/**
 * Lista las imágenes de personalización subidas, ordenadas. Si no se puede leer la carpeta devuelve una lista vacía.
 * @returns {string[]} Nombres de fichero
 */
function listPersonalizationImages() {
    try {
        return fs
            .readdirSync(PERSONALIZATIONS_DIR)
            .filter(f => PERSONALIZATION_IMAGE_PATTERN.test(f))
            .sort();
    } catch {
        return [];
    }
}

// path.basename evita path traversal (p.ej. "../../otra-carpeta/fichero").
/**
 * Borra una imagen de personalización; si era la elegida, la deselecciona y guarda los ajustes.
 * @param {string} filename - Nombre de fichero
 * @returns {void}
 * @throws {Error} Si el nombre no es válido o la imagen no existe
 */
function deletePersonalizationImage(filename) {
    const name = path.basename(String(filename || ''));
    if (!PERSONALIZATION_IMAGE_PATTERN.test(name)) {
        throw new Error('Nombre de archivo no válido');
    }
    const filePath = path.join(PERSONALIZATIONS_DIR, name);
    if (!fs.existsSync(filePath)) {
        throw new Error('La imagen no existe');
    }
    fs.unlinkSync(filePath);

    _load();
    if (_store.personalizationImage === name) {
        _store.personalizationImage = null;
        persistAll();
    }
}

// Whitelist contra el listado real del directorio: evita path traversal y XSS
// almacenado (el valor se sirve tal cual en /api/ui-settings, público).
function _validatePersonalizationImage(value) {
    if (value === null || value === undefined || value === '') return null;
    const name = String(value);
    if (!listPersonalizationImages().includes(name)) {
        throw new Error('La imagen de personalización seleccionada no existe');
    }
    return name;
}

function parseRangedNumber(key, value) {
    const rules = Object.hasOwn(RANGE_SETTINGS, key) ? RANGE_SETTINGS[key] : null;
    if (!rules) {
        return value;
    }

    const numericValue = Number(value);
    if (Number.isNaN(numericValue) || numericValue < rules.min || numericValue > rules.max) {
        throw new Error(rules.message);
    }
    return numericValue;
}

// Instalaciones previas a la introducción de tvCardMode guardaban un booleano
// showTvCard; lo traducimos una vez a los nuevos tres modos y lo descartamos.
function _migrateLegacyTvCardMode(store) {
    if (store.tvCardMode === undefined && typeof store.showTvCard === 'boolean') {
        store.tvCardMode = store.showTvCard ? 'always' : 'never';
    }
    delete store.showTvCard;
    return store;
}

function _load() {
    try {
        if (fs.existsSync(SETTINGS_FILE)) {
            const raw = _migrateLegacyTvCardMode(JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')));
            _store = { ...DEFAULTS, ...raw };
        }
    } catch {
        _store = { ...DEFAULTS };
    }
}

/**
 * Lee un ajuste de UI, recargando antes desde disco (cada worker tiene su copia).
 * @param {string} key - Nombre del ajuste
 * @returns {*} Valor
 */
function get(key) {
    _load();
    return _store[key];
}

/**
 * Lee todos los ajustes de UI, recargando antes desde disco.
 * @returns {Object} Copia de los ajustes
 */
function getAll() {
    _load();
    return { ..._store };
}

function _validateTeamNames(names) {
    if (!Array.isArray(names) || names.length < 1 || names.length > 10) {
        throw new Error('teamNames debe ser un array de 1 a 10 nombres');
    }
    const validated = [];
    for (let i = 0; i < names.length; i++) {
        const name = String(names[i] || '').trim();
        if (name.length < TEAM_NAME_MIN || name.length > TEAM_NAME_MAX) {
            throw new Error(`Nombre #${i + 1} debe tener entre ${TEAM_NAME_MIN} y ${TEAM_NAME_MAX} caracteres`);
        }
        if (!TEAM_NAME_PATTERN.test(name)) {
            throw new Error(`Nombre #${i + 1} contiene caracteres no permitidos`);
        }
        validated.push(name);
    }
    return validated;
}

/**
 * Valida y cambia un ajuste de UI en memoria. Para guardarlo en disco hay que llamar después a persistAll.
 * @param {string} key - Nombre del ajuste
 * @param {*} value - Valor nuevo
 * @returns {void}
 * @throws {Error} Si el ajuste no existe o el valor no es válido
 */
function set(key, value) {
    // Cluster PM2 sin sticky sessions: cada worker tiene su propio _store en memoria.
    // Sin este _load(), dos peticiones consecutivas (p.ej. activar personalización y
    // luego elegir imagen) pueden caer en workers distintos y el segundo persistAll()
    // pisa en disco el cambio del primero con su copia en memoria desactualizada.
    _load();

    // hasOwn y no `in`: claves heredadas como __proto__ o constructor no son ajustes
    if (!Object.hasOwn(DEFAULTS, key)) throw new Error(`Ajuste de UI desconocido: ${key}`);

    if (key === 'tvCardMode') {
        if (!TV_CARD_MODES.has(value)) {
            throw new Error('tvCardMode debe ser: never, always u old_devices_only');
        }
        _store[key] = value;
        return;
    }

    if (BOOLEAN_SETTINGS.has(key)) {
        _store[key] = Boolean(value);
        return;
    }

    if (STRING_ARRAY_SETTINGS.has(key)) {
        _store[key] = _validateTeamNames(value);
        return;
    }

    if (key === 'personalizationImage') {
        _store[key] = _validatePersonalizationImage(value);
        return;
    }

    if (key === 'musicSettings') {
        const error = musicSettings.firstError(value);
        if (error) throw new Error(error);
        _store[key] = musicSettings.normalize(value);
        return;
    }

    if (key === 'logoEdition') {
        if (!logoEditions.isKnown(value)) {
            throw new Error('logoEdition debe ser: ' + logoEditions.IDS.join(', '));
        }
        _store[key] = value;
        return;
    }

    if (key === 'reactionSet') {
        const error = reactionsCatalog.firstError(value);
        if (error) throw new Error(error);
        _store[key] = value.slice();
        return;
    }

    if (key === 'avatarSet') {
        const error = avatarsCatalog.firstError(value);
        if (error) throw new Error(error);
        _store[key] = value.slice();
        return;
    }

    _store[key] = parseRangedNumber(key, value);
}

/**
 * Escribe en disco los ajustes de UI de este worker.
 * @returns {void}
 * @throws {Error} Si no se puede escribir el fichero
 */
function persistAll() {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(_store, null, 2), 'utf8');
}

_load();

module.exports = { get, set, getAll, persistAll, listPersonalizationImages, deletePersonalizationImage };
