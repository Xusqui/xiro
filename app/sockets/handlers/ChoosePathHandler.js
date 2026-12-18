/**
 * @fileoverview Evento 'choose-path' (solo presentador): elige el camino cuando la votación no decide.
 *
 * Datos: { roomIdOrPin, fromIndex, option } (option = índice de la opción en la encuesta original).
 * Si falla: 'choose-path-error' con { message: motivo, currentIndex?, decision? } (decision: la opción ya
 * elegida, si otro mando eligió otra).
 */

'use strict';

const ChoosePathUseCase = require('../../application/use-cases/ChoosePathUseCase');
const { pushSessionLog } = require('../../services/game-logs.service');

/**
 * Crea el handler de 'choose-path'.
 * @param {Object} dependencies - Maps de globalState, io y servicios (ver socket.handlers.js)
 * @returns {function(socket, data): Promise<void>} Handler
 */
function createChoosePathHandler(dependencies) {
    return async function handleChoosePath(socket, data) {
        const result = await new ChoosePathUseCase().execute({ socket, data, dependencies });
        if (result.success) {
            pushSessionLog(String(data.roomIdOrPin), {
                level: 'info',
                event: 'path-chosen',
                actor: 'presenter',
                message: 'Presenter chose the next step',
                data: { fromIndex: data.fromIndex, option: data.option }
            });
            return;
        }

        socket.emit('choose-path-error', {
            message: result.reason || 'Error al elegir el camino',
            ...(Number.isInteger(result.currentIndex) && { currentIndex: result.currentIndex }),
            // Otra opción ya elegida: la elegida, para mostrarla sin botones y seguir con «Siguiente»
            ...(result.decision && {
                decision: result.decision,
                decisionLabels: result.decisionLabels,
                isFinalStep: result.isFinalStep
            })
        });
    };
}

/**
 * Registra 'choose-path' en el socket.
 * @param {Object} socket
 * @param {Object} ctx
 * @param {Object} ctx.handlers - handleChoosePath
 * @param {Function} ctx.assertIsPresenter - Guarda de rol de socket.handlers.js
 */
function registerChoosePathEvents(socket, { handlers, assertIsPresenter }) {
    socket.on('choose-path', data => {
        const roomIdOrPin = data?.roomIdOrPin;
        if (!roomIdOrPin) return;
        if (assertIsPresenter(socket, roomIdOrPin, 'choose-path-error')) {
            handlers.handleChoosePath(socket, data);
        }
    });
}

module.exports = { createChoosePathHandler, registerChoosePathEvents };
