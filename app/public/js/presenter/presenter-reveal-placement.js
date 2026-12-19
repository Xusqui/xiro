import { fitSplitOptionText, fitSplitSolutionCards } from './presenter-utils.js?v=20260922172926';
import { rankingCardHtml } from './presenter-reveal-cards.js?v=20260922172926';

export function insertHtml(html) {
    document.body.insertAdjacentHTML('beforeend', _tHtml(html));
}

/**
 * Escenario por zonas: el ranking del revelado va dentro de la columna derecha
 * (sustituye a la lista de jugadores mientras está; ver presenter.css) en vez de
 * flotar encima de las opciones o de la solución.
 */
export function insertSidebarRanking(html) {
    const header = document.getElementById('players-sidebar')?.firstElementChild;
    if (header) {
        header.insertAdjacentHTML('afterend', _tHtml(html));
        return;
    }
    insertHtml(html);
}

/** La respuesta (numérica, palabra) va bajo el enunciado, sin taparlo. */
export function insertBelowTitle(html) {
    const title = document.getElementById('question-title');
    if (title) {
        title.insertAdjacentHTML('afterend', _tHtml(html));
        return;
    }
    insertHtml(html);
}

/**
 * Revelado con tarjeta de solución: las opciones pasan a una columna a la izquierda
 * y la solución ocupa la mitad derecha de la zona central (presenter.css, .stage-split).
 */
export function enableSplitReveal() {
    // Con las opciones solo en los móviles la rejilla está oculta (offsetParent
    // null): la solución se ancla bajo el enunciado para no taparlo
    const grid = document.getElementById('options-grid');
    const title = document.getElementById('question-title');
    let top = grid?.offsetParent ? grid.getBoundingClientRect().top : 0;
    if (!top && title) top = title.getBoundingClientRect().bottom + 16;
    if (top) {
        document.documentElement.style.setProperty('--stage-content-top', `${Math.round(top)}px`);
    }
    document.body.classList.add('stage-split');
    // Una columna = otras proporciones: el texto se reajusta a cada tarjeta
    requestAnimationFrame(() => {
        fitSplitOptionText();
        fitSplitSolutionCards();
    });
}

/** Tarjeta "Top Respuestas" (numérica, anagrama, selección múltiple). */
export function insertTopAnswersCard(data) {
    insertSidebarRanking(
        rankingCardHtml(data.ranking, {
            top: '0',
            sideCss: '',
            title: _t('presenter.reveal.top_answers', null, 'Top Respuestas')
        })
    );
}

