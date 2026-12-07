/**
 * @fileoverview JSON de banco con contraseña de lanzamiento (el JSON se monta en el navegador:
 * public/js/admin/modules/bank-editor-save.js y tools.js): cifrarlo al exportar y abrirlo al importar.
 * Formato del sobre: services/launch-protection/package-cipher.js.
 */

'use strict';

const express = require('express');
const { authenticateAdmin } = require('../middlewares/auth');
const { schemas, validateBody, validateParams } = require('../validation');
const { bankExportEncryptedSchema, encryptedPackageRequestSchema } = require('../validation/launch-protection');
const launchProtectionService = require('../services/db/launch-protection.service');
const { encryptPackage, decryptPackage } = require('../services/launch-protection/package-cipher');
const { handleRouteError } = require('./helpers/RouteErrorHandler');

const router = express.Router();

/**
 * POST /api/banks/:id/export-encrypted { password, package }
 * 200 sobre cifrado. Errores: 400 datos no válidos, 403 LAUNCH_PASSWORD_INVALID,
 * 409 LAUNCH_PROTECTION_NOT_ACTIVE (sin contraseña o ya liberado: se exporta sin cifrar).
 */
router.post(
    '/api/banks/:id/export-encrypted',
    authenticateAdmin,
    validateParams(schemas.dbIdParams),
    validateBody(bankExportEncryptedSchema),
    async (req, res) => {
        const bankId = req.params.id;
        const { password } = req.body;
        try {
            if (!(await launchProtectionService.isResourceLaunchProtected('bank', bankId))) {
                return res.status(409).json({
                    error: 'El banco no tiene contraseña de lanzamiento activa',
                    code: 'LAUNCH_PROTECTION_NOT_ACTIVE'
                });
            }
            if (!(await launchProtectionService.verifyLaunchPassword('bank', bankId, password))) {
                return res.status(403).json({ error: 'Contraseña incorrecta', code: 'LAUNCH_PASSWORD_INVALID' });
            }
            const status = await launchProtectionService.getLaunchProtectionStatus('bank', bankId);
            const envelope = await encryptPackage({
                kind: 'bank',
                payloadText: JSON.stringify(req.body.package),
                password,
                releasedAt: status.releasedAt
            });
            return res.json(envelope);
        } catch (err) {
            return handleRouteError(err, res);
        }
    }
);

/**
 * POST /api/banks/import-decrypt { password, package }
 * 200 { package, launchProtection: { releasedAt } }. Errores: 400 ENCRYPTED_PACKAGE_INVALID o datos no
 * válidos, 403 PACKAGE_PASSWORD_INVALID.
 */
router.post(
    '/api/banks/import-decrypt',
    authenticateAdmin,
    validateBody(encryptedPackageRequestSchema),
    async (req, res) => {
        try {
            const { payloadText, releasedAt } = await decryptPackage(req.body.package, {
                kind: 'bank',
                password: req.body.password
            });
            return res.json({ package: JSON.parse(payloadText), launchProtection: { releasedAt } });
        } catch (err) {
            return handleRouteError(err, res);
        }
    }
);

module.exports = router;
