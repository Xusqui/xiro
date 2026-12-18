'use strict';

/**
 * @fileoverview Monta la historia generada (spec.js): cada diapositiva se convierte en un lienzo con el
 * diseño «statement» de las diapositivas con IA (título y texto) y pasa por importSlidePackage, como al
 * importar un .xiroslide; las encuestas se guardan en un banco nuevo, oculto al presentador y del usuario
 * que lo pide, porque toda pregunta vive en un banco. El juego no se toca: el editor recibe los
 * elementos y el árbol, y se guardan cuando el usuario pulsa «Guardar».
 */

const { buildPackage } = require('../canvas-slides/build');
const { DEFAULT_THEME } = require('../canvas-slides/themes');
const { importSlidePackage } = require('../../services/slide-package/import.service');
const { createBankWithQuestions, bankSettings } = require('../../services/db/bank.service');
const { creatorOf } = require('../../services/db/resource-ownership.service');
const { pickName, takenNames, newUniquePin } = require('../../services/game-package/import-names');
const { questionSchema } = require('../../validation/questions');
const { pool } = require('../../config/database');

const BANK_SUFFIX = ' (IA)';

/** Lienzos de las diapositivas, en su orden. */
async function slideCanvases(slides, deps) {
    if (slides.length === 0) return [];
    const pkg = buildPackage(slides.map(step => ({ layout: 'statement', title: step.title, text: step.text || undefined })), DEFAULT_THEME);
    const imported = await importSlidePackage(Buffer.from(JSON.stringify(pkg), 'utf8'), { uploadDir: deps.uploadDir, writeFile: deps.writeFile });
    // Un lienzo descartado descuadraría cada diapositiva con su paso
    if (imported.slides.length !== slides.length) throw Object.assign(new Error('Una diapositiva generada no es válida'), { code: 'AI_DECISION_INVALID' });
    return imported.slides.map(slide => slide.slide_canvas);
}

function surveyQuestion(step) {
    const draft = { questionText: step.question, type: 'survey', options: step.options.map(option => ({ optionText: option.text, isCorrect: false })) };
    const { value, error } = questionSchema.validate(draft, { stripUnknown: true });
    if (error) throw Object.assign(new Error(`Encuesta no válida: ${error.message}`), { code: 'AI_DECISION_INVALID' });
    return value;
}

/** Banco nuevo con las encuestas, en una transacción. */
async function saveSurveys(surveys, { title, language, owner, connect, pinExists }) {
    const questions = surveys.map(surveyQuestion);
    const pin = await newUniquePin({ pinExists });
    const client = await connect();
    try {
        await client.query('BEGIN');
        const base = `${title}${BANK_SUFFIX}`;
        const name = pickName(base, await takenNames(client, 'bank', base));
        const settings = bankSettings({ name, language, visible_to_presenter: false });
        const { bankId, questionIds } = await createBankWithQuestions(client, { pin, questions, settings, owner: creatorOf(owner) });
        await client.query('COMMIT');
        return { bank: { id: bankId, name, pin }, questionIds };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

function surveyItem(step, questionId, bankName) {
    const options = step.options.map(option => ({ optionText: option.text, isCorrect: false }));
    return { slide_type: 'question', question_id: questionId, question_text: step.question, question_type: 'survey', bank_name: bankName, options, node_key: step.nodeKey };
}

/**
 * @param {{title: string, steps: Array<Object>, tree: Object}} story - De parseDecisionReply
 * @param {Object} deps
 * @param {{role: string, userId: number}} deps.owner - Usuario que lo pide
 * @param {string} deps.language - Idioma del banco
 * @param {Function} [deps.connect] - Cliente pg (pool.connect)
 * @param {Function} [deps.pinExists] - Para newUniquePin
 * @param {Function} [deps.writeFile] - Para importSlidePackage (pruebas)
 * @param {string} [deps.uploadDir] - Para importSlidePackage (pruebas)
 * @returns {Promise<{items: Array<Object>, decision_tree: Object, bank: {id: number, name: string, pin: string}|null}>}
 */
async function buildDecisionGame(story, deps) {
    const connect = deps.connect || (() => pool.connect());
    const slides = story.steps.filter(step => step.type === 'slide');
    const surveys = story.steps.filter(step => step.type === 'survey');
    const canvases = await slideCanvases(slides, deps);
    const title = story.title || 'Juego con decisiones';
    const saved = surveys.length > 0 ? await saveSurveys(surveys, { ...deps, title, connect }) : { bank: null, questionIds: [] };
    const items = story.steps.map(step => {
        if (step.type === 'survey') return surveyItem(step, saved.questionIds[surveys.indexOf(step)], saved.bank.name);
        return { slide_type: 'canvas', slide_canvas: canvases[slides.indexOf(step)], node_key: step.nodeKey };
    });
    return { items, decision_tree: story.tree, bank: saved.bank };
}

module.exports = { buildDecisionGame };
