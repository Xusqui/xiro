/**
 * @fileoverview Expone la ventana con campo de texto compartida (módulo ES) como global para los
 * scripts clásicos del admin: la usa launch-protection-files.js para pedir contraseñas.
 */

import { mostrarModalInput } from '../../shared/modal-input.js?v=20260922172926';

window.mostrarModalInput = mostrarModalInput;
