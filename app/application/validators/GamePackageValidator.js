/**
 * @fileoverview Validación de un paquete .xirogame (juego personalizado completo) antes de importar.
 * Reutiliza los esquemas del juego, de las preguntas de banco y de las diapositivas, y devuelve
 * TODOS los errores con su ubicación (`where`, posiciones desde 1 como en el editor), para que se
 * puedan corregir de una vez. Los bytes de cada recurso se comprueban después, al importar.
 * Formato: public/js/core/game-package.js y docs/CUSTOM_GAME_PACKAGE.md.
 */
'use strict';

const Joi = require('joi');
const GP = require('../../public/js/core/game-package');
const { LIMITS } = require('../../validation/primitives');
const { questionSchema } = require('../../validation/questions');
const { createCustomGameSchema, customGameQuestionSchema } = require('../../validation/banks-games');
const { checkDecisionTree, nodeKeyOf } = require('./game-package-decisions');
const { joiErrorFacts } = require('../../validation/error-facts');

// Base64 estándar sin saltos de línea
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
// El esquema del lienzo solo admite /uploads/ o http(s): las referencias media: se validan con
// esta ruta ficticia y se restauran después
const PLACEHOLDER_PREFIX = '/uploads/__xirogame__/';
const ALL_ERRORS = { abortEarly: false };

const envelopeSchema = Joi.object({
    format: Joi.string().required(),
    formatVersion: Joi.number().integer().min(1).required(),
    generator: Joi.string().max(100),
    exportedAt: Joi.string().max(64),
    game: Joi.object().required(),
    bank: Joi.object({
        questions: Joi.array().max(LIMITS.MAX_QUESTIONS_PER_BANK).default([])
    }).allow(null),
    items: Joi.array().items(Joi.object().unknown(true)).min(1).max(GP.MAX_ITEMS).required(),
    // Formato 2: juego con decisiones (la forma la comprueba game-package-decisions.js)
    decisionTree: Joi.object().unknown(true).allow(null),
    decisionEndTone: Joi.string().valid('calm', 'celebrate'),
    media: Joi.object().default({})
}).unknown(true);

// El PIN nunca viaja (siempre se crea uno nuevo) y las preguntas van en bank/items
const gameSchema = createCustomGameSchema.fork(['pin', 'questions'], schema => schema.strip());

const mediaEntrySchema = Joi.object({
    mime: Joi.string()
        .valid(...GP.MEDIA_MIMES)
        .required(),
    data: Joi.string().pattern(BASE64_RE).required()
}).unknown(true);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = (code, where, params) => ({ code, params: params || {}, where: where || {} });

/** Campo, opción y elemento de lienzo (desde 1) a partir de la ruta de un error de Joi. */
function pathWhere(path) {
    const where = {};
    if (path.length > 0) where.field = String(path[0]);
    if (path[0] === 'options' && Number.isInteger(path[1])) where.option = path[1] + 1;
    if (path[0] === 'slide_canvas' && path[1] === 'elements' && Number.isInteger(path[2])) where.element = path[2] + 1;
    return where;
}

/** Ubicación de una pregunta del banco: su número, el primer elemento que la usa y su enunciado. */
const questionWhere = (ctx, index) => GP.locate(ctx.pkg, { bank_question: index + 1 });

// El mensaje de Joi (español) queda de reserva; los datos del fallo permiten explicarlo en el idioma del panel
const joiParams = detail => ({ message: detail.message, ...joiErrorFacts(detail) });

function pushJoiErrors(ctx, code, error, baseWhere) {
    error.details.forEach(detail => {
        ctx.errors.push(fail(code, { ...baseWhere, ...pathWhere(detail.path) }, joiParams(detail)));
    });
}

function validateGame(ctx, game) {
    const { value, error } = gameSchema.validate(game, ALL_ERRORS);
    if (error) pushJoiErrors(ctx, 'bad_game', error, { section: 'game' });
    return value;
}

function validateQuestion(ctx, question, index) {
    const { value, error } = questionSchema.validate(question, ALL_ERRORS);
    if (!error) return value;
    const type = isObject(question) && typeof question.type === 'string' ? question.type.slice(0, 40) : undefined;
    pushJoiErrors(ctx, 'bad_question', error, { ...questionWhere(ctx, index), question_type: type });
    return value;
}

const toPlaceholder = value => {
    const key = GP.mediaKeyOf(value);
    return key === null ? value : PLACEHOLDER_PREFIX + key;
};
const fromPlaceholder = value =>
    typeof value === 'string' && value.indexOf(PLACEHOLDER_PREFIX) === 0
        ? GP.mediaRef(value.slice(PLACEHOLDER_PREFIX.length))
        : value;
const mapItemMedia = (entry, mapper) => GP.mapMedia({ items: [entry] }, mapper).items[0];

function validateSlide(ctx, entry, number) {
    const slide = mapItemMedia(entry, toPlaceholder);
    delete slide.kind;
    delete slide.question_id;
    // La clave de nodo solo cuenta con árbol (la valida game-package-decisions.js)
    delete slide.node_key;
    const { value, error } = customGameQuestionSchema.validate(slide, ALL_ERRORS);
    if (!error) return mapItemMedia({ kind: 'slide', ...value, ...nodeKeyOf(entry, ctx.hasTree) }, fromPlaceholder);
    pushJoiErrors(ctx, 'bad_slide', error, { item: number, slide_type: entry.slide_type });
    return null;
}

function validateItem(ctx, entry, i) {
    const number = i + 1;
    if (entry.kind === 'question') {
        const { index } = entry;
        if (!Number.isInteger(index) || index < 0 || index >= ctx.questions.length) {
            ctx.errors.push(fail('missing_question', { item: number }, { index }));
        }
        return { kind: 'question', index, ...nodeKeyOf(entry, ctx.hasTree) };
    }
    if (entry.kind !== 'slide' || !GP.SLIDE_TYPES.includes(entry.slide_type)) {
        ctx.errors.push(fail('unknown_item', { item: number }, { kind: entry.kind, slide_type: entry.slide_type }));
        return null;
    }
    return validateSlide(ctx, entry, number);
}

function validateMediaTable(ctx, media) {
    Object.keys(media).forEach(key => {
        if (!GP.MEDIA_KEY_RE.test(key) || mediaEntrySchema.validate(media[key]).error) {
            ctx.errors.push(fail('bad_media_entry', { media: key }));
        }
    });
}

/** Cada imagen o audio debe ser media:<clave> y la clave debe estar en la tabla. */
function checkMediaRefs(ctx, pkg, media) {
    GP.listMediaSites(pkg).forEach(({ value, where }) => {
        const located = GP.locate(pkg, where);
        const key = GP.mediaKeyOf(value);
        if (key === null) ctx.errors.push(fail('external_media', located, { value: value.slice(0, 200) }));
        else if (!Object.hasOwn(media, key)) ctx.errors.push(fail('missing_media', located, { key }));
    });
}

/** Sobre: formato, versión y forma general. Devuelve el sobre validado, o sus errores. */
function checkEnvelope(data) {
    if (!isObject(data) || data.format !== GP.FORMAT) return { errors: [fail('not_a_game_package')] };
    const { value, error } = envelopeSchema.validate(data, ALL_ERRORS);
    if (Number.isInteger(value.formatVersion) && value.formatVersion > GP.FORMAT_VERSION) {
        return { errors: [fail('too_new', {}, { version: value.formatVersion, supported: GP.FORMAT_VERSION })] };
    }
    if (!error) return { envelope: value, errors: [] };
    return { errors: error.details.map(d => fail('bad_envelope', pathWhere(d.path), joiParams(d))) };
}

/**
 * Valida un paquete .xirogame ya parseado.
 * @param {*} data - Contenido del fichero
 * @returns {{ value: Object|null, errors: Array<{code: string, params: Object, where: Object}> }}
 *   value lleva los valores normalizados y las referencias media: intactas; es null si hay errores
 */
function validateGamePackage(data) {
    const { envelope, errors } = checkEnvelope(data);
    if (!envelope) return { value: null, errors };
    const questions = envelope.bank ? envelope.bank.questions : [];
    const hasTree = envelope.decisionTree !== undefined && envelope.decisionTree !== null;
    const ctx = { errors: [], questions, pkg: envelope, hasTree };
    const game = validateGame(ctx, envelope.game);
    const bankQuestions = questions.map((q, i) => validateQuestion(ctx, q, i));
    const items = envelope.items.map((entry, i) => validateItem(ctx, entry, i));
    validateMediaTable(ctx, envelope.media);
    checkMediaRefs(ctx, envelope, envelope.media);
    const decisionTree = checkDecisionTree(envelope, ctx.errors);
    if (ctx.errors.length > 0) return { value: null, errors: ctx.errors };
    const { format, formatVersion, generator, exportedAt, media, decisionEndTone } = envelope;
    const bank = { questions: bankQuestions };
    return {
        value: {
            format,
            formatVersion,
            generator,
            exportedAt,
            game,
            bank,
            items,
            decisionTree,
            decisionEndTone,
            media
        },
        errors: []
    };
}

module.exports = { validateGamePackage };
