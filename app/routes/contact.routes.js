/**
 * @fileoverview Ruta del formulario de contacto
 *
 * GET  /api/contact/token  → emite un desafío «Encaja la pieza en su sombra» y su token cifrado
 * POST /api/contact        → valida y envía el email al correo de contacto (CONTACT_EMAIL, panel admin)
 *
 * Sin correo de contacto (CONTACT_EMAIL vacío) las dos rutas responden 503 CONTACT_DISABLED.
 *
 * Protección antibot:
 *  1. Honeypot (campo oculto que los bots rellenan)
 *  2. Desafío visual: dos PNG generados en el servidor (sombra y pieza de una forma nueva);
 *     hay que girar la pieza hasta que encaje. Ver services/contact-captcha/rotation-puzzle.js
 *  3. Token AES-256-GCM con la respuesta y la marca de tiempo (4 s – 2 h de validez)
 *  4. Cada desafío vale para un solo intento, acierte o no (marca en Redis)
 *  5. Rate limit: 5 envíos / hora / IP y 30 desafíos / 10 min / IP
 *
 * Variables de entorno necesarias:
 *  SMTP_HOST, SMTP_PORT, SMTP_SECURE (true/false), SMTP_USER, SMTP_PASS, SMTP_FROM
 *  CONTACT_TOKEN_SECRET  (opcional, clave para cifrar los tokens)
 */

'use strict';

const express = require('express');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const rateLimit = require('express-rate-limit');
const { getRateLimitIp } = require('../middlewares/client-ip');
const runtimeConfig = require('../config/runtime-config');
const { createRotationPuzzle, isRotationCorrect } = require('../services/contact-captcha/rotation-puzzle');
const { sealChallenge, openChallenge } = require('../services/contact-captcha/challenge-seal');
const { claimChallengeOnce } = require('../services/contact-captcha/challenge-replay-guard');

const router = express.Router();

const MIN_SOLVE_MILLISECONDS = 4000;
const CHALLENGE_LIFETIME_MILLISECONDS = 2 * 60 * 60 * 1000;
const CHALLENGE_ID_BYTES = 16;

function getTokenSecret() {
    // Sin secreto propio se deriva de JWT_SECRET: es común a todos los workers
    return (
        runtimeConfig.get('CONTACT_TOKEN_SECRET') ||
        crypto.createHmac('sha256', process.env.JWT_SECRET).update('contact-token').digest('hex')
    );
}

/** @returns {string} correo que recibe los mensajes; vacío = contacto desactivado */
function getContactDestination() {
    return String(runtimeConfig.get('CONTACT_EMAIL') || '').trim();
}

/** Corta la petición con 503 si no hay correo de contacto configurado. */
function requireContactEnabled(req, res, next) {
    if (getContactDestination()) return next();
    return res.status(503).json({ error: 'El formulario de contacto no está disponible.', code: 'CONTACT_DISABLED' });
}

// ── Rate limiters ────────────────────────────────────────────────────────────
const contactLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hora
    max: 5,
    message: { error: 'Demasiados mensajes enviados. Inténtalo de nuevo en una hora.', code: 'CONTACT_RATE_LIMITED' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getRateLimitIp
});

// Dibujar un desafío cuesta unos milisegundos de CPU: se limita para que no sirva para saturar el servidor.
const challengeLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 30,
    message: { error: 'Demasiados desafíos pedidos. Espera unos minutos.', code: 'CONTACT_CHALLENGE_RATE_LIMITED' },
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: getRateLimitIp
});

// ── Desafío ──────────────────────────────────────────────────────────────────
function toPngDataUrl(pngBuffer) {
    return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}

/**
 * Crea un desafío y sella su respuesta.
 * @returns {{token: string, shadowImage: string, pieceImage: string}}
 */
function issueChallenge() {
    const puzzle = createRotationPuzzle();
    const challenge = {
        issuedAt: Date.now(),
        answerDegrees: puzzle.answerDegrees,
        challengeId: crypto.randomBytes(CHALLENGE_ID_BYTES).toString('hex')
    };
    return {
        token: sealChallenge(challenge, getTokenSecret()),
        shadowImage: toPngDataUrl(puzzle.shadowPng),
        pieceImage: toPngDataUrl(puzzle.piecePng)
    };
}

/** @returns {{answerDegrees: number, challengeId: string}|null} null si el token no vale o está fuera de plazo */
function openFreshChallenge(token) {
    const challenge = openChallenge(token, getTokenSecret());
    if (!challenge) return null;
    const ageMilliseconds = Date.now() - challenge.issuedAt;
    // Demasiado rápido para una persona, o caducado
    if (ageMilliseconds < MIN_SOLVE_MILLISECONDS || ageMilliseconds > CHALLENGE_LIFETIME_MILLISECONDS) return null;
    return challenge;
}

// ── Escape HTML para el cuerpo del email ──────────────────────────────────────
function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── GET /api/contact/token ───────────────────────────────────────────────────
router.get('/api/contact/token', requireContactEnabled, challengeLimiter, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(issueChallenge());
});

// ── POST /api/contact ────────────────────────────────────────────────────────
/**
 * Valida el formulario de contacto: honeypot, token cifrado con su tiempo y campos. El giro de la pieza
 * se comprueba después, una vez gastado el desafío.
 * @param {Object} body - Cuerpo de la petición
 * @returns {{error: string, code: string}|{challenge: {answerDegrees: number, challengeId: string}, fields: {nameStr: string, emailStr: string, messageStr: string}}}
 */
function validateContactForm({ name, email, message, token, website, privacyAccepted }) {
    // 1. Honeypot
    if (website && String(website).trim() !== '') {
        return { error: 'Solicitud inválida.', code: 'CONTACT_INVALID_REQUEST' };
    }

    // 2. Token cifrado + tiempo
    const challenge = openFreshChallenge(token);
    if (!challenge) {
        return {
            error: 'El formulario ha expirado o es inválido. Recarga la página.',
            code: 'CONTACT_FORM_EXPIRED'
        };
    }

    // 4. Campos requeridos
    if (!name || !email || !message) {
        return { error: 'Todos los campos son obligatorios.', code: 'CONTACT_FIELDS_REQUIRED' };
    }
    const nameStr = String(name).trim();
    const emailStr = String(email).trim();
    const messageStr = String(message).trim();

    if (nameStr.length > 100 || emailStr.length > 200 || messageStr.length > 5000) {
        return { error: 'Los datos superan la longitud m\u00e1xima permitida.', code: 'CONTACT_DATA_TOO_LONG' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailStr)) {
        return { error: 'Email no v\u00e1lido.', code: 'CONTACT_EMAIL_INVALID' };
    }

    // 5. Aceptación de la política de privacidad
    if (privacyAccepted !== true) {
        return { error: 'Debes aceptar la pol\u00edtica de privacidad.', code: 'CONTACT_PRIVACY_REQUIRED' };
    }

    return { challenge, fields: { nameStr, emailStr, messageStr } };
}

function sendContactEmail({ nameStr, emailStr, messageStr }) {
    const transporter = nodemailer.createTransport({
        host: runtimeConfig.get('SMTP_HOST'),
        port: runtimeConfig.get('SMTP_PORT'),
        secure: runtimeConfig.get('SMTP_SECURE') === 'true',
        auth: {
            user: runtimeConfig.get('SMTP_USER'),
            pass: runtimeConfig.get('SMTP_PASS')
        }
    });

    return transporter.sendMail({
        from: runtimeConfig.get('SMTP_FROM') || `"XiRo! Contacto" <${runtimeConfig.get('SMTP_USER')}>`,
        to: getContactDestination(),
        replyTo: emailStr,
        subject: `Contacto XiRo! de ${nameStr}`,
        text: `Nombre: ${nameStr}\nEmail: ${emailStr}\n\n${messageStr}`,
        html:
            `<p><strong>Nombre:</strong> ${escapeHtml(nameStr)}</p>` +
            `<p><strong>Email:</strong> <a href="mailto:${escapeHtml(emailStr)}">${escapeHtml(emailStr)}</a></p>` +
            `<hr><p>${escapeHtml(messageStr).replace(/\n/g, '<br>')}</p>`
    });
}

router.post('/api/contact', requireContactEnabled, contactLimiter, async (req, res) => {
    const form = validateContactForm(req.body || {});
    if (form.error) {
        return res.status(400).json({ error: form.error, code: form.code });
    }

    // 6. Un solo intento por desafío, acierte o no: así no se puede probar ángulo tras ángulo. Se gasta
    //    después de validar los campos para que un email mal escrito no obligue a resolver otro.
    const isFirstUse = await claimChallengeOnce(form.challenge.challengeId, CHALLENGE_LIFETIME_MILLISECONDS / 1000);
    if (!isFirstUse) {
        return res.status(400).json({
            error: 'El formulario ha expirado o es inválido. Recarga la página.',
            code: 'CONTACT_FORM_EXPIRED'
        });
    }

    // 7. Desafío visual
    if (!isRotationCorrect(form.challenge.answerDegrees, req.body.rotation)) {
        return res.status(400).json({
            error: 'La pieza no encaja en su sombra. Prueba con esta nueva.',
            code: 'CONTACT_CHALLENGE_INCORRECT'
        });
    }

    // 8. Envío de email
    try {
        const info = await sendContactEmail(form.fields);

        // Traza del envío para cruzarla con el registro del proveedor SMTP si el
        // correo no llega: identificador y lo que respondió el servidor. Sin datos
        // del remitente ni el mensaje (solo el destino propio, CONTACT_EMAIL).
        const logger = require('../config/logger');
        logger.info('Email de contacto enviado', {
            messageId: info?.messageId,
            accepted: info?.accepted,
            rejected: info?.rejected,
            response: info?.response
        });

        res.json({ ok: true });
    } catch (err) {
        const logger = require('../config/logger');
        logger.error('Error al enviar email de contacto', { error: err.message });
        res.status(500).json({
            error: 'Error al enviar el mensaje. Int\u00e9ntalo m\u00e1s tarde.',
            code: 'CONTACT_SEND_FAILED'
        });
    }
});

module.exports = router;
