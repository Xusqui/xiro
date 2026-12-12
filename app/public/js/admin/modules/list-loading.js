/**
 * @fileoverview Carga de las listas del panel (bancos, mezclas, personalizados y Trivial): esqueleto
 * mientras tarda, aviso con «Reintentar» si falla, y descarte de la respuesta si entretanto se ha
 * pasado a otra sección.
 */

// Por debajo de esto la lista llega sin que se note y un esqueleto solo parpadearía
const _LISTA_ESQUELETO_RETARDO_MS = 150;
const _LISTA_ESQUELETO_TARJETAS = 6;

function _htmlEsqueletoLista() {
    const tarjetas = '<div class="lista-esqueleto__tarjeta"></div>'.repeat(_LISTA_ESQUELETO_TARJETAS);
    return `
        <div class="max-w-7xl mx-auto p-10" role="status">
            <span class="sr-only">${escapeHtml(_t('admin.common.loading', null, 'Cargando...'))}</span>
            <div class="lista-esqueleto__titulo"></div>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">${tarjetas}</div>
        </div>`;
}

function _htmlErrorLista(vista) {
    return `
        <div class="max-w-7xl mx-auto p-10 text-center" role="alert">
            <p class="text-slate-600 text-xl mb-6">${escapeHtml(_t('admin.common.error_server', null, 'Error de conexión con el servidor'))}</p>
            <button type="button" data-admin-action="show-view" data-view="${vista}"
                class="bg-plum-600 hover:bg-plum-700 text-white px-6 py-3 rounded-xl font-bold transition">
                ${escapeHtml(_t('admin.common.retry', null, 'Reintentar'))}
            </button>
        </div>`;
}

/** Refrescar la lista que ya se ve (tras borrar, por ejemplo) no debe hacerla desaparecer. */
function _seVeLaLista(vista) {
    return Boolean(document.querySelector(`#editorArea [data-lista-busqueda-aviso="${vista}"]`));
}

function _programarEsqueletoLista(vista) {
    if (_seVeLaLista(vista)) return null;
    return setTimeout(() => {
        if (activeView === vista) document.getElementById('editorArea').innerHTML = _htmlEsqueletoLista();
    }, _LISTA_ESQUELETO_RETARDO_MS);
}

/**
 * Pide la lista de una sección del panel.
 * @param {string} vista - Identificador literal de la sección ('bancos', 'juegos'…), nunca dato de usuario
 * @param {string} url - Dirección de la lista en la API
 * @returns {Promise<Array<Object>|null>} La lista, o null si no hay que pintarla (otra sección, o error ya avisado)
 */
async function cargarListaDeVista(vista, url) {
    const temporizadorEsqueleto = _programarEsqueletoLista(vista);
    try {
        const respuesta = await fetchWithAuth(url);
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        const lista = await respuesta.json();
        return activeView === vista ? lista : null;
    } catch (error) {
        console.error('[admin] No se pudo cargar la lista', vista, error);
        if (activeView === vista) document.getElementById('editorArea').innerHTML = _htmlErrorLista(vista);
        return null;
    } finally {
        clearTimeout(temporizadorEsqueleto);
    }
}
