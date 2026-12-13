/**
 * @fileoverview Esquemas de la contraseña de lanzamiento (PUT /api/launch-protection/:resourceType/:id).
 * Cada petición hace una sola cosa: poner o cambiar la contraseña (con o sin fecha), cambiar solo la
 * fecha de liberación (null la quita) o quitar la protección entera con removePassword.
 */

'use strict';

const Joi = require('joi');
const { dbIdSchema, pinSchema } = require('./primitives');

const MIN_LAUNCH_PASSWORD_LENGTH = 4;
const MAX_LAUNCH_PASSWORD_LENGTH = 128;
const LAUNCH_PROTECTED_RESOURCE_TYPES = Object.freeze(['bank', 'game', 'custom_game', 'trivial']);

const launchPasswordSchema = Joi.string().min(MIN_LAUNCH_PASSWORD_LENGTH).max(MAX_LAUNCH_PASSWORD_LENGTH);

const launchProtectionSchema = Joi.object({
    password: launchPasswordSchema,
    releasedAt: Joi.date().iso().allow(null),
    removePassword: Joi.boolean().valid(true)
})
    .or('password', 'releasedAt', 'removePassword')
    .oxor('removePassword', 'password')
    .oxor('removePassword', 'releasedAt');

const launchProtectionParamsSchema = Joi.object({
    resourceType: Joi.string()
        .valid(...LAUNCH_PROTECTED_RESOURCE_TYPES)
        .required(),
    id: dbIdSchema.required()
});

// POST /api/launch-unlock: el presentador manda el PIN y la contraseña
const launchUnlockSchema = Joi.object({
    pin: pinSchema.required(),
    password: launchPasswordSchema.required()
});

// JSON de banco que se cifra al exportar (lo monta el navegador) y archivo cifrado que se abre al importar
const bankExportEncryptedSchema = Joi.object({
    password: launchPasswordSchema.required(),
    package: Joi.object().unknown(true).required()
});

const encryptedPackageRequestSchema = Joi.object({
    password: launchPasswordSchema.required(),
    package: Joi.object().unknown(true).required()
});

// Exportar un .xirogame: la contraseña solo hace falta si el juego está protegido
const packageExportPasswordSchema = Joi.object({
    password: Joi.string().max(MAX_LAUNCH_PASSWORD_LENGTH).allow('')
});

module.exports = {
    MIN_LAUNCH_PASSWORD_LENGTH,
    MAX_LAUNCH_PASSWORD_LENGTH,
    LAUNCH_PROTECTED_RESOURCE_TYPES,
    launchPasswordSchema,
    launchProtectionSchema,
    launchProtectionParamsSchema,
    launchUnlockSchema,
    bankExportEncryptedSchema,
    encryptedPackageRequestSchema,
    packageExportPasswordSchema
};
