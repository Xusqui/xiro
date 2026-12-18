'use strict';

/**
 * @fileoverview Prompt del mapa de caminos con IA (juegos con decisiones). La IA solo escribe la historia:
 * pasos con texto y a dónde lleva cada opción. XiRo valida el árbol, coloca los nodos y maqueta las
 * diapositivas. Va en inglés; los textos del juego, en el idioma pedido.
 */

const LANGUAGE_NAMES = { es: 'Spanish', en: 'English', fr: 'French', ca: 'Catalan', eu: 'Basque', gl: 'Galician', de: 'German', pt: 'Brazilian Portuguese', zh: 'Simplified Chinese', ja: 'Japanese' };

const EXAMPLE = JSON.stringify({
    title: 'Volcano trip',
    steps: [
        { id: 'start', type: 'slide', title: 'We leave at dawn', text: 'The group decides the route at every fork.', next: 'fork' },
        { id: 'fork', type: 'survey', question: 'Which way up?', options: [{ text: 'Along the lava flow', next: 'lava' }, { text: 'Straight to the summit', next: 'summit' }] },
        { id: 'lava', type: 'slide', title: 'The lava flow', text: 'Black rock that still feels warm.', next: 'crater' },
        { id: 'summit', type: 'slide', title: 'Straight up', text: 'Steeper, fewer stops, strong wind.', next: 'crater' },
        { id: 'crater', type: 'slide', title: 'The crater', text: 'Every path ends here.', next: null }
    ]
});

const SYSTEM_PROMPT = `You write branching stories for a live group game. The audience votes in surveys and the most voted option decides which step comes next.
Reply with ONE JSON object only, no markdown, with:
- "title": the game title, at most 60 characters.
- "steps": the steps. The first step is where the game starts. Each step has a unique short "id" and a "type":
  - "slide": "title" (at most 80 characters), "text" (at most 250 characters, may be empty) and "next" (the id of the following step, or null to end the game).
  - "survey": "question" (at most 200 characters) and 2 to 4 "options", each with "text" (at most 60 characters, never empty) and "next" (an id, or null to end the game).
Rules: branches may merge into the same step, but a path never goes back to an earlier step (no loops). Every step must be reachable from the first one. Surveys are opinions with no right answer: there are no points. Use slides to tell what happens after each choice.

Example of a valid reply:
${EXAMPLE}`;

/**
 * @param {{request: string, steps: number, language: string}} input
 * @returns {string}
 */
function buildDecisionPrompt({ request, steps, language }) {
    const languageName = LANGUAGE_NAMES[language] || LANGUAGE_NAMES.es;
    return `Request from the user: ${request}\nWrite the story in ${languageName}, with at most ${steps} steps in total and at least two surveys when it has 6 steps or more. Reply with the JSON object only.`;
}

/**
 * @param {Object} input - Lo mismo que buildDecisionPrompt
 * @param {string} problem - Por qué se rechazó la respuesta anterior
 * @returns {string}
 */
function buildRetryPrompt(input, problem) {
    return `${buildDecisionPrompt(input)}\nYour previous reply was rejected: ${problem}\nFix it and reply with the corrected JSON object only.`;
}

module.exports = { SYSTEM_PROMPT, buildDecisionPrompt, buildRetryPrompt };
