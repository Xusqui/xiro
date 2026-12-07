// La contraseña de lanzamiento y su fecha de caducidad (launch-protection-admin.js) se guardan con
// «Guardar cambios» de la barra del editor (admin-savebar.js), como el resto de ajustes: lo escrito
// cuenta como cambio y se envía antes que el editor, para que lo que se pinte después ya lo traiga.

// Barras de los editores que tienen el bloque (guard de bindSaveBar)
const LAUNCH_PROTECTION_EDITOR_GUARDS = Object.freeze(['bancos', 'juegos', 'personalizados', 'trivial']);

/** Bloque de un recurso ya guardado (uno nuevo solo muestra «Guarda primero»). */
function _lpEditorSection() {
    return document.querySelector('[data-launch-protection]:not([data-resource-id=""])');
}

/**
 * Lo escrito en el bloque, para que la barra lo cuente como cambio.
 * @returns {{password: string, release: string}|null} null si el editor no tiene el bloque
 */
function launchProtectionDraft() {
    const section = _lpEditorSection();
    if (!section) return null;
    return {
        password: section.querySelector('[data-lp-password]').value,
        release: section.querySelector('[data-lp-release]').value
    };
}

function _lpDraftChanged(section, draft) {
    return Boolean(draft.password) || draft.release !== _lpToLocalInputValue(section.dataset.releasedAt || null);
}

/**
 * Envía lo escrito en el bloque, si se ha cambiado algo.
 * @returns {Promise<{ok: boolean, message?: string}>} ok sin enviar nada si no hay cambios; si no vale,
 *   el aviso (ya escapado) para la barra
 */
function saveLaunchProtectionDraft() {
    const section = _lpEditorSection();
    const draft = launchProtectionDraft();
    if (!section || !_lpDraftChanged(section, draft)) return Promise.resolve({ ok: true });
    const request = _lpBuildSaveRequest(draft.password, draft.release, section.dataset.passwordSet === 'true');
    if (request.error) {
        _lpShowMessage(section, request.error, true);
        return Promise.resolve({ ok: false, message: escapeHtml(request.error) });
    }
    return _lpSend(section, request.body, _t('admin.launch_protection.saved', null, 'Contraseña guardada.'));
}

/**
 * Suma el bloque a la barra de un editor: lo escrito cuenta como cambio y se guarda primero; si no
 * se puede guardar, el editor tampoco se guarda y la barra muestra el aviso.
 * @param {Object} opts - Opciones de bindSaveBar (snapshot, save, guard…)
 * @returns {Object} Las mismas opciones, o con snapshot y save ampliados en los editores con bloque
 */
function withLaunchProtectionDraft(opts) {
    if (!LAUNCH_PROTECTION_EDITOR_GUARDS.includes(opts.guard)) return opts;
    return {
        ...opts,
        snapshot: () => ({ ...opts.snapshot(), launchProtectionDraft: launchProtectionDraft() }),
        save: async initial => {
            const launchProtection = await saveLaunchProtectionDraft();
            return launchProtection.ok ? opts.save(initial) : launchProtection;
        }
    };
}
