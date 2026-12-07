# Contraseña de lanzamiento

Bancos, mezclas de preguntas (`games`), juegos personalizados y Trivial pueden pedir una contraseña **para lanzarlos** (presentador, TV, standalone), con una fecha y hora opcionales a partir de las cuales ya no se pide. Ni los jugadores ni el panel del admin la piden, y no se pide cuando el recurso es fuente de otro (un banco protegido dentro de una mezcla, por ejemplo). El tipo heredado `quiz` no se protege.

## Reglas
- Contraseña opcional, de 4 a 128 caracteres, guardada solo como hash scrypt (`launch_password_hash`). Se puede cambiar o quitar, nunca leer.
- La fecha (`launch_released_at`) solo existe con contraseña (CHECK en BD). Se escribe en la hora local del navegador y se guarda en UTC. Desde esa fecha no se pide, pero la contraseña se conserva: si se mueve la fecha al futuro, vuelve a proteger.
- La escribe todo el mundo, también el dueño y los admins. Puede ponerla, cambiarla o quitarla quien puede editar el recurso (el editor dueño o un admin).
- Regla pura: `domain/services/LaunchProtectionPolicy.js`. Una fecha ilegible cuenta como sin liberar.
- El hash nunca sale de los servicios: `services/db/launch-protection-fields.js` lo cambia por `launch_password_set` en los listados y lecturas que usan `SELECT *`.

## API
- `GET /api/launch-protection/:resourceType/:id` → `{ isPasswordSet, releasedAt }`.
- `PUT /api/launch-protection/:resourceType/:id` con `{ password?, releasedAt? }` o `{ removePassword: true }`. Sin `releasedAt` se conserva la fecha; `null` la quita.
- `POST /api/launch-unlock { pin, password }` (sin sesión, para el presentador): devuelve `{ isLaunchProtected: true, launchToken }`; o `{ isLaunchProtected: false, launchToken: null }` si no pide contraseña; 403 `LAUNCH_PASSWORD_INVALID` si no acierta. Límite: 10 fallos cada 15 minutos por IP y PIN (`middlewares/launch-unlock-limiter.js`); los aciertos no cuentan.
- `resourceType`: `bank`, `game`, `custom_game`, `trivial`.

## Lanzar
1. La lista (`/api/presenter-pins`, `/api/ui-settings/standalone-games`) lleva `isLaunchProtected` para dibujar el candado.
2. `join-presenter-lobby` admite `launchToken`. `application/helpers/LaunchAuthorization.js` decide:
   - Sin protección: pasa.
   - Sesión con permiso: pasa.
   - Token válido para el PIN: pasa, y después del alta se guarda el permiso.
   - En cualquier otro caso: `join-error` con `{ reason: 'launch-password-required', code: 'LAUNCH_PASSWORD_REQUIRED' }`.
3. El token (`services/auth/launch-token.js`) es un JWT de 10 minutos ligado al PIN y firmado con una clave **derivada** de `JWT_SECRET`, para que nunca valga como token del panel.
4. El permiso de la sesión (`services/LaunchGrantStore.js`, `launch-grant:<sessionId>` en Redis) dura lo mismo que la sesión (6 h) y `SessionStore.invalidate` lo borra al cerrar la partida. Así, las reconexiones y la recuperación del presentador con el mismo `sessionId` no vuelven a pedir la contraseña; una partida nueva sí.
5. Clientes: `public/js/core/launch-unlock.js` (ES5, compartido) guarda el token por PIN en `sessionStorage` y canjea la contraseña (en un 429 devuelve los segundos de `Retry-After`).
6. La contraseña se pide al elegir el juego, dentro de su tarjeta: `public/js/core/launch-card-form.js` (ES5, `window.XiroLaunchCardForm`) abre la tarjeta en su sitio con el campo, «Comprobando…», el error con `role="alert"` y la cuenta atrás del 429; solo al acertar se pasa a elegir modo o a jugar. Una sola tarjeta abierta; Escape o Atrás del mando (461) la cierran. Estilos en `css/launch-card.css` (pastilla del candado junto al PIN, acento de cada rol). El formulario va en un cajón (`.launch-card-drawer`) que se despliega al abrir y se pliega al cerrar con `public/js/core/launch-card-motion.js` (ES5, `window.XiroLaunchCardMotion`, cargado antes que `launch-card-form.js`): los tiempos están en el CSS y el JS solo fija el alto mientras dura; al acertar se cierra al momento, y con movimiento reducido solo se funde. Tarjetas: presentador `presenter/presenter-pin-card.js`, standalone `standalone/standalone-game-card.js` (pide antes el apodo), TV `tv/tv-pin-card.js` (fila entera, foco del mando con `is-focused`).
7. La ventana de cada cliente queda de respaldo, si el token caduca antes de crear la sala: presentador `presenter-launch-password.js`, standalone `standalone-launch-password.js`, TV `tv/tv-launch-password.js` (ES5).

## Admin
`public/js/admin/modules/launch-protection-admin.js` añade el bloque «Contraseña de lanzamiento» al panel «Ajustes» de la cabecera de los cuatro editores. Solo aparece con el recurso ya guardado. La contraseña y la «Fecha de caducidad de la contraseña» se guardan con «Guardar cambios» del editor (`launch-protection-savebar.js`): cuentan como cambio y se envían antes que el resto; si no valen, no se guarda nada. «Quitar contraseña» es inmediato, tras confirmarlo.

## Exportar e importar
- Un recurso con contraseña sin liberar se exporta **cifrado** con ella. El sobre (`services/launch-protection/package-cipher.js`) es `{ format: 'xiro-encrypted', version: 1, kind, kdf: 'scrypt', salt, iv, tag, data }`, cifrado con AES-256-GCM y con el tipo autenticado. Dentro van el archivo original y la fecha.
- Un recurso ya liberado se exporta sin cifrar.
- JSON de banco: el navegador monta el JSON. `POST /api/banks/:id/export-encrypted { password, package }` lo cifra (409 `LAUNCH_PROTECTION_NOT_ACTIVE` si no hace falta). `POST /api/banks/import-decrypt { password, package }` lo abre. El banco se guarda con `launch_protection` en `POST /api/banks/save-all` (solo al crearlo, en la misma transacción), también cuando pasa por el editor para completar preguntas «Toca la imagen».
- `.xirogame`: el `GET` de exportar responde 409 `GAME_PACKAGE_PASSWORD_REQUIRED`. `POST /api/custom-games/:id/export { password }` descarga el archivo cifrado. Para importar se manda el campo `password` (422 `GAME_PACKAGE_PASSWORD_REQUIRED` si falta, 403 `PACKAGE_PASSWORD_INVALID` si no acierta). El juego y el banco que se crean quedan con la misma contraseña y fecha.

## Pruebas
`npx jest LaunchProtection launch-protection launch-token LaunchGrantStore LaunchAuthorization launch-unlock pins.launch-protected bank-package-cipher package-cipher import.launch-protection custom-game-package JoinPresenterLobbyHandler tv-launch-password`
