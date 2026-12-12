/**
 * @fileoverview Sirve en una sola respuesta el diccionario de una página, ya mezclado:
 * /js/i18n/bundles/<idioma>/<sección,sección>.json. Sin esto cada móvil pide unos 40 JSON, y solo
 * después de haber leído el diccionario raíz. El resultado es el mismo que monta i18n-core.js pieza
 * a pieza; si esta petición falla, el navegador vuelve a ese camino.
 */

const fs = require('fs/promises');
const path = require('path');
const logger = require('../config/logger');

const BUNDLE_URL_REGEX = /^\/js\/i18n\/bundles\/([a-z]{2})\/([a-z0-9_]+(?:,[a-z0-9_]+){0,40})\.json$/;

async function readJson(file) {
    return JSON.parse(await fs.readFile(file, 'utf8'));
}

/** Una parte ilegible no deja la página sin textos: se salta, igual que hace el navegador. */
async function readPart(file) {
    try {
        return await readJson(file);
    } catch (error) {
        logger.warn('Diccionario i18n ilegible; se sirve la página sin él', { file, error: error.message });
        return {};
    }
}

/** Una sección pedida activa su fichero y, si es un grupo (admin), todos los suyos (admin_banks…). */
function isSectionWanted(section, wantedSections) {
    return wantedSections.has(section) || wantedSections.has(section.split('_')[0]);
}

function mergeDictionaries(parts) {
    return {
        keys: Object.assign({}, ...parts.map(part => part.keys)),
        literals: Object.assign({}, ...parts.map(part => part.literals)),
        patterns: parts.flatMap(part => part.patterns || [])
    };
}

/**
 * @param {Object} options
 * @param {string} options.i18nDir - Carpeta con una subcarpeta por idioma
 * @param {() => string|null} options.getVersion - Hash de todos los JSON, el que lleva i18n-core.js
 * @returns {{serve: import("express").RequestHandler}}
 */
function createI18nBundles({ i18nDir, getVersion }) {
    async function buildDictionary(language, wantedSections) {
        const languageDir = path.join(i18nDir, language);
        const prefix = `language_${language}_`;
        const root = await readJson(path.join(languageDir, `language_${language}.json`));
        const files = root.includes
            .map(include => path.basename(include))
            .filter(file => isSectionWanted(path.basename(file, '.json').slice(prefix.length), wantedSections));
        const parts = await Promise.all(files.map(file => readPart(path.join(languageDir, file))));
        // La raíz va la última: sus textos mandan sobre los de las partes
        return mergeDictionaries([...parts, root]);
    }

    async function serve(req, res, next) {
        const [, language, sections] = BUNDLE_URL_REGEX.exec(req.path) || [];
        if (!language) return next();
        try {
            const dictionary = await buildDictionary(language, new Set(sections.split(',')));
            const isCurrent = Boolean(req.query.v) && req.query.v === getVersion();
            // Lo lee compressedAssetCache: solo se guarda lo que corresponde a su ?v=
            res.locals.isCurrentAssetVersion = isCurrent;
            res.setHeader('Cache-Control', isCurrent ? 'public, max-age=31536000, immutable' : 'no-cache');
            res.json(dictionary);
        } catch (error) {
            // Idioma que no existe: 404
            next(error.code === 'ENOENT' ? undefined : error);
        }
    }

    return { serve };
}

module.exports = { createI18nBundles };
