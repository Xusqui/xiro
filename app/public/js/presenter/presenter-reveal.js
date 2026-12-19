/**
 * @fileoverview Reveal answer - Mostrar respuesta correcta con justificación y ranking.
 * Coordina el reveal; las tarjetas están en presenter-reveal-cards.js, la numérica en
 * presenter-reveal-numeric.js y la rejilla de opciones en presenter-reveal-options.js.
 */

import { getPlayersData } from './presenter-state.js?v=20260922172926';
import { isLastStep, lastStepLabel, decisionNextLabel } from './presenter-decision.js?v=20261217120000';
import { removeFloatingCards } from './presenter-utils.js?v=20260922172926';
import { updatePlayersPanel } from './presenter-players-panel.js?v=20260922172926';
import { getWordScrambleRevealHTML, revealWordScramble } from './presenter-wordscramble-layout.js?v=20260922172926';
import { revealWordSearchOnStage } from './presenter-wordsearch-layout.js?v=20260922172926';
import { revealFillBlanksOnStage } from './presenter-fillblanks-layout.js?v=20260922172926';
import { revealWordCloudOnStage } from './presenter-wordcloud-layout.js?v=20260922172926';
import { rankingCardHtml, justificationCardHtml } from './presenter-reveal-cards.js?v=20260922172926';
import { numericRevealCardHtml, markNumericAnswerRevealed } from './presenter-reveal-numeric.js?v=20260922172926';
import { revealOptionCards } from './presenter-reveal-options.js?v=20260922172926';
import { revealHotspotOnStage, hotspotRevealCardHtml } from './presenter-hotspot.js?v=20261119180000';
import { revealTriangleOnStage, showTriangleCount } from './presenter-triangle.js?v=20261207120000';
import { insertHtml, insertSidebarRanking, insertBelowTitle, enableSplitReveal, insertTopAnswersCard } from './presenter-reveal-placement.js';

/**
 * Limpiar elementos de reveal (ranking y justificación)
 * Debe llamarse antes de mostrar la siguiente pregunta
 */
export function cleanupRevealElements() {
    // Fuera el modo partido del revelado (opciones a la izquierda, solución a la derecha)
    document.body.classList.remove('stage-split');

    // Eliminar tarjeta(s) de ranking (Top 5)
    const rankingCards = document.querySelectorAll('#ranking-card');
    if (rankingCards.length > 0) {
        rankingCards.forEach(card => card.remove());
        console.log('🧹 Tarjeta(s) de ranking eliminadas:', rankingCards.length);
    }

    // Eliminar tarjeta(s) de justificación (quiz y word-scramble)
    const justificationCards = document.querySelectorAll('.justification-card, #word-scramble-reveal-card');
    if (justificationCards.length > 0) {
        justificationCards.forEach(card => card.remove());
        console.log('🧹 Tarjeta(s) de justificación eliminadas:', justificationCards.length);
    }

    const orderCard = document.getElementById('order-reveal-card');
    if (orderCard) {
        orderCard.remove();
        console.log('🧹 Tarjeta de orden eliminada');
    }

    const matchingCard = document.getElementById('matching-reveal-card');
    if (matchingCard) {
        matchingCard.remove();
        console.log('🧹 Tarjeta de matching eliminada');
    }
}

function stopQuestionAudio() {
    const audioElement = document.getElementById('question-audio');
    if (audioElement) {
        audioElement.pause();
        audioElement.currentTime = 0;
    }
}

/** Actualiza puntuaciones con el ranking y marca como fallo a quien no respondió. */
function applyRevealScores(data) {
    const playersData = getPlayersData();
    (data.ranking || []).forEach(player => {
        const entry = playersData[player.name];
        if (!entry) return;
        entry.score = player.pts;
        if (!data.review && player.streakInfo) {
            entry.answered = true;
            entry.streakInfo = player.streakInfo;
        }
    });
    // Revisión (juegos personalizados): la pregunta ya se jugó y aquí no se sabe quién
    // acertó entonces; no se marca a nadie como fallo
    if (!data.review) {
        Object.keys(playersData).forEach(nick => {
            if (!playersData[nick].answered) {
                playersData[nick].correct = false;
                playersData[nick].streakInfo = null;
            }
        });
    }
    updatePlayersPanel();
}

function revealNumeric(data, showTopAnswers) {
    insertBelowTitle(numericRevealCardHtml(window.currentQuestion, data));
    markNumericAnswerRevealed(window.currentQuestion, data);
    if (showTopAnswers) insertTopAnswersCard(data);
}

function revealWordScrambleAnswer(data, showTopAnswers) {
    const correctWord = data.correctWord || window.currentQuestion?.correct_word || '';
    revealWordScramble(correctWord);
    insertBelowTitle(getWordScrambleRevealHTML(correctWord));
    if (showTopAnswers) insertTopAnswersCard(data);
}

function revealWordSearch(data, showTopAnswers) {
    revealWordSearchOnStage(data.wordSearch);
    if (showTopAnswers) insertTopAnswersCard(data);
}

function revealFillBlanks(data, showTopAnswers) {
    revealFillBlanksOnStage(data.fillBlanks);
    if (showTopAnswers) insertTopAnswersCard(data);
}

/** Nube de palabras: sin puntuación ni Top 5; el reveal lleva la nube final. */
function revealWordCloud(data) {
    revealWordCloudOnStage(data.wordCloud);
}

function revealHotspot(data, showTopAnswers) {
    if (data.hotspot) {
        revealHotspotOnStage(data.hotspot);
        insertBelowTitle(hotspotRevealCardHtml(data.hotspot));
    }
    if (showTopAnswers) insertTopAnswersCard(data);
}

function revealTriangle(data, showTopAnswers) {
    if (data.triangle) {
        revealTriangleOnStage(data.triangle);
        showTriangleCount(data.triangle);
    }
    if (showTopAnswers) insertTopAnswersCard(data);
}

function revealMultipleChoice(data, showTopAnswers) {
    const correctIndices = data.correctIndices || [];
    // Marca correctas e incorrectas en la rejilla (estilo quiz)
    import('./presenter-multiplechoice-layout.js?v=20260922172926').then(module => {
        module.revealMultipleChoiceInGrid(correctIndices);
    });
    if (showTopAnswers) insertTopAnswersCard(data);
}

/** Quiz, encuesta, orden y matching: rejilla de opciones + Top 5 + justificación (solo quiz). */
function revealOptions(data, isInfoSlide) {
    const { isOrderQuestion, isMatchingQuestion, matchingOnBoard } = revealOptionCards(data);
    const isScoredQuiz = !data.percentages && !data.isSurvey && !isInfoSlide;

    // En el Trivial no hay puntos: la columna ya muestra los quesitos
    if (data.ranking && isScoredQuiz && window.canShowRanking && !window.isTrivialGame) {
        try {
            insertSidebarRanking(
                rankingCardHtml(data.ranking, {
                    top: '0',
                    sideCss: '',
                    title: 'Top 5',
                    emptyMessage: _t('presenter.reveal.no_scores_yet', null, 'Aún no hay puntuaciones')
                })
            );
        } catch (error) {
            console.error('❌ Error al mostrar ranking:', error);
        }
    }

    const hasJustification = data.justification && data.justification.trim() !== '';
    const showJustification = hasJustification && isScoredQuiz && !isOrderQuestion && !isMatchingQuestion;
    // Matching revelado en su tablero no necesita la mitad derecha para la solución
    if (isOrderQuestion || (isMatchingQuestion && !matchingOnBoard) || showJustification) {
        enableSplitReveal();
    }
    if (showJustification) {
        insertHtml(justificationCardHtml(data.justification));
    }
}

export function nextButtonLabel() {
    if (window.isTrivialGame) {
        return [_t('presenter.game.next_round', null, 'Siguiente Ronda'), 'fa-rotate-right'];
    }
    // Juegos con decisiones: tras un empate o sin votos, «Desempatar» o «Repetir votación»
    const decisionLabel = decisionNextLabel();
    if (decisionLabel) return decisionLabel;
    return isLastStep()
        ? [lastStepLabel(_t('presenter.game.view_ranking', null, 'Ver Ránking')), 'fa-trophy']
        : [_t('presenter.game.next_question', null, 'Siguiente Pregunta'), 'fa-chevron-right'];
}

function showNextButton() {
    const btnNext = document.getElementById('btn-next');
    if (!btnNext) {
        console.log('⚠️ btn-next no existe (probablemente ya se mostró el podio)');
        return;
    }
    const [btnText, btnIcon] = nextButtonLabel();
    btnNext.innerHTML = _tHtml(`${btnText} <i class="fas ${btnIcon} ml-2"></i>`);
    btnNext.classList.remove('hidden');
}

function displayExpiredTime() {
    window.currentSeconds = 0;
    const timer = document.getElementById('timer');
    if (timer) timer.innerText = '0';
}

export function handleRevealAnswer(data) {
    console.log('📩 reveal-answer recibido');

    // Resync the trivial flag from the authoritative server payload. The
    // window flag is reset to false on page load and is NOT restored when the
    // presenter reconnects (reconnection re-emits reveal-answer but not
    // trivial-game-started), which would mislabel the "next" button.
    if (data && data.isTrivial) {
        window.isTrivialGame = true;
    }

    removeFloatingCards();

    const slideType = window.currentSlideType;
    const isInfoSlide = slideType === 'info' || slideType === 'comment' || slideType === 'text';
    if (isInfoSlide) {
        window.canShowRanking = false;
        cleanupRevealElements();
    }

    if (data.stopAudio) stopQuestionAudio();
    applyRevealScores(data);

    clearInterval(window.timerInterval);
    if (data.timeExpired) displayExpiredTime();
    document.getElementById('countdown-overlay').classList.add('hidden');

    // Ya revelada, el botón no hace nada y confunde sobre la fase de la pregunta.
    // visibility (no display) para no mover el temporizador; la cabecera se
    // redibuja en la siguiente pregunta y el botón vuelve a aparecer.
    const revealButton = document.getElementById('btn-reveal-answer');
    if (revealButton) revealButton.style.visibility = 'hidden';

    const showTopAnswers = Boolean(data.ranking) && !isInfoSlide && window.canShowRanking && !window.isTrivialGame;
    const questionType = window.currentQuestion?.question_type;
    if (questionType === 'numeric_approximation') revealNumeric(data, showTopAnswers);
    else if (questionType === 'word_scramble') revealWordScrambleAnswer(data, showTopAnswers);
    else if (questionType === 'word_search') revealWordSearch(data, showTopAnswers);
    else if (questionType === 'fill_blanks') revealFillBlanks(data, showTopAnswers);
    else if (questionType === 'word_cloud') revealWordCloud(data);
    else if (questionType === 'multiple_choice') revealMultipleChoice(data, showTopAnswers);
    else if (questionType === 'hotspot') revealHotspot(data, showTopAnswers);
    else if (questionType === 'triangle') revealTriangle(data, showTopAnswers);
    else revealOptions(data, isInfoSlide);

    showNextButton();
}
