/**
 * @fileoverview Prompt de «El Triángulo» (triangle): repartos reales entre tres partes.
 * prompt-markdown.js compone el Markdown; aquí solo van rol, tarea, reglas y esquema.
 */

'use strict';

const { composePrompt } = require('./prompt-markdown');

const SCHEMA = `[
  {
    "question_text": "<pregunta sobre una distribución de 3 partes con un origen verificable>",
    "type": "triangle",
    "tipo_contenido": "texto",
    "url_recurso": null,
    "time_limit": 30,
    "triangle_recipe": {
      "labels": ["<nombre ingrediente 1>", "<nombre ingrediente 2>", "<nombre ingrediente 3>"],
      "parts": [60, 30, 10],
      "source": "<de dónde sale el dato>"
    },
    "options": []
  }
]`;

const RULES = [
    'Exactamente 3 nombres diferentes de ingredientes o componentes, máximo 30 caracteres cada uno.',
    'Las tres partes son números enteros del 0 al 100 que suman EXACTAMENTE 100, en el mismo orden que los nombres.',
    'Las tres partes son el total: si hay más componentes, agrupa el resto en una de ellas o elige otro tema.',
    'El origen del dato debe ser verificable (dato verificable) y se indica en "source" (máximo 200 caracteres).',
    'No inventes cifras ni datos: usa solo información real y comprobable.',
    'Evita divisiones casi iguales (cada pregunta debe tener una parte claramente dominante o claramente pequeña).',
    'La pregunta no debe contener porcentajes.',
    'options siempre es [] y no hay justificación.'
];

/**
 * @param {string} text - Documento o tema
 * @param {number} count - Preguntas pedidas
 * @param {string} dificultad - BAJA | MEDIA | ALTA
 * @param {{ previousQuestions?: string[], mode?: 'document'|'prompt', language?: string }} [options]
 * @returns {string}
 */
function buildTrianglePrompt(text, count, dificultad, options = {}) {
    const additionalRules = [];
    if (dificultad === 'BAJA') {
        additionalRules.push('Usa distribuciones bien conocidas con diferencias grandes entre partes.');
    } else if (dificultad === 'MEDIA') {
        additionalRules.push('Usa conocimiento general cultural, con distribuciones comunes pero no obvias.');
    } else if (dificultad === 'ALTA') {
        additionalRules.push('Usa distribuciones sorprendentes o poco comunes, con datos poco conocidos.');
    }
    return composePrompt(text, {
        role: 'Eres un experto en creación de preguntas para quizzes. El usuario te indica un tema.',
        task: 'preguntas donde los jugadores deben dividir 100 entre tres partes según una receta o distribución real',
        item: 'preguntas',
        count,
        topicGuidance: ['Usa tu conocimiento para crear preguntas reales sobre el tema.'],
        rules: [...RULES, ...additionalRules],
        schema: SCHEMA,
        options
    });
}

module.exports = { buildTrianglePrompt };
