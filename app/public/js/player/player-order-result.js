import { getCurrentOrder, getCurrentOrderOptions } from './player-state.js?v=20260922172926';
import { escapeHtml } from '../core/sanitize.js?v=20260922172926';

export function orderResultHtml(data, rankingHTML) {
    const positionsCorrect = data.orderDetails?.positionsCorrect || [];
    const orderOptions = getCurrentOrderOptions() || [];

    // Obtener el orden actual del jugador
    const currentOrder = getCurrentOrder() || [];

    // Construir tarjetas de opciones con estado
    let optionsCardsHTML = '';
    if (currentOrder.length > 0) {
        optionsCardsHTML = `
            <div class="space-y-2 w-full max-w-md mx-auto px-4">
                ${currentOrder
        .map((optionIndex, position) => {
            const isCorrect = positionsCorrect[position] || false;
            const option = orderOptions[optionIndex];
            const optionText = option?.optionText || option?.text || option?.option_text || '';

            return `
                        <div class="relative rounded-xl p-2 flex items-center gap-2 ${isCorrect ? 'bg-green-500/20 border-2 border-green-500' : 'bg-gray-500/20 border-2 border-gray-500'}">
                            <span class="text-white font-black text-lg shrink-0 w-9 h-9 flex items-center justify-center bg-white/20 rounded-full">${position + 1}</span>
                            <span class="text-white font-bold text-sm uppercase flex-1 break-words">${escapeHtml(optionText)}</span>
                            <div class="absolute -top-2 -right-2 w-10 h-10 rounded-full flex items-center justify-center text-white text-lg font-black ${isCorrect ? 'bg-green-500 ring-3 ring-green-300' : 'bg-gray-600 ring-3 ring-gray-400'}">
                                ${isCorrect ? '<i class="fas fa-check"></i>' : '<i class="fas fa-times"></i>'}
                            </div>
                        </div>
                    `;
        })
        .join('')}
            </div>
        `;
    }

    return `
        <div class="h-screen w-screen flex flex-col items-center justify-center p-6 overflow-y-auto relative">
            <!-- Puntuación grande semitransparente superpuesta -->
            <div class="absolute top-2 left-0 right-0 text-center pointer-events-none">
                <div class="text-7xl font-black text-white drop-shadow-lg opacity-60 mix-blend-screen">
                    +${data.points} PTS
                </div>
            </div>

            <!-- Lista de opciones -->
            <div class="flex flex-col items-center justify-center flex-1 w-full mt-32">
                ${optionsCardsHTML}
            </div>

            <!-- Ranking abajo si existe -->
            ${rankingHTML}
        </div>
    `;
}
