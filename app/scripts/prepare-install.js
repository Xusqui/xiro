/**
 * @fileoverview Contenedor «init» de la plantilla de despliegue: prepara una instalación nueva
 * (o repara una existente) antes de que arranque nada más. Genera los secretos y crea las carpetas
 * de datos y los JSON de configuración con el dueño del backend (usuario «xiro», uid 1001).
 * Sustituye los mkdir, echo '{}' y chown que antes había que escribir a mano.
 * No es recursivo: nunca cambia el dueño de lo que hay dentro de las carpetas.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { generateSecrets } = require('./generate-secrets');

const DATA_FOLDERS = ['config', 'uploads', 'personalizations', 'logs'];
const CONFIG_FILES = ['ui-overrides.json', 'runtime-overrides.json', 'groq-key.json'];
// Usuario «xiro» del Dockerfile del backend
const BACKEND_OWNER = { uid: 1001, gid: 1001 };
const OWNER_READ_WRITE = 0o600;
const PERMISSION_BITS = 0o7777;
const EMPTY_JSON = '{}';

const listOrNone = names => names.join(', ') || 'ninguno';

/**
 * Quita la carpeta vacía que Docker crea en el host cuando se monta un fichero que no existe.
 * @param {string} filePath - Ruta donde debería haber un fichero
 * @returns {void}
 * @throws {Error} Si la carpeta tiene contenido: no se borra nada
 */
function removePhantomFolder(filePath) {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isDirectory()) return;
    if (fs.readdirSync(filePath).length > 0) {
        throw new Error(`${filePath} es una carpeta con contenido y debería ser un fichero JSON: revísala a mano`);
    }
    fs.rmdirSync(filePath);
}

/**
 * Crea el JSON si falta y lo deja con lectura y escritura para su dueño.
 * @param {string} filePath - Ruta del JSON
 * @returns {boolean} true si se ha creado ahora
 */
function ensureConfigFile(filePath) {
    removePhantomFolder(filePath);
    const isMissing = !fs.existsSync(filePath);
    if (isMissing) fs.writeFileSync(filePath, EMPTY_JSON, { flag: 'wx' });
    const currentMode = fs.statSync(filePath).mode & PERMISSION_BITS;
    fs.chmodSync(filePath, currentMode | OWNER_READ_WRITE);
    return isMissing;
}

/**
 * Crea las carpetas de datos y los JSON de configuración y les pone el dueño del backend.
 * @param {Object} options - Opciones
 * @param {string} options.root - Carpeta donde están montadas las carpetas de datos
 * @param {{uid: number, gid: number}} [options.owner] - Dueño (por defecto, el del backend)
 * @param {Function} [options.chown] - Cambio de dueño (fs.chownSync)
 * @returns {{folders: string[], createdFiles: string[]}} Carpetas preparadas y JSON creados
 * @throws {Error} Si falta root o un JSON es una carpeta con contenido
 */
function prepareDataFolders({ root, owner = BACKEND_OWNER, chown = fs.chownSync } = {}) {
    if (!root) throw new Error('Falta root: la carpeta con los datos de la instalación');
    for (const folder of DATA_FOLDERS) {
        const folderPath = path.join(root, folder);
        fs.mkdirSync(folderPath, { recursive: true });
        chown(folderPath, owner.uid, owner.gid);
    }
    const createdFiles = [];
    for (const name of CONFIG_FILES) {
        const filePath = path.join(root, 'config', name);
        if (ensureConfigFile(filePath)) createdFiles.push(name);
        chown(filePath, owner.uid, owner.gid);
    }
    return { folders: DATA_FOLDERS, createdFiles };
}

/**
 * Prepara la instalación completa: secretos y carpetas de datos.
 * @param {Object} options - Opciones
 * @param {string} options.secretsDir - Carpeta de los secretos (volumen xiro_secrets)
 * @param {string} options.dataRoot - Carpeta con las carpetas de datos montadas
 * @param {Object<string,string>} options.env - Variables con valores previos de secretos que adoptar
 * @param {{uid: number, gid: number}} [options.owner] - Dueño de las carpetas
 * @param {Function} [options.chown] - Cambio de dueño
 * @returns {{secrets: {created: string[], kept: string[]}, data: {folders: string[], createdFiles: string[]}}}
 */
function prepareInstall({ secretsDir, dataRoot, env, owner, chown }) {
    const secrets = generateSecrets({ dir: secretsDir, env });
    const data = prepareDataFolders({ root: dataRoot, owner, chown });
    return { secrets, data };
}

/**
 * Punto de entrada del contenedor «init»: registra solo nombres, nunca valores de secretos.
 * @returns {void}
 */
function main() {
    try {
        const { secrets, data } = prepareInstall({
            secretsDir: process.env.SECRETS_DIR || '/secrets',
            dataRoot: process.env.INSTALL_DATA_DIR || '/install',
            env: process.env
        });
        const secretsSummary = `creados: ${listOrNone(secrets.created)}; conservados: ${listOrNone(secrets.kept)}`;
        console.log(`[init] secretos ${secretsSummary}`);
        const foldersSummary = `${data.folders.join(', ')}; JSON creados: ${listOrNone(data.createdFiles)}`;
        console.log(`[init] carpetas listas: ${foldersSummary}`);
    } catch (error) {
        console.error(`[init] no se pudo preparar la instalación: ${error.message}`);
        process.exitCode = 1;
    }
}

if (require.main === module) main();

module.exports = { prepareDataFolders, prepareInstall };
