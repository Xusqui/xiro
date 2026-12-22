# Cierre por inactividad y botón «Terminar»

## Qué hace

Pasado el tiempo de **Configuración → Partidas → «Intervalo de limpieza de juegos inactivos»** (`GAME_CLEANUP_INTERVAL`, 15 min por defecto, de 5 min a 4 h) sin que nadie haga nada, aparece «¿Sigues ahí?» con 60 s de cuenta atrás:

- **Seguir jugando**: el contador de inactividad empieza de cero.
- **Cerrar ahora**, o nadie responde: la partida se cierra, se guarda como abandonada y se libera.

Lo ven el presentador, su mando a distancia, la TV y el jugador en solitario. Los jugadores normales no; si la partida se cierra, reciben el motivo. También cuenta para salas que nunca empezaron.

## Servidor

| Pieza | Papel |
|---|---|
| `sockets/services/InactivityMonitor.js` | Ciclo de 5 s en cada worker. Lista cerrada `ACTIVITY_EVENTS` |
| `services/SessionActivityStore.js` | Redis: ZSET `inactivity:last` y HASH `inactivity:warned` |
| `sockets/services/SessionCloser.js` | Cierre único: desconecta, guarda, invalida Redis y limpia los Maps |

- La actividad se anota en memoria y se vuelca en cada ciclo: responder no añade ninguna llamada a Redis.
- La cuenta atrás es del servidor. El navegador solo la dibuja, porque duerme los temporizadores de las pestañas ocultas.
- Un script Lua decide de forma atómica si se cierra: solo un worker lo hace, y una acción de última hora gana.
- **Evento de socket nuevo que nazca de una persona → añadirlo a `ACTIVITY_EVENTS`.** Los automáticos (latidos, relojes, reconexión) no se añaden: mantendrían viva una partida abandonada.

Eventos: `inactivity-warning {remainingMs}`, `inactivity-cleared`, `keep-session-alive` (solo sockets de la sala `<sesión>:presenter`) y `game-abandoned` con `reason: 'inactivity'`.

## Cliente

- `js/core/closing-dialog.js` + `css/closing-dialog.css`: diálogo común. `js/core/inactivity-notice.js`: aviso. Los carga `tv.html`: ES5 y CSS para Chromium 38.
- `#stage-end-btn` (`css/presenter-end.css`): botón fijo sobre la columna de jugadores. «Cerrar sala» antes de empezar, «Terminar» durante la partida. Oculto sin sesión y en el podio.
- `js/presenter/presenter-end-dialog.js`: «Terminar y ver el podio» (o el camino, en juegos con decisiones), «Cerrar sin podio» y «Seguir jugando».
