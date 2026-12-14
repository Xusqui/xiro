/**
 * @fileoverview Sección «Logo de XiRo!» del tab Interfaz: elegir la edición del logo (logoEdition) y,
 * en las que animan el fondo, si se ve la animación (logoAnimationEnabled).
 * Se guarda con la barra común (config-panel-ui.js → uiTabSnapshot).
 * Depende de: core/logo-editions.js (window.XiroLogoEditions), core/ambient-presets.js
 * (window.XiroAmbientPresets), checkbox.js (renderCheckbox), i18n-core.js (window.XiroI18n) y admin-savebar.js (refreshSaveBar).
 */

/** Edición y animación marcadas en el formulario (aún sin guardar). */
let _logoEditionSelected = null;
let _isLogoAnimationOn = true;

function _logoEditionCardClass(selected) {
    return (
        'border-2 rounded-xl p-3 transition bg-white ' +
        (selected ? 'border-green-500 ring-2 ring-green-300' : 'border-slate-200 hover:border-green-300')
    );
}

/** Los nombres están en la ficha de cada edición y animación, no en los ficheros de idioma. */
function _nameInPanelLanguage(names) {
    return names[window.XiroI18n?.getLanguage?.()] || names.en;
}

/** Casilla para quitar la animación sin perder el logo; solo se ve en la edición elegida. */
function _logoAnimationOptionHtml(id) {
    const preset = window.XiroAmbientPresets.get(window.XiroLogoEditions.animationOf(id));
    if (!preset) return '';
    const checkbox = renderCheckbox({
        key: 'logoAnimationEnabled',
        checked: _isLogoAnimationOn,
        label: _nameInPanelLanguage(preset.names),
        action: 'toggle-logo-animation'
    });
    return `<div class="logo-edition-animation" ${id === _logoEditionSelected ? '' : 'hidden'}>${checkbox}</div>`;
}

function _logoEditionCardHtml(id) {
    const selected = id === _logoEditionSelected;
    return `<div data-logo-edition-card="${id}" class="${_logoEditionCardClass(selected)}">
        <button type="button" data-config-action="pick-logo-edition" data-edition="${id}" aria-pressed="${selected}"
            class="block w-full">
            <span class="logo-edition-preview"><img src="${window.XiroLogoEditions.previewUrl(id)}" alt="" width="183" height="80" loading="lazy"></span>
            <span class="block mt-2 font-bold text-slate-800 text-sm">${_nameInPanelLanguage(window.XiroLogoEditions.namesOf(id))}</span>
        </button>
        ${_logoAnimationOptionHtml(id)}
    </div>`;
}

function renderLogoEditionSection(settings) {
    _logoEditionSelected = window.XiroLogoEditions.normalize(settings.logoEdition);
    _isLogoAnimationOn = settings.logoAnimationEnabled !== false;

    return `<div class="bg-white rounded-2xl border-2 border-slate-200 p-5">
        <div class="flex items-center gap-4 mb-4">
            <div class="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <i class="fas fa-palette text-red-600 text-base"></i>
            </div>
            <div>
                <p class="font-bold text-slate-800 text-sm">${_t('admin.config.ui.logo_edition_label')}</p>
                <p class="text-xs text-slate-500 mt-0.5">${_t('admin.config.ui.logo_edition_desc')}</p>
            </div>
        </div>
        <div class="grid grid-cols-2 gap-3" role="group" aria-label="${_t('admin.config.ui.logo_edition_label')}">
            ${window.XiroLogoEditions.IDS.map(_logoEditionCardHtml).join('')}
        </div>
    </div>`;
}

function selectLogoEdition(id) {
    if (!window.XiroLogoEditions.isKnown(id)) return;
    _logoEditionSelected = id;
    document.querySelectorAll('[data-logo-edition-card]').forEach(card => {
        const selected = card.dataset.logoEditionCard === id;
        const animationOption = card.querySelector('.logo-edition-animation');
        card.className = _logoEditionCardClass(selected);
        card.querySelector('[data-edition]').setAttribute('aria-pressed', String(selected));
        if (animationOption) animationOption.hidden = !selected;
    });
    if (typeof refreshSaveBar === 'function') refreshSaveBar();
}

/** Las casillas de todas las ediciones comparten el ajuste: cambiar de edición lo conserva. */
function toggleLogoAnimation(isOn) {
    _isLogoAnimationOn = isOn;
    document.querySelectorAll('[data-config-action="toggle-logo-animation"]').forEach(checkbox => {
        checkbox.checked = isOn;
    });
    if (typeof refreshSaveBar === 'function') refreshSaveBar();
}

function logoEditionSnapshot() {
    return {
        logoEdition: _logoEditionSelected,
        logoAnimationEnabled: _isLogoAnimationOn
    };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        renderLogoEditionSection,
        selectLogoEdition,
        toggleLogoAnimation,
        logoEditionSnapshot
    };
}
