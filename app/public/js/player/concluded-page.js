/**
 * @fileoverview Arranque de juego-concluido.html y juego-finalizado-presentador.html. Va en un fichero y no en línea
 * para que lleve ?v=: los .js se guardan un año en el navegador y un import en línea (sin versión) se quedaba viejo.
 */
import { initConcludedPage } from './player-game-concluded.js?v=20270101120000';

initConcludedPage();
