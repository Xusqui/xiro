/**
 * @fileoverview Formulario de contacto: carga el desafío «Encaja la pieza en su sombra» y envía el mensaje.
 *
 * El servidor manda dos PNG (sombra y pieza) y un token cifrado; aquí solo se gira la pieza con la
 * barra y se envía el ángulo. La respuesta nunca llega al navegador.
 */
(function () {
    let form = document.getElementById('contact-form');
    let tokenInput = document.getElementById('contact-token');
    let shadowImage = document.getElementById('captcha-shadow');
    let pieceImage = document.getElementById('captcha-piece');
    let rotationSlider = document.getElementById('cnt-rotation');
    let captchaStatus = document.getElementById('captcha-status');
    let submitBtn = document.getElementById('submit-btn');
    let errorMsg = document.getElementById('error-msg');
    let successMsg = document.getElementById('success-msg');
    let pendingRotationFrame = 0;

    function translate(key, fallbackText) {
        return typeof window._t === 'function' ? window._t(key, null, fallbackText) : fallbackText;
    }

    function showCaptchaStatus(text) {
        captchaStatus.textContent = text;
        captchaStatus.classList.toggle('hidden', !text);
    }

    function applyPieceRotation() {
        pendingRotationFrame = 0;
        pieceImage.style.transform = 'rotate(' + rotationSlider.value + 'deg)';
    }

    function scheduleRotation() {
        if (!pendingRotationFrame) pendingRotationFrame = requestAnimationFrame(applyPieceRotation);
    }

    function showChallenge(challenge) {
        tokenInput.value = challenge.token;
        shadowImage.src = challenge.shadowImage;
        pieceImage.src = challenge.pieceImage;
        rotationSlider.value = '0';
        applyPieceRotation();
        rotationSlider.disabled = false;
        showCaptchaStatus('');
    }

    /** Sin correo de contacto en el panel el formulario no sirve: se cambia por un aviso. */
    function showContactDisabled() {
        let notice = document.createElement('p');
        notice.setAttribute('data-contact-disabled', '');
        notice.className = 'text-center text-lg font-bold text-slate-700 py-8';
        notice.textContent = translate('contact.form.disabled', 'El formulario de contacto no está disponible.');
        form.classList.add('hidden');
        form.parentNode.insertBefore(notice, form);
    }

    function handleChallengeResponse(response) {
        if (response.status === 503) {
            return response.json().then(function (data) {
                if (data && data.code === 'CONTACT_DISABLED') return null;
                throw new Error('HTTP 503');
            });
        }
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
    }

    function loadChallenge() {
        rotationSlider.disabled = true;
        fetch('/api/contact/token', { cache: 'no-store' })
            .then(handleChallengeResponse)
            .then(function (challenge) {
                if (challenge) showChallenge(challenge);
                else showContactDisabled();
            })
            .catch(function () {
                showCaptchaStatus(translate('contact.form.captcha.load_error', 'Error al cargar. Recarga la página.'));
            });
    }

    function readResult(response) {
        return response.json().then(function (data) {
            return { ok: response.ok, data: data };
        });
    }

    function restoreSubmitButton() {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fas fa-paper-plane mr-2"></i>Enviar mensaje';
    }

    function showSendError(text) {
        errorMsg.textContent = text;
        errorMsg.classList.remove('hidden');
        restoreSubmitButton();
    }

    function collectPayload() {
        return {
            name: document.getElementById('cnt-name').value,
            email: document.getElementById('cnt-email').value,
            message: document.getElementById('cnt-message').value,
            rotation: parseInt(rotationSlider.value, 10),
            token: tokenInput.value,
            website: document.getElementById('website').value,
            privacyAccepted: document.getElementById('cnt-privacy').checked
        };
    }

    function handleSendResult(result, payload) {
        if (result.ok) {
            form.classList.add('hidden');
            document.getElementById('reply-email').textContent = payload.email;
            successMsg.classList.remove('hidden');
            return;
        }
        showSendError(result.data.error || 'Error al enviar. Inténtalo de nuevo.');
        // Cada desafío vale para un solo intento: tras un fallo se pide uno nuevo
        if (result.data.code === 'CONTACT_CHALLENGE_INCORRECT' || result.data.code === 'CONTACT_FORM_EXPIRED') {
            loadChallenge();
        }
    }

    rotationSlider.addEventListener('input', scheduleRotation);
    loadChallenge();

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        errorMsg.classList.add('hidden');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Enviando...';

        let payload = collectPayload();
        fetch('/api/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
            .then(readResult)
            .then(function (result) {
                handleSendResult(result, payload);
            })
            .catch(function () {
                showSendError('Error de conexión. Comprueba tu red e inténtalo de nuevo.');
            });
    });
})();
