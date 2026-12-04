/**
 * @fileoverview Nombres y PIN de lo que crea la importación de un .xirogame. Juego y banco se llaman
 * como el juego del archivo; si el nombre ya existe, «(Importado)», y después «(Importado 2)»,
 * «(Importado 3)»… El PIN es siempre nuevo y no choca con ningún otro recurso.
 * @module services/game-package/import-names
 */
'use strict';

const { pinExistsGlobally } = require('../db/pin.service');

const MAX_NAME = 255;
const MAX_SUFFIX_NUMBER = 999;
const MAX_PIN_TRIES = 20;
const SUFFIX = 'Importado';
// SQL estático por tabla: el nombre viaja siempre como parámetro
const TAKEN_SQL = Object.freeze({
    custom_game: 'SELECT name FROM custom_games WHERE starts_with(name, $1)',
    bank: 'SELECT name FROM question_banks WHERE starts_with(name, $1)'
});

/** Nombre con el sufijo, recortando el nombre para no pasar de 255 caracteres. */
function withSuffix(base, suffix) {
    return base.slice(0, MAX_NAME - suffix.length) + suffix;
}

/**
 * @param {string} base - Nombre del juego en el archivo
 * @param {Set<string>} taken - Nombres que ya existen
 * @returns {string} El primer nombre libre
 * @throws {Error} Si hay más de 999 copias con ese nombre
 */
function pickName(base, taken) {
    const name = base.slice(0, MAX_NAME);
    if (!taken.has(name)) return name;
    for (let n = 1; n <= MAX_SUFFIX_NUMBER; n++) {
        const candidate = withSuffix(name, n === 1 ? ` (${SUFFIX})` : ` (${SUFFIX} ${n})`);
        if (!taken.has(candidate)) return candidate;
    }
    throw new Error(`Demasiadas copias importadas de «${name.slice(0, 40)}»`);
}

/**
 * @param {Object} queryable - Pool o cliente pg
 * @param {'custom_game'|'bank'} kind - Tabla
 * @param {string} base - Nombre del juego en el archivo
 * @returns {Promise<Set<string>>} Nombres de esa tabla que empiezan como base
 * @throws {Error} Si el tipo no existe o falla la consulta
 */
async function takenNames(queryable, kind, base) {
    if (!Object.hasOwn(TAKEN_SQL, kind)) throw new Error(`Tipo de recurso no soportado: ${kind}`);
    const result = await queryable.query(TAKEN_SQL[kind], [base]);
    return new Set(result.rows.map(row => row.name));
}

/**
 * PIN de 6 cifras que no usa ningún banco, juego, juego personalizado, cuestionario ni trivial.
 * @param {Object} [options]
 * @param {function(string): Promise<{exists: boolean}>} [options.pinExists] - Comprobación global
 * @param {function(): number} [options.random] - Como Math.random (inyectable en tests)
 * @param {string[]} [options.avoid] - PIN ya elegidos en esta importación
 * @returns {Promise<string>}
 * @throws {Error} GAME_PACKAGE_NO_PIN (503) si no encuentra uno libre en 20 intentos
 */
async function newUniquePin({ pinExists = pinExistsGlobally, random = Math.random, avoid = [] } = {}) {
    for (let i = 0; i < MAX_PIN_TRIES; i++) {
        const candidate = String(100000 + Math.floor(random() * 900000));
        if (avoid.includes(candidate)) continue;
        const { exists } = await pinExists(candidate);
        if (!exists) return candidate;
    }
    throw Object.assign(new Error('No se ha encontrado un PIN libre; prueba otra vez'), {
        status: 503,
        code: 'GAME_PACKAGE_NO_PIN'
    });
}

module.exports = { pickName, takenNames, newUniquePin };
