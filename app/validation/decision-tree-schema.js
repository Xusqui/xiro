/**
 * @fileoverview Esquema Joi del árbol de un juego con decisiones (custom_games.decision_tree). Solo
 * comprueba la forma: un árbol a medias (sin inicio, con destinos pendientes o nodos sueltos) se puede
 * guardar. Lo que impide lanzarlo lo decide validateDecisionTree (public/js/core/decision-tree.js).
 */
'use strict';

const Joi = require('joi');
const DT = require('../public/js/core/decision-tree');

// Igual que el límite de opciones de una pregunta y el de su texto
const MAX_NODE_OPTIONS = 6;
const OPTION_TEXT_MAX = 500;
// Margen amplio para el lienzo del editor; evita números absurdos en la base de datos
const POSITION_LIMIT = 1000000;

const nodeKeySchema = Joi.string().pattern(DT.NODE_KEY_RE);
// null es el final de la partida; sin el campo, el destino está pendiente
const destinationSchema = nodeKeySchema.allow(null);
const positionSchema = Joi.number().min(-POSITION_LIMIT).max(POSITION_LIMIT).required();

const optionSchema = Joi.object({
    text: Joi.string().max(OPTION_TEXT_MAX).allow('').required(),
    to: destinationSchema.optional()
});

const nodeSchema = Joi.object({
    x: positionSchema,
    y: positionSchema,
    next: destinationSchema.optional(),
    options: Joi.array().items(optionSchema).max(MAX_NODE_OPTIONS).optional()
}).oxor('next', 'options');

const decisionTreeSchema = Joi.object({
    version: Joi.number().valid(DT.TREE_VERSION).required(),
    start: nodeKeySchema.optional(),
    nodes: Joi.object().pattern(DT.NODE_KEY_RE, nodeSchema).max(DT.MAX_NODES).required()
});

module.exports = { decisionTreeSchema, nodeKeySchema };
