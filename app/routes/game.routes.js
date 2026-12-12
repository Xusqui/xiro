/**
 * @fileoverview Router principal que orquesta todos los sub-routers de la API
 * Estructura modular por dominios: uploads, banks, games, custom-games, pins, quizzes
 */

const express = require('express');
const router = express.Router();

// Importar sub-routers por dominio
router.use(require('./uploads.routes'));
router.use(require('./bank-media.routes'));
router.use(require('./media-ref.routes'));
router.use(require('./canvas-slides.routes'));
router.use(require('./canvas-slide-library.routes'));
router.use(require('./canvas-slide-theme.routes'));
router.use(require('./banks.routes'));
router.use(require('./games.routes'));
router.use(require('./custom-games.routes'));
router.use(require('./custom-game-package.routes'));
router.use(require('./launch-protection.routes'));
router.use(require('./launch-unlock.routes'));
router.use(require('./bank-package-cipher.routes'));
router.use(require('./pins.routes'));
router.use(require('./quizzes.routes'));

module.exports = router;
