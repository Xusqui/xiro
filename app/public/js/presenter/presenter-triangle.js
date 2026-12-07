/**
 * @fileoverview «El Triángulo» (triangle) en el presentador: triángulo vacío al lanzar y, al revelar, los
 * repartos anónimos, la media, la receta y cuántos la clavaron (en el cartel de abajo).
 */

/**
 * Hueco del escenario al lanzar la pregunta: el triángulo vacío o, si la pregunta tiene imagen,
 * la imagen; al revelar, el triángulo la sustituye.
 * @param {Object} q - Pregunta
 * @param {string|null} [imageUrl] - URL ya saneada de la imagen de la pregunta
 * @returns {string}
 */
function triangleMediaHtml(q, imageUrl) {
    const labels = q.triangle_labels || q.triangle_recipe?.labels || ['', '', ''];
    const content = imageUrl ? `<img src="${imageUrl}" alt="">` : window.XiroTriangleView.stageSvg({ labels, centered: true });
    return `<div class="stage-question-media tri-presenter flex items-center justify-center mb-3 px-6">
                <div class="tri-stage-box"><div class="tri-stage-ratio" id="tri-presenter">${content}</div></div>
            </div>`;
}

/** Aviso: la respuesta se da en el móvil. */
function triangleDevicesNoteHtml() {
    return `<div class="stage-devices-note tri-note-row text-center">
                <p id="tri-note" class="jungle-veil inline-block px-6 py-3 text-white text-2xl italic">
                    <i class="fas fa-sliders mr-2" aria-hidden="true"></i>
                    ${_t('presenter.game.triangle_devices', null, 'Repartid el 100 en vuestros móviles')}
                </p>
            </div>`;
}

/**
 * Al revelar, el cartel de abajo cambia la instrucción por cuántos la clavaron: así no se añade
 * nada entre la pregunta y el triángulo.
 * @param {{respondents: number, exactCount: number}} triangle - Datos del revelado
 * @returns {boolean} false si el cartel no está en pantalla
 */
function showTriangleCount(triangle) {
    const note = document.getElementById('tri-note');
    if (!note) return false;
    const text = triangle.respondents > 0
        ? _t('presenter.reveal.triangle_exact', { n: triangle.exactCount, total: triangle.respondents }, '{n} de {total} la han clavado')
        : _t('presenter.reveal.triangle_nobody', null, 'Nadie ha respondido');
    note.innerHTML = `<i class="fas fa-chart-pie text-red-400 mr-2" aria-hidden="true"></i><strong class="font-black">${text}</strong>`;
    return true;
}

/** Pinta los repartos, la media y la receta; false si el hueco no está en pantalla. */
function revealTriangleOnStage(triangle) {
    const el = document.getElementById('tri-presenter');
    if (!el) return false;
    el.innerHTML = window.XiroTriangleView.stageSvg({
        labels: triangle.labels,
        reveal: triangle,
        texts: {
            room: _t('presenter.reveal.triangle_room', null, 'Sala'),
            real: _t('presenter.reveal.triangle_real', null, 'Real')
        }
    });
    return true;
}

export { triangleMediaHtml, triangleDevicesNoteHtml, showTriangleCount, revealTriangleOnStage };
