// Diálogo «Importar juego» (.xirogame, POST /api/custom-games/import): soltar o elegir el archivo,
// barra de subida y «Comprobando…», resumen con «Abrir juego», o «No se ha importado nada» con los
// errores ubicados (textos en custom-game-import-text.js). Formato: docs/CUSTOM_GAME_PACKAGE.md.

const XIROGAME_ACCEPT = '.xirogame,.json,application/json';
let _xgDialog = null;

/**
 * Botón secundario de la cabecera de juegos personalizados, entre los de visibilidad y «Añadir»:
 * baldosa tintada como sus vecinas; el texto solo se ve en pantallas anchas (en las demás, título).
 */
function customGameImportButtonHtml() {
    const label = escapeHtml(_xgT('import_btn', null, 'Importar juego'));
    return `
                    <button type="button" data-admin-click="abrirImportarJuego()" class="xgp-import-btn" title="${label}">
                        <i class="fas fa-file-import" aria-hidden="true"></i>
                        <span class="xgp-import-btn__label">${label}</span>
                    </button>`;
}

const _xgEsc = (key, params, fallback) => escapeHtml(_xgT(key, params, fallback));
const _xgButton = (action, label, primary) =>
    `<button type="button" class="xgp-btn${primary ? ' xgp-btn--primary' : ''}" data-xgp="${action}">${label}</button>`;

function _xgIdleHtml(note) {
    return `
        <div class="xgp-drop" data-xgp-drop>
            <i class="fas fa-file-import xgp-drop-icon" aria-hidden="true"></i>
            <p class="xgp-drop-text">${_xgEsc('drop_hint', null, 'Arrastra aquí un archivo .xirogame')}</p>
            ${_xgButton('choose', _xgEsc('choose', null, 'Seleccionar archivo'), true)}
            <input type="file" accept="${XIROGAME_ACCEPT}" hidden>
        </div>
        ${note ? `<p class="xgp-note" role="alert">${escapeHtml(note)}</p>` : ''}`;
}

function _xgProgressHtml(name, fraction) {
    const checking = fraction >= 1;
    const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    const label = checking
        ? _xgEsc('checking', null, 'Comprobando…')
        : _xgEsc('uploading', { name }, 'Subiendo «{name}»…');
    return `
        <p class="xgp-status">${label}</p>
        <div class="xgp-progress${checking ? ' xgp-progress--busy' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
            <span class="xgp-progress-bar" data-xgp-bar></span>
        </div>
        <p class="xgp-progress-label">${checking ? '' : `${percent} %`}</p>`;
}

function _xgSuccessHtml(summary) {
    // label y value llegan ya escapados
    const row = (label, value) => `<dt>${label}</dt><dd>${value}</dd>`;
    const bankHtml = escapeHtml(
        summary.bankId
            ? _xgT('summary_bank_value', { name: summary.bankName, n: summary.questions }, '«{name}» · {n} preguntas')
            : _xgT('summary_no_bank', null, 'Sin banco: el juego no tiene preguntas')
    );
    return `
        <h3 class="xgp-result-title xgp-result-title--ok">${_xgEsc('done_title', null, 'Juego importado')}</h3>
        <dl class="xgp-summary">
            ${row(_xgEsc('summary_game', null, 'Juego'), escapeHtml(String(summary.gameName)))}
            ${row(_xgEsc('summary_items', null, 'Elementos'), escapeHtml(String(summary.items)))}
            ${row(_xgEsc('summary_bank', null, 'Banco'), bankHtml)}
            ${row(_xgEsc('summary_pin', null, 'PIN del juego'), escapeHtml(String(summary.pin)))}
        </dl>
        <div class="xgp-actions">${_xgButton('close', _xgEsc('close', null, 'Cerrar'))}${_xgButton('open', _xgEsc('open', null, 'Abrir juego'), true)}</div>`;
}

function _xgFailureHtml(failure) {
    const list = failure.errors ? xirogameErrorList(failure.errors, failure.total) : null;
    const details = list
        ? `<p class="xgp-intro">${_xgEsc('failed_intro', null, 'Corrige esto en el archivo y vuelve a importarlo:')}</p>
           <ol class="xgp-errors">${list.lines.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ol>
           ${list.more > 0 ? `<p class="xgp-more">${_xgEsc('more', { n: list.more }, 'y {n} más')}</p>` : ''}`
        : `<p class="xgp-intro">${escapeHtml(failure.text)}</p>`;
    const copy = list ? _xgButton('copy', _xgEsc('copy', null, 'Copiar errores')) : '';
    return `
        <h3 class="xgp-result-title xgp-result-title--error">${_xgEsc('failed_title', null, 'No se ha importado nada')}</h3>
        ${details}
        <div class="xgp-actions">${copy}${_xgButton('close', _xgEsc('close', null, 'Cerrar'))}${_xgButton('retry', _xgEsc('retry', null, 'Probar otro archivo'), true)}</div>`;
}

function _xgRender(html) {
    const body = _xgDialog.root.querySelector('.xgp-body');
    body.innerHTML = html;
    const bar = body.querySelector('[data-xgp-bar]');
    if (bar) bar.style.width = `${body.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')}%`;
}

/** Subida con progreso (fetch no lo da). La sesión viaja en la cookie, como en fetchWithAuth. */
function _xgUploadXhr(file, onProgress, password) {
    return new Promise(resolve => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/custom-games/import');
        xhr.withCredentials = true;
        xhr.upload.onprogress = event => event.lengthComputable && onProgress(event.loaded / event.total);
        xhr.upload.onload = () => onProgress(1);
        xhr.onload = () => {
            let body = {};
            try {
                body = JSON.parse(xhr.responseText || '{}');
            } catch (_err) {
                body = {}; // Respuesta no JSON (proxy, HTML de error): se trata como fallo genérico
            }
            if (xhr.status === 401 && typeof handleUnauthorized === 'function') handleUnauthorized();
            resolve({ status: xhr.status, body });
        };
        xhr.onerror = () => resolve({ status: 0, body: {} });
        const form = new FormData();
        // Archivo con contraseña de lanzamiento: el campo va antes que el archivo
        if (password) form.append('password', password);
        form.append('file', file, file.name);
        xhr.send(form);
    });
}

/** Copia con la API del portapapeles; en HTTP de la red local (sin ella), con execCommand. */
async function _xgCopy(text) {
    if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.className = 'xgp-copy-buffer';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
}

/** ¿El servidor pide la contraseña del archivo? Si se escribe, lo vuelve a subir con ella. */
async function _xgRetryWithLaunchPassword(file, body) {
    const code = body && body.code;
    if (code !== 'GAME_PACKAGE_PASSWORD_REQUIRED' && code !== 'PACKAGE_PASSWORD_INVALID') return false;
    if (typeof promptLaunchPasswordForFile !== 'function') return false;
    const password = await promptLaunchPasswordForFile({ wrong: code === 'PACKAGE_PASSWORD_INVALID' });
    if (!password || !_xgDialog) return false;
    await _xgStart(file, password);
    return true;
}

async function _xgStart(file, password) {
    if (!/\.(xirogame|json)$/i.test(file.name || '')) {
        _xgRender(_xgIdleHtml(_xgT('wrong_type', null, 'Elige un archivo .xirogame')));
        return;
    }
    _xgDialog.busy = true;
    _xgRender(_xgProgressHtml(file.name, 0));
    const { status, body } = await _xgDialog.deps.upload(
        file,
        fraction => _xgDialog && _xgRender(_xgProgressHtml(file.name, fraction)),
        password
    );
    if (!_xgDialog) return;
    _xgDialog.busy = false;
    if (status === 201) {
        _xgDialog.summary = body;
        _xgRender(_xgSuccessHtml(body));
        return;
    }
    // Archivo con contraseña de lanzamiento: se pide (launch-protection-files.js) y se vuelve a subir
    if (await _xgRetryWithLaunchPassword(file, body)) return;
    const params = body && body.params;
    _xgDialog.failure =
        body && body.code === 'GAME_PACKAGE_REJECTED' && params
            ? { errors: params.errors, total: params.total }
            : { text: xirogameFailureText(status, body) };
    _xgRender(_xgFailureHtml(_xgDialog.failure));
}

function _xgClose() {
    if (!_xgDialog) return;
    const imported = Boolean(_xgDialog.summary);
    document.removeEventListener('keydown', _xgDialog.onKey);
    _xgDialog.root.remove();
    _xgDialog = null;
    if (imported) renderVistaPersonalizados();
}

async function _xgAction(action, button) {
    if (action === 'choose') _xgDialog.root.querySelector('input[type="file"]').click();
    if (action === 'close') _xgClose();
    if (action === 'retry') _xgRender(_xgIdleHtml(''));
    if (action === 'open') {
        const gameId = _xgDialog.summary.gameId;
        _xgClose();
        cargarEditorJuegoPersonalizado(gameId);
    }
    if (action === 'copy') {
        const { errors, total } = _xgDialog.failure;
        if (await _xgDialog.deps.copy(xirogameErrorsCopyText(errors, total)))
            button.textContent = _xgT('copied', null, 'Copiado');
    }
}

function _xgBind(root) {
    root.addEventListener('click', event => {
        const target = event.target.closest('[data-xgp]');
        if (target && !_xgDialog.busy) _xgAction(target.getAttribute('data-xgp'), target);
    });
    root.addEventListener('change', event => {
        const file = event.target.files && event.target.files[0];
        if (file) _xgStart(file);
    });
    attachFileDrop(root, {
        selector: '[data-xgp-drop]',
        accept: XIROGAME_ACCEPT,
        activeClass: 'xgp-drop--over',
        onFiles: ([file]) => _xgStart(file),
        onReject: () => _xgRender(_xgIdleHtml(_xgT('wrong_type', null, 'Elige un archivo .xirogame')))
    });
}

/**
 * Botón «Importar juego»: abre el diálogo.
 * @param {Object} [deps] - Para los tests: upload(file, onProgress) → {status, body} y copy(text) → boolean
 */
function abrirImportarJuego(deps = {}) {
    _xgClose();
    const root = document.createElement('div');
    root.className = 'xgp-overlay';
    root.innerHTML = `
        <div class="xgp-dialog" role="dialog" aria-modal="true" aria-labelledby="xgpTitle">
            <h2 id="xgpTitle" class="xgp-title">${_xgEsc('import_title', null, 'Importar juego')}</h2>
            <div class="xgp-body" aria-live="polite"></div>
        </div>`;
    document.body.appendChild(root);
    const onKey = event => event.key === 'Escape' && _xgDialog && !_xgDialog.busy && _xgClose();
    _xgDialog = { root, onKey, busy: false, deps: { upload: deps.upload || _xgUploadXhr, copy: deps.copy || _xgCopy } };
    document.addEventListener('keydown', onKey);
    _xgBind(root);
    _xgRender(_xgIdleHtml(''));
    root.querySelector('[data-xgp="choose"]').focus();
}
