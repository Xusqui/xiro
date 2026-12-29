/**
 * @fileoverview Modal con los errores de «Importar preguntas»: por qué no se ha creado el banco, una
 * línea por problema. Todo se escribe con textContent porque las líneas citan valores del archivo.
 */

const BANK_IMPORT_PROBLEMS_SHOWN = 50;
const IMPORT_PROBLEMS_MODAL_ID = 'modalErrorGlobal';

/** Crea un elemento con sus clases y, si se da, su texto. */
function _importModalElement(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

/** Lista numerada con los primeros problemas y, si hay más, cuántos quedan fuera. */
function _importProblemsList(lines) {
    const box = _importModalElement('div', 'max-h-96 overflow-y-auto text-left mb-6');
    const list = _importModalElement('ol', 'list-decimal ml-6 space-y-1 text-red-900 text-sm');
    lines.slice(0, BANK_IMPORT_PROBLEMS_SHOWN).forEach(line => list.appendChild(_importModalElement('li', '', line)));
    box.appendChild(list);
    const hidden = lines.length - BANK_IMPORT_PROBLEMS_SHOWN;
    if (hidden > 0)
        box.appendChild(
            _importModalElement('p', 'text-red-900 text-sm mt-2', _t('admin.import.more', { n: hidden }, 'y {n} más'))
        );
    return box;
}

/** Cierra el modal con «Cerrar», con un clic fuera o con Escape. */
function _wireImportProblemsClose(overlay, closeButton) {
    const close = () => {
        overlay.remove();
        document.removeEventListener('keydown', closeOnEscape);
    };
    function closeOnEscape(event) {
        if (event.key === 'Escape') close();
    }
    closeButton.addEventListener('click', close);
    overlay.addEventListener('click', event => {
        if (event.target === overlay) close();
    });
    document.addEventListener('keydown', closeOnEscape);
}

/**
 * Abre un modal con los motivos por los que no se ha creado el banco (sustituye al anterior).
 * @param {string[]} lines - Problemas ya traducidos (bank-import-errors.js)
 * @returns {void}
 */
function showBankImportProblems(lines) {
    document.getElementById(IMPORT_PROBLEMS_MODAL_ID)?.remove();
    const overlay = _importModalElement(
        'div',
        'fixed inset-0 bg-slate-900/60 z-[9999] flex items-center justify-center p-4 xiro-admin-overlay'
    );
    overlay.id = IMPORT_PROBLEMS_MODAL_ID;
    const dialog = _importModalElement(
        'div',
        'bg-red-50 border-2 border-red-300 rounded-2xl shadow-2xl max-w-2xl w-full p-8 xiro-admin-dialog'
    );
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    const title = _importModalElement(
        'h2',
        'text-xl font-black text-red-900 mb-4',
        _t(
            'admin.import.failed_title',
            null,
            'No se ha creado el banco. Corrige esto en el archivo y vuelve a intentarlo:'
        )
    );
    title.id = 'importProblemsTitle';
    dialog.setAttribute('aria-labelledby', title.id);
    const closeButton = _importModalElement(
        'button',
        'w-full bg-red-600 hover:bg-red-700 text-white px-8 py-4 rounded-xl font-bold transition',
        _t('admin.common.close', null, 'Cerrar')
    );
    closeButton.type = 'button';
    dialog.append(title, _importProblemsList(lines), closeButton);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    _wireImportProblemsClose(overlay, closeButton);
    closeButton.focus();
}
