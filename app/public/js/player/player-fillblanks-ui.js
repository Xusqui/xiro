/**
 * @fileoverview Renderizado de preguntas tipo fill_blanks («Completa la frase»).
 * La frase se ve con una casilla por letra en cada hueco; el jugador toca un hueco
 * y escribe con el teclado del móvil (un <input> invisible cubre las casillas). Las
 * pistas destapan letras (primera, última, central) y bajan el valor de la palabra.
 * En equipos cada hueco se comprueba al completarlo: si es correcto se bloquea y
 * aparece a todos; si no, tiembla en rojo y se vacía. Un solo ENVIAR.
 * HTML de la frase en core/fill-blanks-text.js (window.XiroFillBlanks).
 */

import { getSessionId, getPin, getHaRespondido, setHaRespondido, setCanAnswer, setCurrentSlideType } from './player-state.js?v=20260922172926';
import { setBodyHTML } from './player-streak-ui.js?v=20260922172926';
import * as state from './player-fillblanks-state.js?v=20260922172926';
import {
    joinFillBlanks,
    checkBlank,
    requestHint,
    isTeamFillBlanks
} from './player-fillblanks-team.js?v=20260922172926';
import { layoutHtml, hintButtonHtml } from './player-fillblanks-layout.js';

/** Repinta las casillas del hueco i con el estado actual */
function renderBlank(root, i) {
    const blank = root.querySelector(`.fb-blank[data-blank="${i}"]`);
    if (!blank) return;
    const s = state.getFillBlanksState();
    const letters = state.mergedLetters(i);
    const active = state.activePosition(i);
    blank.querySelectorAll('.fb-cell').forEach((cell, pos) => {
        const letter = letters[pos] || '';
        cell.textContent = letter;
        cell.classList.toggle('fb-cell--filled', Boolean(letter) && !s.fixed[i][pos]);
        cell.classList.toggle('fb-cell--hint', Boolean(s.fixed[i][pos]));
        cell.classList.toggle('fb-cell--active', pos === active);
    });
    const locked = state.isLocked(i);
    blank.classList.toggle('fb-blank--ok', locked);
    blank.classList.toggle('fb-blank--locked', locked);
    const input = blank.querySelector('.fb-input');
    if (input) {
        input.maxLength = Math.max(1, state.freeCount(i));
        input.value = s.typed[i];
        input.disabled = locked;
    }
    const button = root.querySelector(`.fb-hint-btn[data-hint="${i}"]`);
    if (button) button.outerHTML = _tHtml(hintButtonHtml(i));
}

function focusBlank(root, i) {
    const input = root.querySelector(`.fb-blank[data-blank="${i}"] .fb-input`);
    if (!input || input.disabled) return false;
    input.focus();
    return true;
}

/**
 * Lleva el foco al siguiente hueco sin completar ni bloquear a partir de `from`
 * (dando la vuelta). Si no queda ninguno, suelta el teclado para que se vea ENVIAR.
 */
function focusNextOpenBlank(root, from) {
    const total = state.getFillBlanksState().lengths.length;
    for (let step = 0; step < total; step++) {
        const i = (from + step) % total;
        if (!state.isComplete(i) && focusBlank(root, i)) return;
    }
    const active = document.activeElement;
    if (active?.classList.contains('fb-input')) active.blur();
}

function applyHint(root, hint) {
    state.addHintLetter(hint.blankIndex, hint.position, hint.letter, hint.hintCount);
    renderBlank(root, hint.blankIndex);
}

function lockBlankUi(root, blankIndex, word) {
    const wasFocused = document.activeElement === root.querySelector(`.fb-blank[data-blank="${blankIndex}"] .fb-input`);
    state.lockBlank(blankIndex, word);
    renderBlank(root, blankIndex);
    navigator.vibrate?.(30);
    if (wasFocused) focusNextOpenBlank(root, blankIndex + 1);
}

function rejectBlankUi(root, i) {
    const blank = root.querySelector(`.fb-blank[data-blank="${i}"]`);
    state.setTyped(i, '');
    if (!blank) return;
    blank.classList.add('fb-blank--wrong');
    setTimeout(() => {
        blank.classList.remove('fb-blank--wrong');
        renderBlank(root, i);
    }, 450);
}

/** Palabra completa en equipos: el servidor la comprueba */
function maybeCheck(root, i) {
    if (!isTeamFillBlanks() || !state.isComplete(i) || state.isLocked(i)) return;
    const question = state.getFillBlanksState();
    const word = state.mergedWord(i);
    checkBlank(i, word).then(ack => {
        if (!ack?.ok || state.getFillBlanksState() !== question || state.isLocked(i)) return;
        if (state.mergedWord(i) !== word) return;
        if (ack.correct) lockBlankUi(root, i, ack.word);
        else rejectBlankUi(root, i);
    });
}

function bindBlank(root, blank) {
    const i = Number(blank.dataset.blank);
    const input = document.createElement('input');
    input.className = 'fb-input';
    input.type = 'text';
    input.autocomplete = 'off';
    input.autocapitalize = 'characters';
    input.spellcheck = false;
    input.setAttribute('inputmode', 'text');
    input.setAttribute('aria-label', _t('player.fillblanks.blank_aria', { n: i + 1 }, 'Hueco {n}'));
    blank.appendChild(input);
    renderBlank(root, i);

    input.addEventListener('input', () => {
        // Solo letras (con tildes: el servidor las normaliza), en mayúsculas
        const clean = input.value.replace(/[^A-Za-zÀ-ɏ]/g, '').toUpperCase();
        state.setTyped(i, clean);
        renderBlank(root, i);
        if (!state.isComplete(i)) return;
        // El teclado avanza sin esperar a que el servidor valide la palabra del equipo.
        if (isTeamFillBlanks()) maybeCheck(root, i);
        focusNextOpenBlank(root, i + 1);
    });
    input.addEventListener('focus', () => blank.classList.add('fb-blank--focus'));
    input.addEventListener('blur', () => blank.classList.remove('fb-blank--focus'));
    input.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        const next = root.querySelector(`.fb-blank[data-blank="${i + 1}"] .fb-input`);
        if (next && !next.disabled) next.focus();
        else input.blur();
    });
    blank.addEventListener('click', () => {
        if (!input.disabled) input.focus();
    });
}

function bindHints(root) {
    root.querySelector('.fb-hints').addEventListener('click', event => {
        const button = event.target.closest('.fb-hint-btn');
        if (!button || button.disabled || button.dataset.pending) return;
        const i = Number(button.dataset.hint);
        button.dataset.pending = '1';
        requestHint(i).then(ack => {
            delete button.dataset.pending;
            if (!ack?.ok || !button.isConnected || getHaRespondido()) return;
            applyHint(root, ack);
            // Solo la pista solicitada aquí mueve el teclado, nunca la de un compañero.
            if (state.isComplete(i)) maybeCheck(root, i);
            focusNextOpenBlank(root, state.isComplete(i) ? 0 : i);
        });
    });
}

function bindTeam(root) {
    joinFillBlanks({
        onSolved: data => {
            if (root.isConnected && !state.isLocked(data.blankIndex)) lockBlankUi(root, data.blankIndex, data.word);
        },
        onHint: data => {
            if (root.isConnected) applyHint(root, data);
        },
        onSubmitted: data => window.enviarRespuestaFillBlanks(false, data.words),
        onSync: ack => {
            if (!root.isConnected) return;
            (ack.hints || []).forEach(h =>
                h.letters.forEach(l => applyHint(root, { blankIndex: h.blankIndex, ...l, hintCount: h.hintCount }))
            );
            (ack.solved || []).forEach(s => lockBlankUi(root, s.blankIndex, s.word));
            // El equipo ya envió mientras este jugador estaba fuera: envía lo mismo (si no lo hizo ya)
            if (ack.submitted && !getHaRespondido()) window.enviarRespuestaFillBlanks(false, ack.submitted.words);
        }
    });
}

/**
 * Renderiza la interfaz de pregunta tipo fill_blanks
 */
export function renderizarPreguntaFillBlanks(pregunta) {
    setHaRespondido(false);
    setCanAnswer(true);
    setCurrentSlideType('question');

    const lengths = Array.isArray(pregunta.fb_lengths) ? pregunta.fb_lengths : [];
    // La partida va en la clave: otra partida del mismo juego no hereda lo escrito
    const partida = getSessionId() || getPin();
    state.startFillBlanks(
        `xiro_fb_${partida}_${pregunta.id}_${lengths.join('-')}`,
        pregunta.question_text,
        lengths
    );

    setBodyHTML(layoutHtml(pregunta));
    const root = document.body;
    root.querySelectorAll('.fb-blank').forEach(blank => bindBlank(root, blank));
    bindHints(root);
    bindTeam(root);
    document.getElementById('fb-submit').addEventListener('click', () => window.enviarRespuestaFillBlanks(false));

    // Empezar a escribir sin tocar nada: foco en el primer hueco libre (iOS solo abre el
    // teclado tras un gesto del usuario; en ese caso basta con tocar la frase)
    focusNextOpenBlank(root, 0);
}
