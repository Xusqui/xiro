/**
 * @fileoverview Acciones del menú «+» del juego personalizado: el botón abre el menú y, con la
 * posición elegida, lanza la forma de añadir que le corresponde (pregunta del banco o del buscador,
 * actividad, diapositiva libre o instrucciones). Las diapositivas se crean tras un modal: la
 * elección queda pendiente en XiroCustomInsert.state hasta que se añaden.
 * @module admin/modules/custom-insert-actions
 */

// Tipo de alta → función global que añade (o abre el modal que añade)
const _INSERT_ACTIONS = {
    banco: 'agregarPreguntaPersonalizada',
    busqueda: 'agregarPreguntaDesdeBusqueda',
    comentario: 'mostrarModalComentario',
    lienzo: 'mostrarSelectorLienzo',
    howto: 'anadirSlideHowTo'
};

/**
 * Abre el menú «+» bajo el botón y, al elegir, añade en esa posición.
 * @param {HTMLElement} anchor - Botón que abre el menú
 * @param {string} kind - banco, busqueda, comentario, lienzo o howto
 * @param {number} [arg] - Id de la pregunta (banco y busqueda)
 */
function abrirMenuInsercion(anchor, kind, arg) {
    const actionName = Object.hasOwn(_INSERT_ACTIONS, kind) ? _INSERT_ACTIONS[kind] : null;
    const action = actionName ? window[actionName] : null;
    if (!anchor || typeof action !== 'function') return;
    const state = window.XiroCustomInsert.state;
    const total = currentCustomGameQuestions.length;
    openInsertMenu({
        anchor,
        total,
        suggested: state.suggestedPosition(total),
        onChoose: choice => {
            state.setChoice(choice);
            action(arg);
        }
    });
}
