// Bloque «Contraseña de lanzamiento» del panel «Ajustes» de los editores de banco, mezcla, juego
// personalizado y Trivial (editor-header.js): estado, poner o cambiar la contraseña con su fecha de
// caducidad (hora local del navegador, se envía en UTC) y quitarla. Lo escrito se guarda con «Guardar
// cambios» del editor (launch-protection-savebar.js); quitarla es inmediato. Ambos con
// PUT /api/launch-protection/:tipo/:id; la contraseña nunca se vuelve a leer.

// coverKind de cada editor → tipo de recurso de la API
const LAUNCH_PROTECTION_RESOURCE_TYPES = Object.freeze({
    bank: 'bank',
    game: 'game',
    customGame: 'custom_game',
    trivial: 'trivial'
});
const LAUNCH_PASSWORD_MIN_LENGTH = 4;
const LAUNCH_PASSWORD_MAX_LENGTH = 128;

/** Fecha guardada (ISO) → valor de un <input type="datetime-local"> en hora local. */
function _lpToLocalInputValue(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Valor del <input type="datetime-local"> (hora local, sin zona) → ISO en UTC, o null. */
function _lpToIso(localValue) {
    if (!localValue) return null;
    const date = new Date(localValue);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function _lpFormatDate(date) {
    const lang = window.XiroI18n?.getLanguage?.() || 'es';
    return date.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });
}

function _lpStatusText(state, now) {
    if (!state.passwordSet) {
        return _t('admin.launch_protection.status_none', null, 'Sin contraseña: se puede lanzar libremente.');
    }
    if (!state.releasedAt) return _t('admin.launch_protection.status_always', null, 'Pide contraseña para lanzarlo.');
    const releaseDate = new Date(state.releasedAt);
    const date = _lpFormatDate(releaseDate);
    return releaseDate.getTime() > now.getTime()
        ? _t('admin.launch_protection.status_until', { date }, 'Pide contraseña hasta el {date}.')
        : _t('admin.launch_protection.status_released', { date }, 'La contraseña caducó el {date}: ya no se pide.');
}

function _lpPasswordLabel(passwordSet) {
    return passwordSet
        ? _t('admin.launch_protection.password_change', null, 'Cambiar contraseña (opcional)')
        : _t('admin.launch_protection.password_new', null, 'Contraseña');
}

function _lpFormHtml(resourceType, entity) {
    const state = { passwordSet: entity.launch_password_set === true, releasedAt: entity.launch_released_at || null };
    const idSuffix = `${resourceType}-${Number(entity.id)}`;
    return `
                        <p class="xeh-lp__status" data-lp-status>${escapeHtml(_lpStatusText(state, new Date()))}</p>
                        <div class="xeh-lp__fields">
                            <div class="xeh-field">
                                <label class="xeh-field__label" for="lp-password-${idSuffix}" data-lp-password-label>${_lpPasswordLabel(state.passwordSet)}</label>
                                <input type="password" id="lp-password-${idSuffix}" class="xeh-input" data-lp-password
                                    maxlength="${LAUNCH_PASSWORD_MAX_LENGTH}" autocomplete="new-password">
                            </div>
                            <div class="xeh-field">
                                <label class="xeh-field__label" for="lp-release-${idSuffix}">${_t('admin.launch_protection.release_label', null, 'Fecha de caducidad de la contraseña')}</label>
                                <input type="datetime-local" id="lp-release-${idSuffix}" class="xeh-input" data-lp-release
                                    value="${_lpToLocalInputValue(state.releasedAt)}">
                            </div>
                        </div>
                        <div class="xeh-lp__actions">

                            <button type="button" class="xeh-lp__remove" data-admin-click="removeLaunchProtection(this)"${state.passwordSet ? '' : ' hidden'}>${_t('admin.launch_protection.remove', null, 'Quitar contraseña')}</button>
                        </div>
                        <p class="xeh-lp__message" data-lp-message role="status" aria-live="polite"></p>`;
}

/**
 * Sección «Contraseña de lanzamiento» del panel «Ajustes».
 * @param {string} coverKind - coverKind del editor (bank, game, customGame, trivial)
 * @param {Object} entity - Recurso cargado (id, launch_password_set, launch_released_at)
 * @returns {string} HTML, o '' si el editor no admite contraseña de lanzamiento
 */
function renderLaunchProtectionSection(coverKind, entity) {
    if (!Object.hasOwn(LAUNCH_PROTECTION_RESOURCE_TYPES, coverKind)) return '';
    const resourceType = LAUNCH_PROTECTION_RESOURCE_TYPES[coverKind];
    const saved = entity && entity.id;
    const body = saved
        ? _lpFormHtml(resourceType, entity)
        : `<p class="xeh-lp__status">${_t('admin.launch_protection.save_first', null, 'Guarda primero para poder ponerle contraseña.')}</p>`;
    return `
                    <section class="xeh-panel__section xeh-lp" data-launch-protection data-resource-type="${resourceType}"
                        data-resource-id="${saved ? Number(entity.id) : ''}" data-password-set="${saved && entity.launch_password_set === true}"
                        data-released-at="${saved && entity.launch_released_at ? escapeHtml(String(entity.launch_released_at)) : ''}">
                        <h3 class="xeh-panel__title">${_t('admin.launch_protection.title', null, 'Contraseña de lanzamiento')}</h3>
                        ${body}
                    </section>`;
}

/** Cuerpo del PUT a partir del formulario, o el aviso si falta algo. */
function _lpBuildSaveRequest(password, releaseLocalValue, passwordSet) {
    const releasedAt = _lpToIso(releaseLocalValue);
    if (password && password.length < LAUNCH_PASSWORD_MIN_LENGTH) {
        return {
            error: _t('admin.launch_protection.error_short', null, 'La contraseña necesita al menos 4 caracteres.')
        };
    }
    if (password) return { body: { password, releasedAt } };
    if (!passwordSet) {
        return {
            error: releasedAt
                ? _t(
                      'admin.launch_protection.error_date_needs_password',
                      null,
                      'Pon una contraseña para poder usar la fecha.'
                  )
                : _t('admin.launch_protection.error_empty', null, 'Escribe una contraseña.')
        };
    }
    return { body: { releasedAt } };
}

function _lpShowMessage(section, text, isError) {
    const message = section.querySelector('[data-lp-message]');
    message.textContent = text;
    message.classList.toggle('xeh-lp__message--error', isError);
}

function _lpApplyState(section, status) {
    const state = { passwordSet: status.isPasswordSet === true, releasedAt: status.releasedAt || null };
    section.dataset.passwordSet = String(state.passwordSet);
    section.dataset.releasedAt = state.releasedAt || '';
    section.querySelector('[data-lp-status]').textContent = _lpStatusText(state, new Date());
    section.querySelector('[data-lp-password-label]').textContent = _lpPasswordLabel(state.passwordSet);
    section.querySelector('[data-lp-password]').value = '';
    section.querySelector('[data-lp-release]').value = _lpToLocalInputValue(state.releasedAt);
    section.querySelector('.xeh-lp__remove').hidden = !state.passwordSet;
}

async function _lpSend(section, body, successText) {
    const { resourceType, resourceId } = section.dataset;
    const url = `/api/launch-protection/${encodeURIComponent(resourceType)}/${encodeURIComponent(resourceId)}`;
    const failedText = _t('admin.launch_protection.error_save', null, 'No se ha podido guardar.');
    try {
        const res = await fetchWithAuth(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const errorText = data.message || data.error || failedText;
            _lpShowMessage(section, errorText, true);
            return { ok: false, message: escapeHtml(errorText) };
        }
        _lpApplyState(section, data);
        _lpShowMessage(section, successText, false);
        return { ok: true };
    } catch (error) {
        console.error('Contraseña de lanzamiento: no se pudo guardar', error);
        _lpShowMessage(section, failedText, true);
        return { ok: false, message: escapeHtml(failedText) };
    }
}

/** Lo que muestra el bloque tras quitarla ya está guardado: «Guardar cambios» no se enciende por ello. */
function _lpMarkDraftSaved() {
    if (typeof patchSaveBarInitial === 'function' && typeof launchProtectionDraft === 'function') {
        patchSaveBarInitial({ launchProtectionDraft: launchProtectionDraft() });
    }
}

/**
 * Quita la contraseña de lanzamiento (y su fecha) tras confirmarlo.
 * @param {HTMLElement} button - Botón «Quitar contraseña»
 * @returns {Promise<void>} Envío, si la confirmación ya se ha dado
 */
function removeLaunchProtection(button) {
    const section = button.closest('[data-launch-protection]');
    if (!section) return Promise.resolve();
    const removedText = _t('admin.launch_protection.removed', null, 'Contraseña quitada: se puede lanzar libremente.');
    let pendingSend = Promise.resolve();
    const confirmRemoval = () => {
        pendingSend = _lpSend(section, { removePassword: true }, removedText).then(result => {
            if (result.ok) _lpMarkDraftSaved();
        });
        return pendingSend;
    };
    if (typeof mostrarModalConfirmacion !== 'function') return confirmRemoval();
    mostrarModalConfirmacion(
        _t('admin.launch_protection.remove_title', null, 'Quitar contraseña'),
        _t(
            'admin.launch_protection.remove_confirm',
            null,
            'Cualquiera podrá lanzar este juego sin contraseña. ¿Seguro?'
        ),
        confirmRemoval
    );
    // Si la confirmación es inmediata (tests), devuelve el envío; si no, una promesa ya resuelta
    return pendingSend;
}
