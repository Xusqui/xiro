// Archivos de recursos con contraseña de lanzamiento en el admin: pedir la contraseña para exportar
// cifrado (JSON de banco y .xirogame) y para abrir un JSON de banco cifrado, y recordar la protección
// del banco importado hasta guardarlo. El cifrado lo hace el servidor (routes/bank-package-cipher.routes.js
// y routes/custom-game-package.routes.js); la ventana es mostrarModalInput (admin-modal-input-bridge.js).

const ENCRYPTED_LAUNCH_FILE_FORMAT = 'xiro-encrypted';
// Protección del banco importado, ligada al bloque del editor: al cambiar de editor se olvida sola
const _importedLaunchProtectionBySection = new WeakMap();

/**
 * Pide la contraseña de lanzamiento de un archivo.
 * @param {{wrong?: boolean, message?: string}} [options] - wrong: la anterior era incorrecta
 * @returns {Promise<string|null>} Contraseña tal cual, o null si se cancela
 */
function promptLaunchPasswordForFile({ wrong = false, message } = {}) {
    return new Promise(resolve => {
        if (typeof window.mostrarModalInput !== 'function') {
            resolve(null);
            return;
        }
        const base =
            message ||
            _t(
                'admin.launch_protection.file_message',
                null,
                'Este archivo tiene contraseña de lanzamiento. Escríbela para continuar.'
            );
        const text = wrong
            ? `${_t('admin.launch_protection.file_wrong', null, 'Contraseña incorrecta.')} ${base}`
            : base;
        window.mostrarModalInput(_t('admin.launch_protection.file_title', null, 'Contraseña de lanzamiento'), text, {
            tipo: wrong ? 'error' : 'info',
            inputType: 'password',
            maxLength: 128,
            trimValue: false,
            placeholder: _t('admin.launch_protection.file_placeholder', null, 'Contraseña'),
            textoConfirm: _t('admin.launch_protection.file_confirm', null, 'Continuar'),
            textoCancelar: _t('admin.launch_protection.file_cancel', null, 'Cancelar'),
            onConfirm: password => resolve(password),
            onCancel: () => resolve(null)
        });
    });
}

function _lpfPostJson(url, body) {
    return fetchWithAuth(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
}

function _lpfShowError(data) {
    mostrarModalError(
        _t('admin.common.error_title', null, '❌ Error'),
        data.error ||
            data.message ||
            _t('admin.launch_protection.file_failed', null, 'No se ha podido completar con la contraseña.'),
        'error'
    );
}

/**
 * JSON de banco cifrado con su contraseña de lanzamiento; la pide hasta acertarla.
 * @param {number|string} bankId - ID del banco
 * @param {Object} bankPackage - JSON montado para exportar
 * @returns {Promise<Object|null>} Archivo cifrado; el JSON sin cifrar si el banco ya no tiene
 *   contraseña activa; null si se cancela o falla
 */
async function encryptBankExport(bankId, bankPackage) {
    const message = _t(
        'admin.launch_protection.export_message',
        null,
        'Este banco tiene contraseña de lanzamiento: el archivo se cifrará con ella. Escríbela para exportarlo.'
    );
    let wrong = false;
    for (;;) {
        const password = await promptLaunchPasswordForFile({ wrong, message });
        if (password === null) return null;
        const res = await _lpfPostJson(`/api/banks/${encodeURIComponent(bankId)}/export-encrypted`, {
            password,
            package: bankPackage
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 || res.status === 400) {
            wrong = true;
            continue;
        }
        if (res.status === 409) return bankPackage;
        if (!res.ok) {
            _lpfShowError(data);
            return null;
        }
        return data;
    }
}

/**
 * Abre un JSON de banco cifrado; pide la contraseña hasta acertarla.
 * @param {Object} envelope - Archivo cifrado
 * @returns {Promise<{package: Object, launchProtection: {password: string, releasedAt: string|null}}|null>}
 */
async function openEncryptedBankFile(envelope) {
    let wrong = false;
    for (;;) {
        const password = await promptLaunchPasswordForFile({ wrong });
        if (password === null) return null;
        const res = await _lpfPostJson('/api/banks/import-decrypt', { password, package: envelope });
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 || (res.status === 400 && data.code !== 'ENCRYPTED_PACKAGE_INVALID')) {
            wrong = true;
            continue;
        }
        if (!res.ok) {
            _lpfShowError(data);
            return null;
        }
        const releasedAt = data.launchProtection ? data.launchProtection.releasedAt : null;
        return { package: data.package, launchProtection: { password, releasedAt } };
    }
}

/**
 * @param {*} value - JSON leído de un archivo
 * @returns {boolean} Si es un archivo cifrado con contraseña de lanzamiento
 */
function isEncryptedLaunchFile(value) {
    return Boolean(value) && typeof value === 'object' && value.format === ENCRYPTED_LAUNCH_FILE_FORMAT;
}

/**
 * El GET de exportar un .xirogame respondió 409: si es por la contraseña de lanzamiento, la pide y
 * exporta por POST (el archivo sale cifrado con ella).
 * @param {number} gameId - ID del juego
 * @param {Response} conflictResponse - Respuesta 409 del GET
 * @returns {Promise<Response|null>} Respuesta de la exportación, la misma 409 si es otro conflicto, o null si se cancela
 */
async function requestProtectedXirogameExport(gameId, conflictResponse) {
    const conflict = await conflictResponse
        .clone()
        .json()
        .catch(() => ({}));
    if (conflict.code !== 'GAME_PACKAGE_PASSWORD_REQUIRED') return conflictResponse;
    const message = _t(
        'admin.launch_protection.export_game_message',
        null,
        'Este juego tiene contraseña de lanzamiento: el archivo se cifrará con ella. Escríbela para exportarlo.'
    );
    let wrong = false;
    for (;;) {
        const password = await promptLaunchPasswordForFile({ wrong, message });
        if (password === null) return null;
        const res = await _lpfPostJson(`/api/custom-games/${Number(gameId)}/export`, { password });
        if (res.status !== 403) return res;
        wrong = true;
    }
}

/**
 * ¿El recurso abierto en el editor pide contraseña para lanzarlo ahora? (bloque de launch-protection-admin.js)
 * @param {'bank'|'game'|'custom_game'|'trivial'} resourceType
 * @returns {boolean}
 */
function isLaunchProtectionActive(resourceType) {
    const section = document.querySelector(`[data-launch-protection][data-resource-type="${resourceType}"]`);
    if (!section || section.dataset.passwordSet !== 'true') return false;
    const releasedAt = section.dataset.releasedAt;
    return !releasedAt || new Date(releasedAt).getTime() > Date.now();
}

function _currentBankProtectionSection() {
    return document.querySelector('[data-launch-protection][data-resource-type="bank"]');
}

/**
 * Recuerda la protección del banco importado de un JSON cifrado hasta que se guarde (editor sin guardar).
 * @param {{password: string, releasedAt: string|null}} protection
 */
function rememberImportedLaunchProtection(protection) {
    const section = _currentBankProtectionSection();
    if (!section || !protection) return;
    _importedLaunchProtectionBySection.set(section, protection);
    const note = document.createElement('p');
    note.className = 'xeh-lp__status';
    note.textContent = _t(
        'admin.launch_protection.imported_note',
        null,
        'Al guardarlo quedará con la contraseña del archivo importado.'
    );
    section.appendChild(note);
}

/**
 * Campo launch_protection para el guardado del banco importado, o {} si no hay.
 * @returns {{launch_protection?: {password: string, releasedAt: string|null}}}
 */
function importedLaunchProtectionField() {
    const section = _currentBankProtectionSection();
    const protection = section ? _importedLaunchProtectionBySection.get(section) : null;
    return protection ? { launch_protection: protection } : {};
}
