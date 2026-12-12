/**
 * @fileoverview Cuenta atrás al siguiente intento de reconexión (pantallas «Sin conexión» y
 * «Servidor reiniciando»). Sustituye al carril que recorría la pista sin decir nada: la barra se
 * llena una sola vez en el tiempo real que socket.io va a esperar y vuelve a cero al reintentar.
 *
 * El retraso lleva jitter (randomizationFactor 0.5, y debe seguir así: evita que todos los móviles
 * reconecten a la vez tras un reinicio), así que no se puede calcular: se lee envolviendo
 * `manager.backoff.duration()`, que el Manager llama justo antes de programar cada intento.
 */

const TICK_MS = 250;
const SYNCED_ATTRIBUTE = 'data-countdown-for';
const ATTEMPTING_SYNC_KEY = 'attempting';

/**
 * Estado de la barra a partir del retraso del intento y el tiempo transcurrido.
 * @param {number} delayMs - Espera total hasta el intento
 * @param {number} elapsedMs - Tiempo ya esperado
 * @returns {{fillPercent: number, secondsLeft: number}} Barra llena en % y segundos que faltan
 */
export function retryCountdownView(delayMs, elapsedMs) {
    const delay = Number(delayMs);
    if (!Number.isFinite(delay) || delay <= 0) return { fillPercent: 100, secondsLeft: 0 };
    const elapsed = Math.min(Math.max(Number(elapsedMs) || 0, 0), delay);
    return { fillPercent: (elapsed / delay) * 100, secondsLeft: Math.ceil((delay - elapsed) / 1000) };
}

/** Sustituye {nombre} por vars.nombre, como _t, para el respaldo sin traducciones cargadas. */
function interpolate(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, (placeholder, name) =>
        vars && Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : placeholder
    );
}

function defaultTranslate(key, vars, fallback) {
    return typeof globalThis._t === 'function' ? globalThis._t(key, vars, fallback) : interpolate(fallback, vars);
}

function withDefaults(options) {
    return {
        doc: options.doc || document,
        now: options.now || (() => Date.now()),
        translate: options.translate || defaultTranslate,
        startTicker: options.startTicker || (tick => setInterval(tick, TICK_MS)),
        stopTicker: options.stopTicker || (tickerId => clearInterval(tickerId))
    };
}

function forEachCountdown(doc, paint) {
    const countdowns = doc.querySelectorAll('.rc-countdown');
    for (let index = 0; index < countdowns.length; index++) {
        const countdown = countdowns[index];
        const fill = countdown.querySelector('.rc-countdown-fill');
        const label = countdown.querySelector('.rc-countdown-text');
        if (fill && label) paint(countdown, fill, label);
    }
}

/** Coloca la barra en su punto actual y la deja llenarse sola (transición CSS) hasta el intento. */
function runFill(fill, fillPercent, remainingMs) {
    fill.style.transition = 'none';
    fill.style.width = `${fillPercent}%`;
    void fill.offsetWidth; // fuerza el punto de partida antes de animar
    fill.style.transition = `width ${remainingMs}ms linear`;
    fill.style.width = '100%';
}

function paintPending(deps, pending) {
    const view = retryCountdownView(pending.delayMs, deps.now() - pending.scheduledAt);
    const remainingMs = Math.round((pending.delayMs * (100 - view.fillPercent)) / 100);
    const text = deps.translate(
        'player.session_ui.retry_countdown',
        { seconds: view.secondsLeft },
        'Siguiente intento en {seconds} s'
    );
    const syncKey = String(pending.scheduledAt);
    forEachCountdown(deps.doc, (countdown, fill, label) => {
        label.textContent = text;
        if (countdown.getAttribute(SYNCED_ATTRIBUTE) === syncKey) return;
        countdown.setAttribute(SYNCED_ATTRIBUTE, syncKey);
        runFill(fill, view.fillPercent, remainingMs);
    });
}

function paintAttempting(deps) {
    const text = deps.translate('player.session_ui.retry_attempting', null, 'Intentando reconectar…');
    forEachCountdown(deps.doc, (countdown, fill, label) => {
        countdown.setAttribute(SYNCED_ATTRIBUTE, ATTEMPTING_SYNC_KEY);
        fill.style.transition = 'none';
        fill.style.width = '0%';
        label.textContent = text;
    });
}

/**
 * Engancha la cuenta atrás al Manager de socket.io (`socket.io`). Sin `backoff` no hace nada.
 * @param {object} manager - Manager de socket.io-client 4
 * @param {object} [options] - Dependencias inyectables: doc, now, translate, startTicker, stopTicker
 * @returns {boolean} true si quedó enganchada
 */
export function watchRetryCountdown(manager, options = {}) {
    const backoff = manager && manager.backoff;
    if (!backoff || typeof backoff.duration !== 'function') return false;
    const deps = withDefaults(options);
    let pending = null;
    let tickerId = null;
    const stopCounting = () => {
        pending = null;
        if (tickerId !== null) deps.stopTicker(tickerId);
        tickerId = null;
    };
    const originalDuration = backoff.duration.bind(backoff);
    backoff.duration = () => {
        const delayMs = originalDuration();
        pending = { delayMs, scheduledAt: deps.now() };
        paintPending(deps, pending);
        if (tickerId === null) tickerId = deps.startTicker(() => pending && paintPending(deps, pending));
        return delayMs;
    };
    manager.on('reconnect_attempt', () => {
        stopCounting();
        paintAttempting(deps);
    });
    manager.on('reconnect', stopCounting);
    manager.on('open', stopCounting);
    return true;
}
