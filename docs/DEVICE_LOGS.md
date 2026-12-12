# Dispositivo en los logs

Cada línea de log escrita durante un evento de socket lleva dos campos para diagnosticar por tipo de dispositivo (lags, avisos, errores, comportamientos raros) sin identificar a nadie:

| Campo | Ejemplo | Qué es |
|---|---|---|
| `dev` | `ios17/safari17/mobile` | Sistema operativo, navegador (versiones mayores) y clase de dispositivo |
| `tag` | `3f9a0c1e` | Etiqueta diaria del jugador: igual durante el día, también al reconectar |

Junto a `traceId` y `socketEvent`, que ya existían. Buscar en el visor de logs o en los ficheros:

- todas las líneas de un dispositivo: `tag` = `3f9a0c1e`
- todos los avisos de un tipo de dispositivo: `dev` empieza por `android12/samsung`

## Piezas

- `app/infrastructure/observability/device-profile.js`: convierte la cabecera `User-Agent` en el perfil. Solo listas cerradas (`os`: ios, android, windows, macos, linux, chromeos, tizen, webos, other; `browser`: safari, chrome, firefox, edge, samsung, opera, other; `deviceClass`: mobile, tablet, desktop, tv, other) y versiones mayores 1-999. Nunca copia texto del UA.
- `app/infrastructure/observability/device-tag.js`: `tag = HMAC-SHA256(clave del día, playerId)`, 8 hex. La clave está en Redis (`xiro:log-tag-key:<AAAA-MM-DD>`, `SET NX`, 25 h de TTL), compartida por los workers. Si Redis falla, el worker usa una clave local ese día (las etiquetas no coinciden entre workers) y lo avisa.
- `app/infrastructure/observability/socket-observability.js`: `observeSocket` pone `dev` y `tag` en el contexto de cada evento; `runInSocketContext` hace lo mismo para `connection`, `disconnect` y `error`, que no pasan por `socket.use`.
- `app/config/logger.js` copia `dev`/`tag` del contexto a la línea y aplica `config/log-privacy.js`, que quita cualquier clave que contenga `nick` en cualquier nivel de la metadata.

## Contadores y tarjeta «Dispositivos»

Panel de salud (`/health.html`, solo administradores) → tarjeta «Dispositivos»: una fila por tipo de dispositivo con conexiones y tasas por cada 100 conexiones (reconexiones, errores de red, sin respuesta, avisos, errores), cada una con los casos reales entre paréntesis. Filas con menos de 20 conexiones atenuadas (`lowSample`). Periodo: 24 h, 7 o 30 días; filtros por sistema y navegador.

- `app/infrastructure/observability/device-stats.js`: contadores `dev × contador` (lista cerrada `COUNTERS`). El volcado y la lectura están en `counter-store.js`, compartido con la velocidad de las páginas (`PERFORMANCE.md`). Cada worker suma en memoria y vuelca a Redis cada 10 s con un solo `MULTI`: un evento nunca espera a Redis. Hash por hora `xiro:devstats:h:<AAAA-MM-DDTHH>` (49 h) y por día `xiro:devstats:d:<AAAA-MM-DD>` (31 días). Si Redis falla se descarta el lote (son estadísticas). Bajo Jest no vuelca solo.
- Qué se cuenta: `connections` y motivo de `disconnect` en `observeSocket` (`transport close` → `disconnects_closed`: cerrar o recargar la pestaña, bloquear el móvil… es como acaba casi toda conexión y no sale en la tabla; `transport error` → `disconnects_error`; `ping timeout` → `disconnects_ping`; `client namespace disconnect` → `disconnects_client`). El antiguo `disconnects_transport` mezclaba cierre y error y se ignora al leer; `reconnects` al recibir `reconnect-player`/`reconnect-presenter`; `warns`/`errors` en el logger, solo en líneas con `dev`.
- `app/infrastructure/observability/device-report.js`: tasas y anomalías. Anómalo = tasa ≥ 2× la del **resto** de dispositivos, con ≥ 20 conexiones en cada lado y ≥ 5 sucesos; si en el resto es 0, se marca sin factor. Las salidas voluntarias (`disconnects_client`) no cuentan.
- `GET /api/health/devices?period=24h|7d|30d` (`app/routes/device-stats.routes.js`): admin, Joi, 503 `DEVICE_STATS_UNAVAILABLE` si Redis falla.
- Front: `public/js/health-devices-view.js` (HTML, escapado) y `public/js/health-devices.js` (carga). Se pide al abrir, al cambiar el periodo, con «Actualizar» o al iniciar sesión (`health:authenticated`), **nunca** en el refresco periódico del panel. Textos `health.devices.*` en los 10 idiomas; estilos en `health-devices.css`.

## Rendimiento medido en el móvil (fase 3)

Segunda tabla de la tarjeta, «Rendimiento en el móvil»: mediana / p95 por tramos de cuatro tiempos, % de muestras de más de 500 ms y bloqueos por cada 100 conexiones.

- `public/js/core/client-health-stats.js`: acumula tiempos por tramos (≤100, ≤250, ≤500, ≤1000, ≤2000, >2000 ms), bloqueos (`longtask`) y segundo plano. Nunca valores sueltos.
- `public/js/core/client-health-reporter.js`: mide y envía `client-health` cada 30 s **solo en momentos tranquilos** (sin pregunta abierta sin responder ni respuesta enviándose). Solo escucha: `socket.onAny`, `visibilitychange` y `PerformanceObserver('longtask')` donde exista; sin bucles de `requestAnimationFrame`.
  - `rtt`: confirmación del propio informe (sin pings extra).
  - `delivery`: `sentAt` que añade el servidor a `new-question` (solo jugadores) contra el reloj de `server-clock` del temporizador (no se crea otro). Se descarta sin reloj sincronizado o fuera de 0-60 s.
  - `render`: de recibir `new-question` (onAny corre antes que los listeners que pintan) al siguiente fotograma.
  - `ack`: `submit-answer` enviado → confirmado (`player-answer.js` → `noteAnswerAck`).
- `public/js/player/player-health.js`: cableado (socket, estado, reloj).
- `sockets/handlers/ClientHealthHandler.js`: confirma **antes** de validar (la ida y vuelta mide la red), Joi estricto (`v: 1`, 6 tramos 0-10000, totales acotados), como mucho un informe cada 20 s por socket, y suma en `device-stats` (`rtt_0`…`render_5`, `longtask_*`, `hidden_*`, `health_reports`; `record(dev, contador, cantidad)`).
- `infrastructure/observability/device-perf.js`: mediana y p95 como tramo, % lento; `device-report.js` marca `<métrica>_slow` con la misma regla (≥ 20 muestras por lado, ≥ 5 lentas, ×2). Los bloqueos no se marcan nunca: Safari y Firefox no los miden y saldría siempre Chrome/Android.
- Vista: `public/js/health-devices-perf-view.js` (usa `XiroHealthDevicesView.helpers`). Textos `health.devices.perf.*`.

## «Salud del servidor» en el admin

Configuración → Servidor → Sistema → «Salud del servidor»: el panel de `health.html` dentro del admin, con la sesión del admin (cookie o `Bearer`; no pide credenciales). `health.html` sigue existiendo.

- `public/js/admin/modules/server-health.js`: registro en `_PARAM_SECTIONS` (`isHealth`), refresco y ciclo de vida. Lecturas encadenadas con `setTimeout` (nunca dos a la vez), cada 10 s por defecto (en pausa, 10 s, 30 s o 1 min; se guarda en `localStorage`). Se para sola al salir de la sección y no lee con la pestaña del navegador oculta.
- `server-health-tabs.js`: pestañas WAI-ARIA. Dispositivos se pide al abrirla (nunca en el refresco). Registros relee los logs en cada lectura salvo si hay metadatos abiertos.
- `server-health-summary.js`: veredicto (estado del servidor, dependencias, CPU ≥ 80 %, bucle de eventos p99 ≥ 50 ms, contenedor ≥ 85 % de su límite durante al menos 60 s) y cifras de **todo el clúster** (`health.cluster`), no del worker que responde.
- El heap de JavaScript se muestra en MB. El aviso de memoria usa las lecturas del cgroup del backend cada 30 s, descontando la caché de archivos inactiva. Sin límite medible, el aviso de memoria del contenedor queda desactivado.
- Pintado puro y escapado en `server-health-format/-overview(-more)/-trends/-logs.js`. Textos `admin.health.*` en `language_xx_admin_health.json`; el admin carga también `health` (`xiro-i18n-sections`) para las tablas de dispositivos.

## Rendimiento: no tocar las partidas

Todo lo anterior está en el camino de cada evento y cada línea de log. Medido contra la versión anterior (mínimo de 5 rondas, NAS con carga): middleware por evento sin diferencia medible (~4,3 µs, casi todo el contador Prometheus que ya existía); +0,7 µs por línea de log.

- El logger descarta al principio las líneas que ningún transporte va a escribir (Winston pasaba todas por los formatos).
- El filtro de apodos no usa `delete` (modo diccionario de V8) y no copia si no hay apodos.
- La etiqueta se memoriza por jugador y día (un HMAC por jugador, no por evento).
- Ninguna llamada a Redis en el camino de un evento; el informe se lee solo cuando un administrador lo pide.

## Reglas de privacidad

- **Nunca** guardar el User-Agent completo ni añadir más rasgos del dispositivo (resolución, GPU, fuentes, zona horaria, idioma, memoria, núcleos): convierten el perfil en huella digital.
- **Nunca** apodos en los logs. El filtro quita claves `*nick*`, pero no puede limpiar el texto: no interpolar apodos en mensajes, ni volcar estructuras cuyas claves o valores sean apodos (`game.scores`, `state.players`, `team.players`, `turnOrder`); registrar recuentos.
- **Nada en el dispositivo**: ni cookies ni localStorage para esto (art. 22.2 LSSI). El perfil sale de la cabecera que el navegador ya envía.
- La clave del día no se persiste en otro sitio ni se registra: cuando caduca, una etiqueta antigua ya no se puede relacionar con ningún `playerId`.
- Retención: la de los logs (errores 7 días, avisos 3, `config/logger.js`).
- La política de privacidad (`public/legal/privacidad.html` y `en/privacy.html`, apartado Seguridad) lo describe; si cambian los campos, actualizarla.

## Límites conocidos

- Windows 11 se presenta como Windows 10, y macOS siempre como `macos` sin versión (el UA está congelado). Desde iOS 26 el UA congela el sistema en `18_6`: con Safari se toma la versión real de `Version/N`; con Chrome o Firefox en iPhone sale `ios18` aunque sea posterior. Los iPad con iPadOS 13+ en modo escritorio salen como `macos/safari/desktop`.
- Antes de unirse a la partida no hay `playerId`, así que no hay `tag` (sí `dev`).
- Los logs fuera de un evento de socket (intervalos, sincronización entre workers) no llevan `dev` ni `tag`.
