/**
 * @fileoverview POST /api/launch-unlock: el presentador (sin sesión del panel) manda el PIN y la
 * contraseña de lanzamiento; si acierta recibe un token para crear la sala de ese juego
 * (join-presenter-lobby con launchToken). Límite de intentos fallidos por IP y PIN.
 */

'use strict';

const express = require('express');
const { validateBody } = require('../validation');
const { launchUnlockSchema, LAUNCH_PROTECTED_RESOURCE_TYPES } = require('../validation/launch-protection');
const { validatePinForPresenter } = require('../services/db/pin.service');
const launchProtection = require('../services/db/launch-protection.service');
const { issueLaunchToken } = require('../services/auth/launch-token');
const { launchUnlockLimiter } = require('../middlewares/launch-unlock-limiter');
const logger = require('../config/logger');
const { handleRouteError } = require('./helpers/RouteErrorHandler');

const router = express.Router();
const NOT_PROTECTED_RESPONSE = Object.freeze({ isLaunchProtected: false, launchToken: null });

function isLaunchProtectedPin(pinInfo) {
    if (!LAUNCH_PROTECTED_RESOURCE_TYPES.includes(pinInfo.type)) return false;
    return launchProtection.isResourceLaunchProtected(pinInfo.type, pinInfo.id);
}

/**
 * POST /api/launch-unlock { pin, password }
 * 200 { isLaunchProtected: true, launchToken } al acertar; 200 { isLaunchProtected: false, launchToken: null }
 * si el juego no pide contraseña. Errores: 400 datos no válidos, 403 LAUNCH_PASSWORD_INVALID,
 * 404 PRESENTER_PIN_NOT_VISIBLE, 429 LAUNCH_UNLOCK_RATE_LIMITED.
 */
router.post('/api/launch-unlock', launchUnlockLimiter, validateBody(launchUnlockSchema), async (req, res) => {
    const pin = req.body.pin.toUpperCase();
    try {
        const pinInfo = await validatePinForPresenter(pin);
        if (!pinInfo.valid) {
            return res
                .status(404)
                .json({ error: 'PIN no encontrado o no visible al presentador', code: 'PRESENTER_PIN_NOT_VISIBLE' });
        }
        if (!(await isLaunchProtectedPin(pinInfo))) return res.json(NOT_PROTECTED_RESPONSE);
        if (!(await launchProtection.verifyLaunchPassword(pinInfo.type, pinInfo.id, req.body.password))) {
            logger.info('Contraseña de lanzamiento incorrecta', { pin });
            return res.status(403).json({ error: 'Contraseña incorrecta', code: 'LAUNCH_PASSWORD_INVALID' });
        }
        return res.json({ isLaunchProtected: true, launchToken: issueLaunchToken(pin) });
    } catch (err) {
        return handleRouteError(err, res);
    }
});

module.exports = router;
