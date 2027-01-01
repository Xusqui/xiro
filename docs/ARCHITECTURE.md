# Arquitectura de XiRo!

## Vision general

XiRo! es un juego en tiempo real con presentador y jugadores, construido sobre Node.js, Socket.IO y PostgreSQL, con Redis para sincronizacion en modo cluster. La arquitectura busca separacion estricta de responsabilidades y alta resiliencia.

## Capas

- **Domain**: reglas de negocio puras (eventos, estado/state machine, estrategias, servicios de dominio).
- **Application**: orquestacion de casos de uso, comandos y queries (CQRS).
- **Infrastructure**: detalles de integracion (Redis adapter, health, resilience, shutdown).
- **Interface**: rutas HTTP (`routes/`) y handlers de Socket.IO (`sockets/`).

## Patrones clave

- **Clean Architecture**: dependencias hacia adentro.
- **CQRS**: Commands para escritura, Queries para lectura.
- **Event-Driven**: EventBus y handlers de dominio.
- **State Machine**: flujo del juego en estados formales.
- **Strategy**: modos de juego y scoring.
- **Circuit Breaker**: proteccion ante fallos de dependencias.

## Flujo de juego (alto nivel)

1) Presentador crea sesion.
2) Jugadores se unen al lobby.
3) Inicio de juego -> preguntas -> respuestas -> scoring.
4) Resultados y cierre de juego.

Socket.IO es el canal principal de eventos, con Redis adapter para sincronizar rooms entre workers.

> **Nota — Modo Standalone (`app/public/standalone.html`)**: el backend no distingue "standalone" como concepto propio; sigue exigiendo un socket con rol presentador (unido a la room `roomId:presenter` vía `join-presenter-lobby`) para `start-game`/`next-question`, y un socket de jugador separado para responder. El frontend de Standalone abre ambas conexiones desde el mismo dispositivo — una oculta que actúa de presentador automático y otra real de jugador — para reutilizar este mismo flujo sin ningún cambio en el backend. Ver `docs/PROPMT_PREPARATORIO.md` para el detalle de esa arquitectura de doble socket.

## Componentes principales

- **Socket manager**: inicializa Socket.IO y el Redis adapter.
- **Use cases** (`application/use-cases/`): StartGame, JoinGame, SubmitAnswer, AdvanceQuestion, EndGame, ReconnectPlayer.
- **Commands / Queries** (CQRS): escritura (ImprovedStartGame, ImprovedSubmitAnswer, JoinGame) y lectura (GetGameState, GetRanking, GetPlayerStats, GetActiveSessions).
- **Servicios de dominio**: scoring, estado de respuestas, ranking.
- **Jugadores ausentes** (`sockets/utils/AbsentPlayers.js`): quien lleva más de 15 s desconectado no retrasa el revelado (Trivial e individual); `AbsenceRecheck.js` lo comprueba al acabar ese margen. Si vuelve, se le espera otra vez.
- **Sesión del jugador** (`public/js/player/player-session-storage.js`): cada pestaña guarda la suya en `sessionStorage`; `localStorage` es común a todas y solo sirve para reclamar el apodo desde una pestaña nueva. Reconectar nunca depende de `localStorage`.
- **Entrada tardía en Trivial individual** (`sockets/services/TrivialLateJoiners.js`, `sockets/handlers/trivial/TrivialLateJoin.js`): quien entra con la partida empezada va al final del orden de turnos y se le espera desde la siguiente pregunta. Se apunta en una lista de Redis propia y `getTrivialState` lo incorpora al leer, para que una jugada simultánea no lo pierda. El presentador y la TV lo reciben con `trivial-player-added`. En equipos no se aplica.
- **Páginas finales del jugador** (`public/js/player/player-game-concluded.js`): `juego-concluido.html` y `juego-finalizado-presentador.html` borran la sesión e intentan cerrar la pestaña a los 6 s. Se llega con `location.replace`: la partida no queda en el historial, condición habitual del navegador para dejar cerrar. Si una reconexión falla porque la sala ya no existe, la pestaña también pasa a la página final.
- **State machine**: fuente de verdad para `canAnswer` y `currentIndex`.

## Persistencia y cache

- **PostgreSQL**: juegos, preguntas, configuracion y datos persistentes.
- **Redis**: cache, sincronizacion y estado de sesiones.

## Observabilidad y resiliencia

- Health checks: `/live`, `/ready`, `/api/health`.
- Graceful shutdown con notificacion a clientes.
- Circuit breaker para DB.

## Estructura de carpetas (alto nivel)

```
app/
  application/      # CQRS (commands/queries), use cases, chain de middleware
  domain/           # eventos, estado (state machine), estrategias, servicios de dominio
  infrastructure/   # health, resilience (circuit breaker), shutdown
  routes/           # rutas HTTP (Express)
  middlewares/      # seguridad, auth, errores, rate limit, mantenimiento
  sockets/          # Socket.IO (manager, handlers, services, sync, utils)
  services/         # servicios transversales (DB, PDF, timer, pin-cache...)
  config/           # constantes, logger, redis, database, runtime/ui config
  ai-generator/     # integracion Groq y Gemini (generacion de preguntas)
  migrations/       # migraciones SQL + runner
  state/            # estado global en proceso (globalState.js)
```

> Para el detalle completo de subcarpetas, ver `CLAUDE.md` en la raiz del repositorio.

## Referencias internas

- CQRS y application: `app/application/README.md`
- Handlers Socket.IO: `app/sockets/handlers/README.md`
- Patrones extendidos: `docs/CQRS_PATTERN.md`, `docs/EVENT_DRIVEN_PATTERN.md`, `docs/CHAIN_OF_RESPONSIBILITY_PATTERN.md`
