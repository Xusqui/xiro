/**
 * @fileoverview Contraseña de lanzamiento de bancos, mezclas, juegos personalizados y Trivial:
 * GET (estado) y PUT (poner, cambiar o quitar la contraseña y su fecha de liberación). Un editor
 * solo cambia sus recursos; el admin, todos. Nunca devuelve el hash ni la contraseña.
 */

'use strict';

const express = require('express');
const { authenticateAdmin } = require('../middlewares/auth');
const { validateBody, validateParams } = require('../validation');
const { launchProtectionSchema, launchProtectionParamsSchema } = require('../validation/launch-protection');
const launchProtection = require('../services/db/launch-protection.service');
const { assertEditorCanModifyResource } = require('../services/db/resource-ownership.service');
const logger = require('../config/logger');
const { handleRouteError } = require('./helpers/RouteErrorHandler');

const router = express.Router();
const LAUNCH_PROTECTION_PATH = '/api/launch-protection/:resourceType/:id';

/** Usuario cuya propiedad se comprueba: el editor; el admin (null) puede con todo. */
function resolveActorUserId(user) {
    return user?.role === 'editor' ? user.userId : null;
}

/**
 * GET /api/launch-protection/:resourceType/:id
 * 200 { isPasswordSet, releasedAt }. Errores: 400 tipo o id no válidos, 404 NOT_FOUND.
 */
router.get(
    LAUNCH_PROTECTION_PATH,
    authenticateAdmin,
    validateParams(launchProtectionParamsSchema),
    async (req, res) => {
        try {
            const { resourceType, id } = req.params;
            const status = await launchProtection.getLaunchProtectionStatus(resourceType, id);
            if (!status) return res.status(404).json({ error: 'No encontrado', code: 'NOT_FOUND' });
            return res.json(status);
        } catch (err) {
            return handleRouteError(err, res);
        }
    }
);

/**
 * PUT /api/launch-protection/:resourceType/:id
 * Cuerpo: { password?, releasedAt? } o { removePassword: true }. 200 { isPasswordSet, releasedAt }.
 * Errores: 400 datos no válidos o LAUNCH_RELEASE_WITHOUT_PASSWORD, 403 OWNER_FORBIDDEN, 404 NOT_FOUND.
 */
router.put(
    LAUNCH_PROTECTION_PATH,
    authenticateAdmin,
    validateParams(launchProtectionParamsSchema),
    validateBody(launchProtectionSchema),
    async (req, res) => {
        const { resourceType, id } = req.params;
        try {
            await assertEditorCanModifyResource(resourceType, id, resolveActorUserId(req.user));
            const status = await launchProtection.setLaunchProtection(resourceType, id, req.body);
            logger.info('Protección de lanzamiento cambiada', {
                resourceType,
                resourceId: id,
                userId: req.user?.userId,
                isPasswordSet: status.isPasswordSet
            });
            return res.json(status);
        } catch (err) {
            return handleRouteError(err, res);
        }
    }
);

module.exports = router;
