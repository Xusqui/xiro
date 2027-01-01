# Historial de versiones de XiRo!

## 3.26.x

### 3.26.3 — 2027-01-01 · `v3.26.3`
- **feat(trivial):** oscurece el tablero salvo las casillas disponibles
  - El halo de las casillas de insignia se confundía con el resaltado de las casillas a las que se puede mover. Ahora, al tirar el dado, una sombra cubre el tablero y solo quedan destapadas las casillas disponibles, con bordeblanco fijo y su letra.
  - La sombra se quita al mover la ficha, también si se elige desde el móvil.
  - Sin animaciones por casilla disponible: menos trabajo para la TV.
  - Manual del presentador actualizado en los 10 idiomas.

### 3.26.2 — 2027-01-01 · `v3.26.2`
- **fix(jugador):** reconexión, revelado, zoom en Android y entrada tardía en Trivial
  - Sesión por pestaña: una pestaña vieja de otra partida ya no borra la de la que está jugando; sin secreto de sesión se reclama el apodo.
  - Quien lleva más de 15 s desconectado no retrasa el revelado (Trivial e individual).
  - Trivial individual: quien entra con la partida empezada va al final del orden de turnos y se le espera desde la siguiente pregunta.
  - «Toca la imagen»: zoom propio con dos dedos, porque Chrome en Android desactiva el nativo en pantalla completa.
  - Páginas finales: salen del historial e intentan cerrar la pestaña a los 6 s. Si la sala ya no existe al reconectar, se pasa a la página final.
  - Manuales del jugador y del presentador en los 10 idiomas.
- **fix(jugador):** las páginas finales cargan su script con versión
  - Sin ?v=, los móviles que ya las habían visto seguían usando la copia antigua (caché de un año) y no intentaban cerrar la pestaña.
- Subida de versión

### 3.26.1 — 2027-01-01 · `v3.26.1`
- **fix(jugador):** reconexión, revelado, zoom en Android y entrada tardía en Trivial
  - Sesión por pestaña: una pestaña vieja de otra partida ya no borra la de la que está jugando; sin secreto de sesión se reclama el apodo.
  - Quien lleva más de 15 s desconectado no retrasa el revelado (Trivial e individual).
  - Trivial individual: quien entra con la partida empezada va al final del orden de turnos y se le espera desde la siguiente pregunta.
  - «Toca la imagen»: zoom propio con dos dedos, porque Chrome en Android desactiva el nativo en pantalla completa.
  - Páginas finales: salen del historial e intentan cerrar la pestaña a los 6 s. Si la sala ya no existe al reconectar, se pasa a la página final.
  - Manuales del jugador y del presentador en los 10 idiomas.
- **fix(jugador):** las páginas finales cargan su script con versión
  - Sin ?v=, los móviles que ya las habían visto seguían usando la copia antigua (caché de un año) y no intentaban cerrar la pestaña.

### 3.26.0 — 2026-12-29 · `v3.26.0`
- **feat(equipos):** equipos «Oyente» que contestan sin competir
  - Casilla «Oyente» por equipo en la pantalla de nombres y colores (presentador, con la casilla animada del panel admin, y TV). Se valida en el servidor: booleano estricto y al menos un equipo que compita. La marca sale de teamConfigs, nunca del mensaje del cliente.
  - Reglas comunes en core/listener-teams.js (UMD ES5, también en tv.html).
  - Los oyentes no entran en el ránking, el podio, el marcador en vivo, la media global ni la λ (competingScoreInputs); sus móviles lo indican y al final ven su pantalla de oyente, sin posición.
  - Trivial: no tiran el dado (fuera de turnOrder) pero ganan insignias; si un oyente las completa se avisa (trivial-listener-completed, core/listener-notice.js) y la partida sigue. Clasificación con un apartado «Oyentes» en presentador y TV.
  - Resultados guardados: los oyentes van al final de final_ranking con isListener y position null (ListenerStandings, TrivialTeamStandings); el CSV y el visor los muestran aparte. Nuevo hash CSP del visor.
  - Textos en 10 idiomas; manuales del presentador y del jugador; AGENTS.md.
  - Presentador: «Asigna un nombre y color…» y «PIN:» más legibles.
- **fix(sockets):** registrar los fallos de los envíos diferidos de BroadcastOptimizer
  - Los envíos con debounce no se esperaban: si fallaba el ránking en vivo (p. ej. Redis), quedaba una promesa rechazada sin capturar. En Jest tumbaba el test que estuviera corriendo (package-cipher). LiveRanking se carga al inicio del módulo, no dentro del temporizador.

---

## 3.25.x

### 3.25.6 — 2026-12-29 · `v3.25.6`
- **admin(fix):** Corregir error de arrastrar y soltar en el formulario de añadir un banco de preguntas nuevo

### 3.25.5 — 2026-12-29 · `v3.25.5`
- **feat(portada):** el panel del ID sustituye a la tarjeta Jugador

### 3.25.4 — 2026-12-29 · `v3.25.4`
- **feat(admin):** errores de importación precisos y traducidos
  - El servidor manda los datos de cada fallo en fields[] (validation/error-facts.js): tipo, campo, valor, longitud, límites; también en los errores de .xirogame.
  - «Importar preguntas»: un modal con una línea por fallo, sin repetir (pregunta, tipo, enunciado, opción, campo, valor y lo esperado); JSON roto con línea y columna; archivo que no es un banco detectado antes de subirlo; recursos que no se suben, con dónde y por qué.
  - Mismos textos en .xirogame, en el editor de bancos y en «Importar banco» del generador IA.
  - 100 textos admin.import.* en los 10 idiomas; manual del admin, paso 5.

### 3.25.3 — 2026-12-28 · `v3.25.3`
- **feat(admin):** Intro crea el banco en «Importar preguntas»
  - Intro en el PIN crea el banco igual que el botón «Crear banco de preguntas»; durante la composición de un IME (japonés, chino) no envía.
  - Al subir el archivo JSON el foco pasa al PIN, así Intro crea el banco sin buscar el botón (también al arrastrar el archivo).
  - Un segundo Intro o doble clic mientras se guarda no crea otro banco.
  - Manual del administrador (10 idiomas): el paso de crear el banco menciona Intro.

### 3.25.2 — 2026-12-28 · `v3.25.2`
- **feat(admin):** «Importar preguntas», quedarse en la vista tras crear el banco y corregir textos en alemán

### 3.25.1 — 2026-12-26 · `v3.25.1`
- **feat(tv):** selector de juegos en tres secciones (Destacados, Más jugados, Catálogo)
  - Igual que el presentador: destacados y ránking arriba con su insignia, y los filtros (Trivial, Personalizados, Juegos, Bancos, Todos) solo en el Catálogo. ES5 y CSS de época para webOS 3.5. Textos en 10 idiomas, manual del admin y docs/FEATURED_GAMES.md.

### 3.25.0 — 2026-12-26 · `v3.25.0`
- **feat(presentador):** juegos destacados, ránking «Más jugados» y correo de contacto editable
  - Hasta 4 juegos destacados (solo el admin), «Más jugados» (top 8) y Catálogo con filtros (Trivial, Personalizados, Juegos, Bancos, Todos) en el presentador y el modo solitario
  - Casilla «Destacar» en los ajustes de cada juego, diálogo del quinto y bloque en Configuración → Interfaz; el editor ve el correo al que pedirlo (mailto)
  - CONTACT_EMAIL editable en Correo / Contacto; vacío desactiva el formulario de contacto
  - Migraciones 20261226000001 (featured_games, triggers, game_kind/game_id) y 20261226000002 (session_game_ref: el ránking busca el juego por el ID de sesión)
  - Textos en 10 idiomas, manuales del admin y del presentador, docs/FEATURED_GAMES.md
  - EOF
- **Music:** separa los datos de los villancicos en music-carols-data.js

---

## 3.24.x

### 3.24.11 — 2026-12-26 · `v3.24.11`
- **Music:** Añadir posibilidad de música navideña (opcional)

### 3.24.10 — 2026-12-24 · `v3.24.10`
- **fix(trivial):** iluminar las casillas después de que se pare el dado
  - Desde que el servidor sortea el número, el tablero mostraba las casillas antes de que el dado del jugador llegara a su cara
  - Quien tira recibe el número al momento; el presentador, la TV y los demás jugadores, 1,5 s después, con el dado ya parado
  - El aviso se descarta si mientras tanto la ficha se movió o la partida se cerró
  - El número lo sigue sorteando el servidor

### 3.24.9 — 2026-12-24 · `v3.24.9`
- **fix(portada):** mostrar la tarjeta TV en navegadores anteriores a Chromium 93
  - El modo «Solo en dispositivos antiguos» solo miraba CSS Grid y backdrop-filter, que Chromium 76-92 ya tiene: la tarjeta quedaba oculta aunque el presentador no funciona en esas versiones. Ahora también cuenta como antiguo el navegador sin Object.hasOwn.

### 3.24.8 — 2026-12-23 · `v3.24.8`
- **fix(pdf):** descarga automática de la imagen de Chrome en instalaciones nuevas
  - La imagen está en el perfil «pdf» y Compose no la baja con el resto. Se intentaba descargar al exportar, con un límite de 35 s, y el PDF fallaba.
  - El updater la descarga en segundo plano al arrancar, o al exportar si falta mientras se descarga, el panel avisa de que se está preparando (10 idiomas)
  - Una descarga fallida se reintenta en la siguiente exportación
  - Las instalaciones existentes con imágenes tienen que renovar el updater: docker compose pull updater && docker compose up -d updater

### 3.24.7 — 2026-12-23 · `v3.24.7`
- **fix(seguridad):** sesiones, subidas, sockets y permisos de la IA
  - Cambiar o restablecer la contraseña cierra las demás sesiones de la cuenta
  - El mando remoto comprueba en la base de datos que la cuenta siga siendo admin
  - Reconectar como presentador exige el sessionSecret
  - El límite de conexiones usa la IP que añade el proxy, no la que escribe el cliente
  - Las subidas y las imágenes de personalización se validan por sus bytes
  - /uploads/ solo sirve ficheros multimedia
  - Solo un admin puede cambiar la configuración de la IA
  - Un intento de entrar rechazado ya no modifica los equipos de la sala
  - Elegir equipo solo vale para el propio jugador
  - Al desplegar, todos los usuarios del panel tienen que iniciar sesión de nuevo.

### 3.24.6 — 2026-12-22 · `v3.24.6`
- **fix(lint):** el generador de globales reconoce también «root.X = …»
- **feat(partidas):** aviso antes de cerrar por inactividad y botón de terminar siempre visible
  - Aviso «¿Sigues ahí?» con cuenta atrás de 60 s en presentador, mando, TV y modo solitario: cerrar o seguir jugando
  - Intervalo de inactividad por defecto: 15 minutos
  - Botón fijo «Terminar» / «Cerrar sala», sin palabra de confirmación
  - El panel comprueba el rango de los valores antes de guardar
  - Textos en 10 idiomas, manuales y docs/INACTIVITY_CLOSE.md

### 3.24.5 — 2026-12-22 · `v3.24.5`
- **fix(standalone):** Ajuste automático del tamaño del enunciado y de las respuestas

### 3.24.4 — 2026-12-20 · `v3.24.4`
- **fix(decisiones):** títulos de diapositivas libres en el mapa, editor sin caché vieja y node_key al editar el mapa nombra cada diapositiva libre por su texto con rol de título o el más grande.
  - custom-decisions.js importa el mapa con rutas literales para que assetVersioning les ponga la versión del contenido.
  - Aplicar una diapositiva libre editada o convertida conserva su node_key.
- **feat(decisiones):** paradas nombradas por su pregunta o diapositiva en el mapa y en el resumen del camino
  - Regla compartida del título de una diapositiva libre (core/slide-canvas-title.js): rol de título o letra más grande.
  - El resumen del camino nombra cada parada con su pregunta o diapositiva; «Paso N» solo sin título.
  - custom-decisions.js importa el mapa con rutas literales para que assetVersioning les ponga la versión.
  - Aplicar una diapositiva libre editada o convertida conserva su node_key.

### 3.24.3 — 2026-12-20 · `v3.24.3`
- **feat(admin):** «Tono del final» como radio en fila en vez de lista desplegable
  - Sobrio y Celebración en una fila de radios: anillo gris grueso; la opción elegida pinta anillo, punto y texto con el color del editor.
  - Radios nativos invisibles pero enfocables (flechas, foco visible, grupo con nombre para lectores de pantalla); sin animación con movimiento reducido.
  - En un panel estrecho el grupo baja entero sin apilar las opciones. Hoja nueva admin-decision-tone.css.

### 3.24.2 — 2026-12-20 · `v3.24.2`
- **fix(trivial):** arreglos de las partidas de prueba y de la revisión del 19 de diciembre
  - Los autoguardados ya no vacían el registro ni pisan una partida ya cerrada
  - El ganador se declara una sola vez aunque lo detecten dos rutas a la vez
  - El presentador olvida la sesión al terminar y recupera el tablero al recargar
  - Sin apodos en los logs de fin de partida
  - El dado lo sortea el servidor; el giro termina aunque el navegador no avise
  - En equipos, quien tiró recupera sus casillas al reconectar
- **fix(logs):** no volcar los apodos del lobby en los logs de entrada
  - El logger quita los campos *nick*, pero tres logs de la entrada al lobby
  - volcaban la lista entera de apodos con otros nombres:
  - «Players in lobby after join» (playersInLobby, JoinGameCommand)
  - «JoinGameUseCase result» (playersInLobby, JoinLobbyHandler)
  - «Emitting player-joined event» (players, JoinLobbyHandler)
  - Se quitan las listas y quedan solo los recuentos. Los mensajes join-success y player-joined que reciben los clientes no cambian.
- **feat(decisiones):** rehacer el resumen del camino y añadir el tono del final por juego
  - La decisión es el título de cada parada y la pregunta, el contexto; «Final» en la última, porcentaje de votos y solo las excepciones.
  - Cada parada con el color de la tecla elegida; versión compacta desde 5 pasos; aparición escalonada (webOS y movimiento reducido).
  - Panel oscuro propio en presentador y TV, con el nombre del juego; la TV traduce «Mostrar juegos» y quita «Anterior» al terminar.
  - Móvil: «Tu voto» en cada paso (por id de opción, también tras reconectar; se descarta si el servidor lo rechaza, aunque el rechazo llegue ya en la pregunta siguiente), aviso de fin y botón «Salir». Sin columna de puntos en estos juegos.
  - Ajuste «Tono del final» (sobrio o celebración): migración, validación, panel, música del presentador, .xirogame y skill /xiro.

### 3.24.1 — 2026-12-19 · `v3.24.1`
- **fix(partidas):** arreglos de las partidas de prueba del 18 y 19 de diciembre
  - Pausa, puntuaciones y guardado:
  - Pausar el temporizador congela también el bonus por tiempo: se calcula con el tiempo efectivo de la pregunta, no con el reloj de pared.
  - El ranking se envía con marca de tiempo y con las puntuaciones de Redis, así un worker no pisa un ranking nuevo con uno antiguo.
  - La autoguarda ya no inserta una segunda fila en game_sessions cuando un worker no encuentra el id de la sesión.
  - El podio por equipos y el guardado usan las puntuaciones de Redis con dos decimales; antes se redondeaban a uno antes de la media (1221,3 en vez de 1221,2 con equipos de 3 y 1).
  - El aviso de respuesta corrupta en Redis ya no lleva el apodo en el log.
  - Jugador:
  - El ranking y el revelado que llegan durante la animación de racha se pintan al terminarla.
  - Al reconectar en plena partida por equipos el móvil recupera el modo equipo: en «Completa la frase» ve los huecos resueltos, el envío del compañero y el resultado si ya se reveló.
  - Tras pedir una pista el teclado vuelve a la siguiente casilla vacía.
  - Las tarjetas de equipo ponen tantas columnas como quepan y no partenlos nombres: si la palabra no cabe, baja la letra.
  - Retoques de anagrama, ordenar y encuesta múltiple.
  - Presentador:
  - La insignia de racha se actualiza al revelar y desaparece para quien no contestó.
  - En «Ordenar» la explicación general es solo la de la pregunta, no la de un elemento al azar.
  - El círculo del temporizador llega a 0 y revela solo; los porcentajes de encuesta no se salen de la tarjeta.

### 3.24.0 — 2026-12-18 · `v3.24.0`
- **fix(admin):** el panel no deja guardar un CORS_ORIGIN que te dejaría fuera
- **feat(presenter):** los filtros del selector de juegos explican qué contiene cada uno
- **fix(admin):** la ayuda de CORS_ORIGIN y ALLOWED_ORIGINS aclara que van con https://
- Subida de versión no commiteada con el script
- **feat(custom-games):** juegos con decisiones
  - En un juego personalizado, la opción más votada de una encuesta decide el paso siguiente, como un árbol de decisión.
  - Árbol en custom_games.decision_tree y node_key por elemento (migración 20261217000001_add_decision_tree.sql); reglas puras en core/decision-tree.js y DecisionPathPolicy. No se puede abrir la sala ni empezar hasta que el árbol esté completo.
  - Motor: game.questions crece con los pasos jugados; el catálogo va en game.decisionTree. Segunda votación como un paso más, y elección del presentador si hay empate.
  - Coordinación entre workers con Redis: orden de navegación (SET NX + Lua, revisión global) y decisiones guardadas. Las claves llevan la sesión y la hora de inicio, así que un ID de sesión reutilizado no hereda nada de la partida anterior.
  - Editor «Mapa de metro» en el admin (carga bajo demanda), creación con IA (POST /api/ai-generator/decision-paths), modo solitario, «Camino» en resultados, CSV y visor, y .xirogame formato 2 solo para juegos con árbol.
  - Presentador, TV (ES5), móvil y standalone muestran el paso decidido.
  - Documentación: docs/DECISION_GAMES.md, SLIDE_NAVIGATION.md, READMEs, AGENTS.md, CLAUDE.md, manuales e instrucciones en los 10 idiomas.
- **feat(decisiones):** mejorar la edición y navegación del mapa de caminos
  - Incorporar casilla de inicio y conectores de entrada dinámicos
  - Actualizar las conexiones en tiempo real durante el arrastre
  - Evitar superposiciones entre nodos
  - Trazar caminos ortogonales que rodean obstáculos
  - Añadir flechas direccionales y octógonos rojos de final
  - Permitir zoom con rueda del ratón y trackpad
  - Permitir borrar nodos con Supr y Retroceso, con deshacer y rehacer
  - Actualizar documentación y traducciones en 10 idiomas

---

## 3.23.x

### 3.23.2 — 2026-12-15 · `v3.23.2`
- **fix(admin):** el panel no deja guardar un CORS_ORIGIN que te dejaría fuera
- **feat(presenter):** los filtros del selector de juegos explican qué contiene cada uno
- **fix(admin):** la ayuda de CORS_ORIGIN y ALLOWED_ORIGINS aclara que van con https://

### 3.23.1 — 2026-12-14 · `v3.23.1`
- **fix(admin):** el logo elegido cambia a la vez en todos los workers
  - Guardar otra edición avisa a los demás workers por cache-invalidate
  - La versión de los módulos cambia junto con el dibujo del logo
  - La nieve rehace su lienzo una vez por fotograma al cambiar el tamaño de la ventana

### 3.23.0 — 2026-12-14 · `v3.23.0`
- **style(admin):** cada sección del panel Ajustes de los editores tiene su propio fondo
- **style(admin):** las secciones del panel Ajustes de los editores van hundidas sobre un fondo propio
- **feat(admin):** ediciones del logo de XiRo!, con una navideña y nieve opcional
  - El logo se elige en Configuración → Interfaz y cambia en todas las páginas
  - La edición navideña trae nieve en la portada y en el presentador antes de la partida, con su casilla para quitarla
  - Añadir una edición: dos SVG y una ficha en logo-editions.js

---

## 3.22.x

### 3.22.13 — 2026-12-14 · `v3.22.13`
- **fix(admin):** la portada no pide las listas de partidas a los editores

### 3.22.12 — 2026-12-14 · `v3.22.12`
- **fix(admin):** entrar directo con la sesión guardada aunque la página ya haya cargado
  - El panel esperaba a DOMContentLoaded para comprobar la sesión. Si el script llegaba después de ese evento (por ejemplo, con Rocket Loader de Cloudflare), no la comprobaba y volvía a pedir usuario y contraseña.
- **feat(acceso):** aviso en 10 idiomas al entrar por http sin dominio ni https.
  - Al abrir XiRo! por http con una IP o localhost, el servidor muestra una página que explica que hace falta un dominio válido con HTTPS, con enlace al dominio configurado si existe. No aparece si la dirección está autorizada en CORS_ORIGIN ni detrás de un proxy.
- **fix(admin):** las salas sin empezar se distinguen en las partidas en curso
  - En la página principal y en «Juegos en curso» ponen «En el lobby, sin empezar» en lugar de «En sala», en los 10 idiomas. La hora de inicio aparece cuando empieza la partida.

### 3.22.11 — 2026-12-13 · `v3.22.11`
- **Skill /xiro:** crear juegos completos (.xirogame) con diapositivas y preguntas
- **feat(admin):** juegos en curso muestran la hora de inicio y si son con sala o en modo solitario
  - standalone.html marca su sala con isStandalone. El marcador de sala en Redis y la partida guardan playMode, que se sincroniza entre workers, así que la sala sale como solitaria también antes de empezar. active-sessions devuelve startedAt desde gameStartTime (antes salía null en memoria y la hora del último guardado en Redis).

### 3.22.10 — 2026-12-13 · `v3.22.10`
- **fix(admin):** Partidas en curso alineadas y Juegos en curso traducida, con insignias que no se desbordan
- **feat(presenter):** el nombre del juego en grande y el PIN en pequeño en las tarjetas
- **feat(tv):** el nombre del juego en grande y el PIN en pequeño en las tarjetas
- **fix(auth):** el límite de intentos cuenta por persona también detrás de Cloudflare
- **fix(auth):** los términos pendientes no gastan intentos y un usuario malformado no da error 500
- **fix(auth):** recuperar contraseña responde sin esperar al correo ni revelar si la cuenta existe

### 3.22.9 — 2026-12-13 · `v3.22.9`
- **feat(admin):** barajar o no las preguntas del banco y ajustes por secciones en los cuatro editores

### 3.22.8 — 2026-12-13 · `v3.22.8`
- **fix(ai-generator):** Completa la frase sale siempre con corchetes, nunca con marcadores {{n}}

### 3.22.7 — 2026-12-13 · `v3.22.7`
- **fix(docker):** quitar npm y Yarn de la imagen final y subir PM2 a 7.1.4

### 3.22.6 — 2026-12-13 · `v3.22.6`
- **fix(install):** instalar la versión pedida con --version y añadir ejemplos al README

### 3.22.5 — 2026-12-13 · `v3.22.5`
- **feat(install):** escuchar en la red local por defecto y aplicar --mode sobre una instalación existente
- **feat(install):** no abrir el puerto a la red en equipos con IP pública

### 3.22.4 — 2026-12-12 · `v3.22.4`
- **fix(install):** usar volúmenes de Docker Desktop en macOS

### 3.22.3 — 2026-12-12 · `v3.22.3`
- **fix(install):** admitir ARM64 y Docker Desktop en macOS

### 3.22.2 — 2026-12-12 · `v3.22.2`
- **docs(player):** explica cómo instalar XiRo! en iPhone
- **images:** Preparación para crear imágenes para procesadores ARM64 y AMD64

### 3.22.1 — 2026-12-12 · `v3.22.1`
- **docs:** complemento de PowerPoint marcado como obsoleto
- **chore:** eliminar el complemento de PowerPoint
- **chore:** eliminar /api/all-games, sin uso desde que se retiró el complemento

### 3.22.0 — 2026-12-12 · `v3.22.0`
- **perf:** carga agrupada, listas con esqueleto y velocidad de usuarios reales
  - Scripts y textos agrupados al servir, Brotli precomprimido y precarga de módulos
  - Imágenes del manual en WebP y SVG del camaleón aligerados
  - Guardado y fusión de bancos con consultas en lote
  - Conversión de documentos en un hilo aparte
  - Registro de peticiones y consultas lentas
  - Velocidad de las páginas en «Salud del servidor» y presupuestos de carga
- **perf:** módulos del jugador y del presentador en un solo fichero
  - esbuild junta los módulos ES al servirlos, con vuelta a los sueltos si falla
  - Música y podio 3D en su propio fichero, bajo demanda
  - Presupuestos de carga ajustados
  - fix: presenter-game-info contaba las preguntas del Trivial en una tabla inexistente

---

## 3.21.x

### 3.21.5 — 2026-12-12 · `v3.21.5`
- **feat(player):** fondo verde, pantalla completa, webapp en iPhone y esperas honestas
  - Fondo del jugador y de juego-concluido: verde del logo oscurecido (.player-field en common.css); entrada (ID, apodo, reintentos) en verde de acción camaleon-600.
  - Pantalla completa al pulsar INGRESAR/UNIRSE en móviles táctiles que la admiten (Android, iPad); Safari de iPhone no tiene la API.
  - Webapp en iPhone: apple-touch-icon con la «X!», nombre «XiRo!», barra de estado translúcida, theme-color verde y márgenes de safe-area.
  - Espera del equipo: un círculo por compañero que se rellena con ✓ al responder, en lugar de los puntos que latían sin parar.
  - Reconexión: cuenta atrás al siguiente intento real de socket.io (lee el retraso con jitter de backoff.duration) en lugar del carril indeterminado; textos nuevos en los 10 idiomas.

### 3.21.4 — 2026-12-09 · `v3.21.4`
- **chore(deps):** corrige vulnerabilidades de npm audit
  - npm audit fix: cross-spawn (crítica) y engine.io (alta, producción)
  - override ws ^8.23.1 para socket.io-client (alta, solo tests)
  - quedan 24 avisos moderados de glob en Jest 29 y ESLint 8, sin arreglo compatible
- **Contact Form:** Modificar el capcha, algo más difícil para bots. Sistema propio de XiRo.

### 3.21.3 — 2026-12-08 · `v3.21.3`
- **fix(ai-generator):** Completa la frase con corchetes y de 1 a 3 huecos variados
  - La pantalla de resultado y el JSON descargado muestran la frase con las palabras entre corchetes, no con los marcadores internos {{n}}.
  - Los lotes siguientes reciben las frases ya hechas con corchetes; con {{n}} la IA copiaba el marcador y el parser descartaba esas frases.
  - El prompt prohíbe {{n}}, [] y ___, pide mezclar frases de 1, 2 y 3 huecos y usa de ejemplo «La infección por [Helicobacter] [pylori] provoca más del 90% de las úlceras [duodenales]».

### 3.21.2 — 2026-12-08 · `v3.21.2`
- **docs(manual presentador):** describe el menú de tres puntos en Controles
- **docs(manual jugador):** capturas de cinco tipos en «Cómo responder»
  - Añade las capturas que faltaban de Encuesta de selección múltiple, Nube de palabras, Completa la frase, Toca la imagen y Triángulo (pantallas reales del jugador, 1260x2736) y enlaza cada tarjeta con su imagen. Completa la frase ya apuntaba a img-fill-blanks.jpg, pero el fichero no existía.
- **docs(manual-admin):** documenta las opciones del panel que faltaban, en 10 idiomas
  - Herramientas: subpestañas nuevas Música, Salud del servidor, Datos legales y Actualizaciones; Partidas añade «Tiempo límite por pregunta» y «Máximo de jugadores sin licencia de editor»; Conexión añade «Reconexión del presentador».
  - Acceso y Roles: tarjeta «Página de inicio», pestañas Preguntas/Usuario/Config, «Cargar preguntas», «Generador IA» y buscador por nombre o PIN en cada lista.
  - Bancos: portada y «Ruta o URL» en multimedia; diapositivas de texto/imagen, vídeo, libre e instrucciones, pie y «Dónde añadir»; tarjeta «Diapositivas libres» (editor, temas, biblioteca, .xiroslide, IA).
  - Tipos de juego: pool «Sin cantidad fija» y tarjeta «Contraseña de lanzamiento».
  - Exportar / Importar: tarjeta «Juego completo (.xirogame)».
  - i18n-core.js carga los ficheros manual_admin_tools_{musica,salud,legal,actualizaciones}.

### 3.21.1 — 2026-12-08 · `v3.21.1`
- **feat:** documenta los 13 tipos de pregunta y unifica los nombres «Triángulo» y «Respuesta múltiple»
  - Documentación de la nube de palabras y del Triángulo:
  - README y README_ES: 13 tipos de pregunta, filas word_cloud y triangle, y los proveedores de IA actuales (Groq, Gemini, OpenAI y Ollama).
  - AGENTS.md, docs/HOWTO_SLIDES.md (tema triangle) y docs/CSS_GUIDE.md (triangle.css, word-cloud.css y fonts.css en cada página).
  - Página de instrucciones: tarjetas de Emparejar, Toca la imagen y Triángulo.
  - Manual del admin: sopa de letras, Completa la frase, Toca la imagen y Triángulo.
  - Textos nuevos en los 10 idiomas.
  - common.css: clases de color de las tarjetas; la de la nube de palabras usaba border-b-indigo-500 y text-indigo-500, que no existían.
  - Skill /xiro: banco-schema.json al día y bank.mjs acepta y valida word_cloud y triangle; banco.md y SKILL.md hablan de 13 tipos.
  - Nombres:
  - «El Triángulo» pasa a «Triángulo» en código, interfaz, PDF, IA, docs y traducciones (sin artículo en cada idioma).
  - multiple_choice se llama «Respuesta múltiple» en todas partes, con un único nombre por idioma: selector del editor, generador de IA, insignia, presentador, instrucciones, manuales, ayuda de puntos aleatorios, animación howto, PDF y prompt.
  - El rótulo del móvil en respuesta múltiple se traduce con la clave nueva player.multiple_choice.strip (antes salía en español en todos los idiomas).
  - PDF: «Pueden haber» pasa a «Puede haber».
  - Colores:
  - Generador de IA: el Triángulo en rosa (pink-50 / pink-700), como en el selector.
  - Juegos personalizados: insignia del Triángulo en plum-700 con texto blanco (fondo del jugador, contraste 8,2:1).

### 3.21.0 — 2026-12-08 · `v3.21.0`
- **feat(instalación):** instalador en un comando desde GitHub y plantilla única.
- **fix(instalación):** crea las carpetas montadas antes de arrancar (probado en Docker de Synology)

---

## 3.20.x

### 3.20.1 — 2026-12-08 · `v3.20.1`
- **feat(licencias):** límite configurable para juegos de editores sin licencia
  - Nuevo ajuste UNLICENSED_EDITOR_MAX_PLAYERS en Configuración → Partidas (10 jugadores + presentador por defecto, se aplica en caliente). Solo cuenta con licencia de sitio; sin ella sigue el tope fijo de 11.
  - «Mi licencia» muestra el número configurado ({max} en los 10 idiomas).
  - Los juegos de una cuenta de editor borrada mantienen el límite de editor sin licencia (owner_deleted); el contenido antiguo del admin sigue sin límite y el exento sigue liberado.

### 3.20.0 — 2026-12-07 · `v3.20.0`
- **feat(player):** rediseña las pantallas de reconexión del móvil
  - Las cuatro pantallas de reconexión del jugador comparten una tarjeta
  - blanca sobre el plum de juego, con borde verde del rol Jugador y el
  - camaleón de cada estado asomando por arriba:
  - Recarga en mitad de la partida: camaleón corriendo.
  - Conexión perdida: camaleón con lupa y apodo en pastilla.
  - Servidor reiniciando: camaleón obrero (antes se salía de la pantalla).
  - Respuesta sin enviar: camaleón mareado y tecla «Reintentar» (antes no tenía estilos).
  - Vista única en player-reconnect-view.js: escapa todos los textos,
  - solo acepta identificadores de acción de la lista y se anuncia con
  - role="alert". Con prefers-reduced-motion se paran los gestos y el
  - carril solo cambia de opacidad.
  - Se borran las reglas que ya no se usaban de jugador-base.css y
  - jugador-effects.css.
- **feat(triangle):** nuevo tipo de pregunta «El Triángulo»
  - Se reparte el 100 % entre tres ingredientes colocando un punto dentro
  - de un triángulo; se puntúa por cercanía a la receta.
  - Móvil, presentador, TV y modo individual, incluido el Trivial.
  - Al revelar: repartos anónimos, media de la sala y receta real.
  - Editor, importación y exportación, PDF y generador de IA.
  - Diapositiva de instrucciones con locuciones en 10 idiomas y tarjeta en el manual del jugador.
  - Migración 20261207000001_add_triangle_question.sql.
  - Corrige además que en modo equipos el detalle de la respuesta no
  - incluía el toque de «Toca la imagen».
- **fix(tv):** recupera la compatibilidad de tv.html con webOS 3.5
  - Chromium 38 no admite let/const en modo estricto y la TV no llegaba a cargar el listado de juegos. Los scripts que carga tv.html vuelven a ES5, se sustituyen Object.assign y fetch, y game-intro.css gana los prefijos -webkit-.
- **fix(portada):** muestra las tarjetas y el fondo en webOS 3.5

---

## 3.19.x

### 3.19.0 — 2026-12-07 · `v3.19.0`
- **chore(brand):** escribe la marca como «XiRo!» en textos, correos y documentación
  - Sustituye «XIRO!» y «Xiro!» por «XiRo!» en páginas, i18n (10 idiomas), textos howto, correos de cuenta y contacto, aviso de telemetría, título del export de logs, complemento de PowerPoint, páginas legales, scripts y documentación.
  - La cabecera del CSV de resultados sigue siendo «XIRO! - Resultados de partida»: el visor la usa para reconocer el fichero y los CSV ya exportados deben seguir abriéndose.
  - Actualiza el hash CSP del script inline de xiro-results-viewer.html.
- **style:** aplica el formato del editor a HTML, JS e i18n
  - Solo espacios y saltos de línea: atributos y etiquetas reflujados, llaves con espacios, salto de línea final en los JSON de i18n.
  - Comprobado sin cambios de contenido: JS idénticos token a token, JSON idénticos como objetos, HTML sin cambios en atributos ni pre; en <style> solo se reparten selectores.
  - Sube el xiro-results-viewer.html reformateado que corresponde al hash CSP que ya está en security.js (a55ff80b); sin él, el navegador bloqueaba el script del visor.
- **feat(launch):** contraseña de lanzamiento opcional en bancos, mezclas, juegos personalizados y Trivial
  - Contraseña (hash scrypt) y fecha de caducidad opcionales por recurso, con migración 20261206000001_add_launch_protection.sql. Solo se pide al lanzar desde presentador, TV y standalone; nunca a los jugadores ni en el admin.
  - POST /api/launch-unlock con limitador propio: canjea la contraseña por un token de lanzamiento. join-presenter-lobby exige ese token o un permiso por sesión en Redis.
  - La lista de juegos muestra un candado. La contraseña se pide dentro de la propia  tarjeta, que se despliega y se pliega con animación (core/launch-card-form.js y launch-card-motion.js; ES5 para la TV y movimiento reducido respetado).
  - Admin: bloque «Contraseña de lanzamiento» en «Ajustes» de los cuatro editores. La contraseña y la «Fecha de caducidad de la contraseña» se guardan con «Guardar cambios» del editor; quitarla es inmediato.
  - Las exportaciones de recursos protegidos van cifradas con la contraseña.
  - Textos en los 10 idiomas y documentación en docs/LAUNCH_PASSWORD.md.

---

## 3.18.x

### 3.18.5 — 2026-12-05 · `v3.18.5`
- **fix(banks):** Banco en uso con lista traducida y recortada; escapar rechazos del borrado

### 3.18.4 — 2026-12-04 · `v3.18.4`
- **feat(game-package):** formato .xirogame y validador con errores ubicados
- **feat(game-package):** exportar juego personalizado como .xirogame
- **feat(game-package):** importar .xirogame (servidor y diálogo del admin); guardar la puntuación de la selección múltiple
- **fix(banks):** identifica los juegos que impiden borrar un banco

### 3.18.3 — 2026-12-02 · `v3.18.3`
- **fix:** importar JSON con preguntas «Completa la frase»
  - El import del admin envía options: [] y el esquema de fill_blanks exigía
  - al menos una palabra, así que la frase con corchetes se rechazaba con
  - «La frase necesita al menos una palabra entre corchetes». Ahora una lista
  - vacía deja que fillBlanksQuestionRule saque las palabras de los corchetes.
- **fix:** soltar archivos sobre el texto de las zonas de arrastre del admin
  - Firefox y Safari lanzan los eventos de arrastre sobre el nodo de texto,
  - que no tiene closest(): el drop solo funcionaba en el borde o el icono.
  - Pasar a un hijo de la zona ya no apaga su resaltado.
  - «Importar archivo» de las diapositivas libres pasa a berenjena sólida con
  - borde discontinuo y el aviso «o arrástralo y suéltalo aquí» (10 idiomas).

### 3.18.2 — 2026-12-01 · `v3.18.2`
- **docs(legal):** menciona el registro del código de XiRo! en España

### 3.18.1 — 2026-12-01 · `v3.18.1`
- **fix:** libera el estado de las partidas cerradas
- **fix:** avisa por uso sostenido de memoria del contenedor
- **feat:** iniciar Chrome bajo demanda para exportar PDF

### 3.18.0 — 2026-12-01 · `v3.18.0`
- **Standalone:** el abandono ya no se pierde al cerrar la página
  - Al cerrar o recargar la página se enviaba abandon-game y se cortaba la conexión en el mismo instante. Socket.IO procesa cada evento un instante después y descarta los que llegan con el socket ya desconectado, así que a veces el abandono se perdía y la sesión seguía abierta 15 minutos (HEPATO-2743 en producción, 30-11-2026). Ahora, al cerrar la página, abandonOnUnload() envía el abandono y deja que el navegador cierre la conexión.
- **Visor de resultados:** sin datos del idioma, la lista de números no sale en inglés
- **Salud del servidor:** dispositivos en los logs, rendimiento de los móviles y panel en el admin
  - Los logs de socket llevan el tipo aproximado de dispositivo (dev: sistema, navegador y versión principal de listas cerradas, nunca el User-Agent completo) y una etiqueta diaria (tag: HMAC del playerId con una clave en Redis que caduca a las 25 h). El logger quita cualquier campo de apodo, y se han limpiado los mensajes que interpolaban apodos o volcaban estructuras con apodos.
  - Contadores agregados por tipo de dispositivo (conexiones, reconexiones, motivo de desconexión, avisos, errores) en memoria, volcados a Redis cada 10 s. Los móviles miden su latencia, la llegada y el pintado de cada pregunta, la confirmación de respuestas y los bloqueos, y lo envían por tramos cada 30 s solo en momentos tranquilos (client-health). GET /api/health/devices da tasas por cada 100 conexiones y marca lo que dobla al resto. Medido: sin coste apreciable en el camino de las respuestas.
  - Nueva sección Configuración → Servidor → «Salud del servidor»: el panel de health.html en la consola clara del admin, con la sesión del admin, refresco solo con la sección abierta y visible, y pestañas Resumen / Dispositivos / Registros. Textos en los 10 idiomas.
  - assetVersioning: el hash de los JSON de i18n se fijaba una vez por proceso; con varios workers, i18n-core.js podía quedar en caché un año con una versión vieja dentro (claves en crudo en castellano). Ahora se recalcula en caliente, no se sirve immutable si el ?v= no coincide con el contenido y la URL de i18n-core.js cambia una vez para descartar las copias malas.
  - Visor de resultados: sin datos del idioma, Intl.ListFormat ya no enumera en inglés.
  - Política de privacidad (es/en) actualizada.

---

## 3.17.x

### 3.17.11 — 2026-11-30 · `v3.17.11`
- **Actualizaciones:** historial completo de versiones
  - Botón «Historial de versiones» en la cabecera de la tarjeta de versión, visible haya o no actualización pendiente.
  - Abre el modal de novedades en modo lectura: todas las versiones hasta la última de Docker Hub, la instalada marcada con «Estás aquí» y sin botón de actualizar. Si GitHub no responde, enlaza a CHANGELOG.md.
  - GET /api/admin/update/history (solo admin): getHistory reutiliza la descarga y la caché en Redis del historial; sin versión nueva conocida, llega hasta la instalada.
  - _uclMountOverlay: montaje del modal compartido por novedades e historial.
  - Textos en los 10 idiomas.
- **Juegos personalizados:** insertar en una posición y repetir preguntas
- **Resultados:** el resumen de preguntas guarda el question_id
- **Visor de resultados:** evolución de las preguntas repetidas

### 3.17.10 — 2026-11-30 · `v3.17.10`
- **Resultados:** las partidas abandonadas guardan lo jugado
  - Al abandonar, la fila del autoguardado se sobrescribía sin preguntas ni
  - ranking, y con las respuestas en memoria del worker del presentador. En
  - Standalone el jugador va por otro socket (a menudo otro worker), así que
  - el visor de resultados no mostraba ninguna respuesta.
  - AbortedSessionSave: guardado 'aborted' con respuestas y puntuaciones de Redis, preguntas y ranking (también equipos y Trivial); actualiza la fila del autoguardado.
  - Lo usan el abandono y la expiración del presentador, que antes no guardaba nada.
  - SessionSnapshot: resumen de preguntas y fusión de respuestas y puntuaciones compartidos por autoguardado, fin de partida y abandono. Las partidas completadas recuperan la frase de «Completa la frase» y las palabras de la sopa de letras.
- **Standalone:** emparejar muestra la columna izquierda en bancos mezclados
  - En los juegos de mezcla de bancos el texto de las opciones llega como
  - option_text. El renderer de emparejar solo leía optionText o text, así
  - que la columna izquierda salía con las etiquetas en blanco. Ahora usa
  - el helper común optionText(), como los demás tipos del standalone.
- **Partidas:** carreras entre dispositivos y workers corregidas
  - Cada respuesta indica a qué pregunta responde (questionIndex y, en Trivial, questionEpoch); el servidor rechaza las que llegan con la pregunta ya cambiada.
  - Salir y volver con el mismo apodo ya no suma puntos otra vez en la misma pregunta.
  - Quien entra a mitad de partida puntúa, pero la pregunta no le espera.
  - Dos altas a la vez con el mismo apodo: solo entra una (reserva en Redis).
  - Una sola solución por pregunta aunque coincidan el temporizador, el botón Revelar y la última respuesta, también entre workers.
  - Los temporizadores de una pregunta ya pasada no revelan la actual; reanudar dos veces no deja dos temporizadores.
  - Doble «¡EMPEZAR!» desde dos dispositivos: una sola partida.
  - Una sola fila de game_sessions por partida aunque revelen workers distintos.
  - Equipos: un worker reiniciado no da por respondida la pregunta.
  - Trivial: tirada, movimiento y categoría de uno en uno por sala.
  - La sincronización sin época ya no mueve la pregunta en curso.
  - Una petición repetida (idempotencia) recibe su respuesta.
  - El bloqueo de respuesta dura 2 h y aguanta pausas largas.
  - Una desconexión de un socket ya sustituido no desconecta al jugador.

### 3.17.9 — 2026-11-29 · `v3.17.9`
- **Equipos:** hasta 10 y elección de equipo legible en el móvil
  - 10º equipo en color marrón, «Lobos» por defecto, traducido a los 10 idiomas.
  - Presentador: selector de número de equipos en dos filas, 2-5 y 6-10.
  - La TV sugiere los nombres de equipo del admin, con los 10 por defecto del presentador como respaldo.
  - Jugador: la elección de equipo ya no se sale por la derecha; con 7 o más equipos los botones se compactan y la lista hace scroll si no cabe.
  - Sin hover pegado en móvil.
- **Presentador:** lobby que se adapta a salas llenas
  - Modo equipos: columna de QR y rejilla de equipos a toda altura, con los chips ajustados para que quepan todos. Modo individual: con muchos jugadores pasa a la misma columna de QR y, si hace falta, baja la letra de los chips (mínimo 12 px).

### 3.17.8 — 2026-11-29 · `v3.17.8`
- **Intro:** la «o» del logo aparece hueca hasta que entra el borde blanco

### 3.17.7 — 2026-11-29 · `v3.17.7`
- Mascota 3D animada en contacto, créditos y about
- Fuegos artificiales más ligeros: límite de frames, resolución adaptativa y fundido en un relleno
  - Ritmo compartido (core/frame-pacer.js): ~60 fps en pantallas de 120/144 Hz saltando refrescos enteros; el podio 3D lo usa también (60 fps en movimiento, 30 quieto).
  - Resolución interna adaptativa (fireworks/quality.js): solo baja si se pierden frames, nunca por debajo del equivalente a 1080p, y vuelve a subir tras 5 s sin tirones.
  - Lienzo principal: borra solo la zona dibujada en el frame anterior.
  - Estelas opacas (podio clásico): un solo relleno negro por frame en vez de dos. Raster medido: 4K 12,8 a 0,75 ms; 1440p dpr2 22,8 a 1,6 ms.
  - fireworks.js partido en sound, simulation y render; la simulación no cambia (mismo orden de partículas y operaciones).
  - Corregido: el listener de resize se registraba sin enlazar (TypeError en cada resize) y destroy() no lo quitaba. Ahora con debounce de 150 ms.
  - README: tirones en Safari a pantalla completa con monitor de refresco variable (fijar 60 Hz).

### 3.17.6 — 2026-11-28 · `v3.17.6`
- **Juegos personalizados:** etiqueta de tipo también en quiz, encuesta, emparejar y nube de palabras

### 3.17.5 — 2026-11-28 · `v3.17.5`
- **Presentador:** el logo del selector de juegos vuelve a la pantalla principal

### 3.17.4 — 2026-11-28 · `v3.17.4`
- **Hojas de fondo:** SVG simplificado y versionado automático de SVG en JS y CSS
  - hojas3.svg: quitados los escalones de píxel y las muescas del trazado automático; curvas reajustadas (de 5990 a unos 2700 nodos, de 286 a 98 KB) con los mismos ids, matrices y transform-origin para la animación.
  - assetVersioning: también versiona los SVG nombrados en literales de .js (fetch('/images/x.svg')) y en url() de .css, sustituyendo el ?v= escrito a mano; el hash del JS/CSS incluye el de esos SVG, así un SVG nuevo cambia la URL del fichero que lo usa (servido immutable). La lógica está en middlewares/svgAssetRefs.js.

### 3.17.3 — 2026-11-28 · `v3.17.3`
- **Logo de personalización:** tamaño relativo a la pantalla
  - Los topes en píxeles fijos (140x60, 32 en jugador) hacían el logo
  - diminuto en pantallas grandes y enorme en pequeñas. Ahora usan vmin
  - con clamp(); el valor en vmin plano queda de respaldo para webOS 3.5.

### 3.17.2 — 2026-11-28 · `v3.17.2`
- **Nube de palabras:** Slider de palabras por jugador en el editor
  - Sustituye el desplegable por un slider de 1 a 5 con relleno ámbar
  - El número de palabras se muestra a la derecha y se actualiza al arrastrar

### 3.17.1 — 2026-11-28 · `v3.17.1`
- **Nube de palabras:** Imagen de la nube y palabras por jugador en el visor de resultados
  - El detalle de la pregunta muestra la imagen de la nube junto a la lista de palabras
  - Cada jugador guarda las palabras que envió, y se ven al desplegarlo
  - Letra proporcional al recuento: más diferencia entre la más y la menos escrita
  - Bots: 48 palabras distintas y la mitad comparte una para que siempre sea la mayor.

### 3.17.0 — 2026-11-28 · `v3.17.0`
- **Música:** El doblaje del tema en los clímax respeta el instrumento elegido
  - En los clímax, cada nota de la melodía se doblaba a la octava siempre con
  - trompetas, y la melodía sonaba a metales fuera cual fuera el instrumento
  - elegido en el panel de administración. Ahora solo usa trompetas si la
  - melodía es de metales. Con piano u otro instrumento con muestras dobla
  - ese mismo instrumento. El lead sintetizado solo da una nota a la vez y
  - ya no se dobla, para no cortar el tema.
- **Nube de palabras:** Nuevo tipo de pregunta word_cloud
  - Cada jugador envía de 1 a 5 palabras en un solo mensaje y forman una nube en directo en presentador y TV. Quien ya ha enviado ve la nube en su móvil; el cierre se adelanta cuando todos han terminado. Incluye migración (max_words y word_cloud_results), filtro de palabras vetadas en 10 idiomas, ocultar a mano, editor, JSON formato 2, IA, PDF, visor de resultados, bots, instrucciones animadas con voz y textos en 10 idiomas. Fuera del Trivial.

---

## 3.16.x

### 3.16.5 — 2026-11-27 · `v3.16.5`
- **Skill /xiro:** Crear bancos de preguntas con el esquema de XiRo
  - Nuevo comando bank (valida con las reglas del prompt de IA y de
  - validation/questions.js), references/banco.md, copia de schema.json
  - sincronizada por sync-xiro y comprobada en el selftest.
- Editor de juegos personalizados: Colores en los botones Tema y Deshacer tema
  - El botón Tema usa un degradado teal con texto claro (contraste AA, también
  - el nombre del tema y las muestras). Deshacer tema pasa de blanco a teal muy
  - claro, como botón secundario.

### 3.16.4 — 2026-11-25 · `v3.16.4`
- **Widget de métricas:** Iniciar sesión como admin antes de leer /api/health y /api/metrics
  - El widget de Scriptable llamaba a las dos rutas sin token y el servidor
  - registraba un 401 NO_TOKEN en cada refresco. Ahora pide una cuenta admin
  - la primera vez, la guarda en el Keychain de iOS, inicia sesión con
  - /api/admin-login y envía el JWT como Bearer. Vuelve a iniciar sesión
  - antes de que caduque el token y reintenta una vez si recibe un 401.
- **Health:** Agregar en /api/health las cifras de todos los workers PM2
  - Jugadores, partidas, salas y memoria eran solo del worker que respondía.
  - Cada worker publica en su entrada de WorkerRegistry los sockets de jugador
  - que tiene conectados y los ids de las salas donde está el presentador.
  - /api/health devuelve el agregado en el campo cluster, que une los ids sin
  - repetir porque activeGames y players se replican entre workers.
- **Widget de métricas:** Rediseño con estado global, camaleón y 10 idiomas
  - Titular con el primer problema concreto y 4 cifras del cluster. El color
  - solo marca estado. Muestra los últimos datos atenuados cuando no hay
  - conexión. Diseños para los tamaños pequeño, mediano y grande y para la
  - pantalla de bloqueo. Al tocarlo abre el detalle en Scriptable. Mascota
  - según el estado (PNG generados desde los SVG de chamaleon, porque iOS no
  - dibuja SVG).

### 3.16.3 — 2026-11-24 · `v3.16.3`
- **IA:** Registrar en el log los tokens de entrada, salida y totales de cada llamada
  - Groq, Gemini y Ollama dejan una línea info con el consumo de cada llamada correcta. En Gemini los tokens de razonamiento cuentan como salida y se indican aparte.
- **Música:** Partir las factories de music-settings y music-theory para cumplir max-lines-per-function
  - Cada módulo pasa a tener dos factories en el mismo fichero. La API exportada, los cargadores y el global XiroMusic no cambian.
- **IA:** Descartar justificaciones y pistas que superan el límite de guardado
  - Si el modelo colaba su razonamiento en la justificación, /api/banks/save-all rechazaba el banco entero. El límite de la pista pasa a LIMITS.HINT_MAX.
- **IA:** Añadir ChatGPT (OpenAI) como proveedor con API key
  - Nuevo cliente de Chat Completions (gpt-6-luna por defecto, razonamiento bajo) y helper HTTPS compartido con Groq. OpenAI va en el panel IA, en el respaldo (Groq → Gemini → OpenAI → Ollama) y en la canción con IA, cuya ruta usa ahora la lista de proveedores de ai-config. Traducciones en 10 idiomas y AI_SETUP.md actualizado.

### 3.16.2 — 2026-11-24 · `v3.16.2`
- **Hotspot:** Añadir preguntas hotspot a schema.json y al prompt para IA

### 3.16.1 — 2026-11-24 · `v3.16.1`
- **Mezcla de bancos:** Añadir un botón nuevo para añadir bancos en la parte de abajo para no tener que estar subiendo y bajando la pantalla cuando hay muchos bancos para mezclar

### 3.16.0 — 2026-11-23 · `v3.16.0`
- Auditoría visual revisada
- **Música:** Añadir pianos a la reproducción de la melodía
- **Music:** Añadir progresión de acordes personalizada para la música de XiRo! en el panel de administración.
- **Música:** canción con IA (acordes, tempo y motivo) y compartir en ABC
  - Tarjeta «Crear con IA»: texto libre -> tónica, modo, 8 compases, tempo y motivo melódico, con selector de proveedor y de modelo Ollama (POST /api/ai-generator/music-song, callLLMOptions, format json en Ollama)
  - song.motif: motivo propio (music-motif.js) que sustituye al generado en el tema A; validado en los ajustes y pasado por planSection
  - Tarjeta «Compartir (ABC)»: exportar, importar, descargar y arrastrar .abc (parser y exportador propios, sin dependencias)
  - 41 claves i18n en 10 idiomas, CSS y globales de ESLint
  - Quita los label sr-only que estiraban el scroll de la pestaña

---

## 3.15.x

### 3.15.3 — 2026-11-22 · `v3.15.3`
- **JSON de bancos formato 2:** todas las imágenes y audios, cada recurso una sola vez
  - Tabla media con referencias media:<clave> (portada, recurso, enunciado, opciones)
  - POST /api/upload/bank-media (multer, binario; tipo y tamaño por bytes)
  - question_image_url y option_image_url se exportan e importan
  - schema.json y prompt de la IA externa al formato 2 (10 idiomas)
  - Se retira embedded-image y el formato antiguo con image_data

### 3.15.2 — 2026-11-21 · `v3.15.2`
- Instrucciones animadas para la pregunta HotSpot y READMEs
  - Tema howto `hotspot` («Toca la imagen»): escena con casa en SVG, pin propio, área y panel de ejemplo, en howto-hotspot{,-ui,-text}.js.
  - 80 clips de voz (8 por idioma, 10 idiomas) en audio/howto/hotspot.
  - Registrado en HowToSlideValidator, selector del editor, presentador.html y tv.html; estilos .howto-hs-* en howto.css.
  - README, README_ES, HOWTO_SLIDES y QUESTION_TYPES: 11 tipos de pregunta.

### 3.15.1-e — 2026-11-21 · `v3.15.1e`
- **README:** proxy inverso en TerraMaster y UGREEN; app/logs en la instalación desde código fuente

### 3.15.1-d — 2026-11-21 · `v3.15.1d`
- Cambiadas las instrucciones de instalación nuevamente

### 3.15.1-b — 2026-11-21 · `v3.15.1b`
- **.env.example:** obligatorio arriba y aviso; APP_BIND comentado por defecto; README de instalación desde código fuente reescrito

### 3.15.1-a — 2026-11-21 · `v3.15.1a`
- Instalación desde código fuente: instrucciones reescritas, APP_BIND, node_modules y permisos en macOS

### 3.15.1 — 2026-11-21 · `v3.15.1`
- Instalación desde código fuente: crear app/node_modules antes de arrancar

### 3.15.0 — 2026-11-21 · `v3.15.0`
- Instalación desde código fuente: rutas relativas en docker-compose.yml, sin XIRO_ROOT

---

## 3.14.x

### 3.14.16 — 2026-11-21 · `v3.14.16`
- **Actualizador:** acepta una versión igual o posterior a la pedida
  - waitForBackend exigía la versión exacta y, si :latest había avanzado mientras tanto, esperaba hasta agotar el tiempo y acababa en rollback con la versión nueva funcionando. isAtLeast en updater/version.js; backendReady la usa.

### 3.14.14 — 2026-11-21 · `v3.14.14`
- Secretos generados en el primer arranque (volumen xiro_secrets)
  - Servicio secrets que crea DB_PASSWORD, REDIS_PASSWORD, JWT_SECRET y UPDATER_TOKEN con app/scripts/generate-secrets.js. Adopta los valores del .env existente y nunca rota. Postgres, Redis, backend, backup y updater los leen con *_FILE. ecosystem.config.js carga config/env.js antes de copiar los secretos a PM2. UPDATER_TOKEN_FILE en env.js. README, .env.example y docs/SECRETS.md actualizados.

### 3.14.13 — 2026-11-21 · `v3.14.13`
- **Bug:** Faltaba una clave en todos los idiomas salvo en Español: admin.login.error_rate_limit_15m

### 3.14.12 — 2026-11-21 · `v3.14.12`
- Temporizador del jugador sincronizado con el presentador, chincheta SVG y envío automático en «Toca la imagen»
  - Temporizador informativo en el móvil: píldora con anillo a la izquierda de la barra del apodo (la derecha es del logo personalizado), solo en pantallas de pregunta y oculta al responder. El presentador es la fuente de verdad: publica «muestro N desde el instante T» en hora del servidor (presenter-timer-sync) al empezar, cada 5 s, al pausar y al reanudar; presentador y móvil miden su desfase con clock-sync. El servidor valida la marca (solo el presentador, Joi, pregunta actual, límite por socket) y la reenvía como timer-sync. No decide el cierre de la pregunta. Docs en docs/PLAYER_TIMER.md; etiqueta accesible en los 10 idiomas.
  - «Toca la imagen»: el toque propio es una chincheta roja en SVG (images/hotspot-pin.svg) con la punta en el punto tocado. Al agotarse el tiempo se envía la chincheta puesta, en partida (blocked-answer + lateAnswer en el servidor) y en solitario (temporizador local).
  - Solitario: muestra la intro de partida (logo y cuenta atrás) en lugar de «Preparando tu partida».

### 3.14.11 — 2026-11-20 · `v3.14.11`
- **Editor:** usar una imagen o un audio por ruta o URL, sin subirlo otra vez
  - Junto a cada botón de subir (Toca la imagen, contenido multimedia, imagen del
  - enunciado, opciones y portadas) hay un campo «ruta o URL».
  - Una ruta de /uploads se usa tal cual si el fichero existe y su contenido es del tipo y tamaño que admite ese sitio. Así el mismo mapa sirve para muchas preguntas.
  - Una URL de otra web se descarga una vez (solo IP públicas, plazo y tamaño máximo) y se guarda con el hash del contenido como nombre, porque la CSP solo enseña imágenes del propio servidor.
  - Nunca SVG. El audio se reconoce por sus bytes (MP3, WAV, OGG, WebM).
  - Textos en los 10 idiomas.
- Arrastrar y soltar en todas las subidas del admin
  - Nuevo helper attachFileDrop (con modo delegado por selector para bloques
  - repintados con innerHTML), forwardDropToInput y setInputFiles en
  - drag-drop-upload.js. Ahora también se puede soltar el archivo en: portada
  - del juego, imagen del enunciado, imagen de opción, documento e imágenes del
  - diálogo de IA de diapositivas, imagen de diapositiva libre e importar
  - .xiroslide (selector y biblioteca). Respeta el accept de cada selector.
  - La imagen del enunciado y la portada enseñan una zona visible de arrastrar
  - (la misma .drop-zone.xq-dropzone del contenido multimedia) y bajo las
  - opciones hay una línea de ayuda nueva (admin.q.option_image_drop, en los
  - 10 idiomas).
- **Bug admin:** Sin salto de scroll en Safari, fondo de selva y CSP sin unsafe-inline en scripts
  - Al repintar una tarjeta se conserva su altura hasta que los campos se reajustan: Safari (sin field-sizing) acortaba el documento y recortaba el scroll. La lista de preguntas lleva una banda de selva con las palmeras de la portada y la pregunta abierte, borde de su tipo y una palmera lima como separador. scriptSrc ya no adminte unsafe-inline: los scripts inline van por hash.

### 3.14.10 — 2026-11-20 · `v3.14.10`
- **Bug «Toca la imagen»:** área desplazada y salto de scroll en el editor
  - El área se guardaba desplazada a la izquierda: la sección del editor es una rejilla y estiraba el recuadro de la imagen más allá de la imagen (en pantallas anchas), y los clics se medían sobre el recuadro. Ahora se miden sobre la imagen y el recuadro no se estira (justify-self: start), así que lo dibujado coincide con lo que se ve en la partida.
  - Cada vértice repintaba la tarjeta entera; la imagen se recargaba y la página subía arriba del todo. Ahora solo se actualizan el dibujo, el contador y los botones.

### 3.14.9 — 2026-11-20 · `v3.14.9`
- Registro central de tipos de pregunta y tests de contrato
  - Catálogo único de tipos (public/js/core/question-types.js): encuesta, puntos aleatorios, Trivial, forma de la respuesta, campo de detalle y solución.
  - Servidor: manejadores por tipo (application/question-types/) para validar, evaluar, plazo tras el cierre y rachas; el flujo submit-answer deja de usar banderas is*Question y pregunta al manejador.
  - Dominio: QuestionSolution (texto de la solución) y PlayerResultDetails (detalle en answer-result), antes duplicados en varios sitios.
  - Revelado: RevealPresenterPayload y RevealTypePayloads por tipo de solución y mapa por tipo.
  - Trivial: preparación de la pregunta compartida (TrivialQuestionNormalizer).
  - Clientes: despachador de pantallas del jugador y mapa del modo standalone.
  - IA: prompts por tipo en ai-generator/prompt-builders.js.
  - Eliminada la constante QUESTION_TYPES de game-constants (errónea y sin uso).
  - answerIndex es null en todos los tipos que no responden con una opción; la reserva de equipos envía también multipleChoiceDetails.
- Nuevo tipo de pregunta «Toca la imagen» (hotspot)
  - El jugador toca la imagen principal de la pregunta y puntúa por cercanía a un
  - área poligonal marcada por el creador: dentro, puntos máximos + 20 de bonus;
  - fuera, caída lineal hasta 0 en el margen (5 % del ancho por defecto).
  - Catálogo, migración (hotspot_area, hotspot_tolerance, image_credit), Joi y servicios de BD; puntuación, rachas, archivo, revelado con toques en Redis.
  - Editor del admin: dibujo del polígono, puntos, margen y crédito; JSON de bancos con la imagen incrustada (POST /api/upload/embedded-image, bytes comprobados); banco sin área se abre en el editor.
  - IA: enunciado + búsqueda; imagen de Wikimedia Commons (mapas y diagramas).
  - Móvil, modo individual, presentador y TV (núcleo compartido hotspot-view); PDF, visor de resultados, manual del jugador, bots y textos en 10 idiomas.

### 3.14.8 — 2026-11-18 · `v3.14.8`
- **Bug:** Al iniciar una partida en el modo TV, se quedaba colgado porque requestFullscreen() devuelve undefined en navegadores de TV antiguos. Ahora Pantalla completa y audio van en try/catch.

### 3.14.7 — 2026-11-18 · `v3.14.7`
- Instrucciones howto animadas y con voz para los 10 tipos de pregunta
  - Añade las instrucciones animadas (howto) de quiz, word_search, multiple_choice, order, matching, numeric_approximation, word_scramble, fill_blanks, survey y survey_multiple, con locución en 10 idiomas (8 clips por tema e idioma) y efectos de sonido, incluida una fanfarria al inicio. Los clips se regeneran con una frase de relleno que se recorta para que no se pierda la última sílaba, y se validan por transcripción. Reescribe los textos de Sopa de letras. En order, la locución termina en la primera frase del cierre. El audio espera a que el AudioContext esté activo antes de arrancar la animación.

### 3.14.6-a — 2026-11-16 · `v3.14.6a`
- **Portada:** tarjetas Standalone y TV ocultas hasta que los ajustes las muestran
  - Nacen con [hidden] e index-init.js las muestra según /api/ui-settings,
  - en vez de pintarse y ocultarse después (evita el parpadeo al cargar).
  - La rejilla cuenta las visibles con [hidden] en lugar de [style*=none].

### 3.14.6 — 2026-11-15 · `v3.14.6`
- **Diapositivas libres:** Gráficos vinculados a tablas
  - Nuevo elemento gráfico (columnas, barras, líneas, área, sectores, anillo y apilados) que lee sus datos de una tabla de la misma diapositiva, que puede estar oculta. Se pinta en SVG con el mismo código en editor, presentador, TV, móviles y PDF. El formato .xiroslide pasa a la versión 6 y el servidor rechaza gráficos que apunten a una tabla que no existe.
  - Al copiar un gráfico viaja su tabla; al pegar o duplicar, las copias se reenlazan con la tabla copiada o se quedan sin vínculo. Borrar una tabla que alimenta gráficos pide confirmación (en los 10 idiomas) y se deshace en un paso. A los móviles no llegan los elementos ocultos, salvo las tablas que alimentan un gráfico visible.
- **Diapositivas libres:** Gráficos en el editor, «Sin datos» traducido y diseños de IA tabla y gráfico
  - Editor: panel del gráfico, botón «Gráfico», crear desde tabla, editar datos y ocultar tabla
  - Pulido de diseño: tipo sin etiqueta duplicada, borde interior en segmentos pulsados, miniatura de sectores
  - «Sin datos» traducido en móvil (y su zoom), presentador, TV, standalone y PDF, con claves en 10 idiomas
  - IA: diseños «tabla» y «gráfico» (el gráfico sale con su tabla de datos oculta vinculada)
- **Diapositivas libres:** temas y patrones (fase F)
  - Modelo: role en los elementos y layout en el lienzo; .xiroslide formatVersion 7
  - 10 temas de serie con contraste y daltonismo validados; applyTheme y 6 patrones maestros
  - Servidor: temas propios (canvas_slide_themes) y slide_theme en los juegos personalizados
  - Editor: tarjeta y diálogo «Tema» con vista previa real, Aplicar a todo el juego y Deshacer
  - Botones .xsce-btn desactivados con la opacidad común del editor
  - Textos en 10 idiomas
- **Diapositivas libres:** temas por diapositiva, legibilidad, IA con roles y tema (fase F)
  - Cambio de tema legible: lo que no tiene rol se ajusta si deja de leerse (4.5:1; líneas 3:1)
  - Tema dentro de la diapositiva (panel, un paso de deshacer) y del juego en la barra «Añadir contenido»
  - Diálogo con título propio por alcance, rótulo de qué tema se muestra y botón desactivado coherente
  - IA: roles y patrón en lo que genera, y el tema del juego sobre lo generado
  - Textos del tema en 10 idiomas
- Mezclar bancos pasa a llamarse Fusionar bancos
- Skill /xiro de Claude Code en el repo, con instalador y documentación
  - skills/xiro: copia canónica de la skill que genera .xiroslide
  - skills/install.sh: instala en ~/.claude/skills/xiro (copia, --link, --check)
  - docs/XIRO_SKILL.md: instalar, usar y mantener al día
  - . gitignore: excepción para el joi vendorizado de la skill
  - Esta Skill sirve para crear diapositivas en formato .xiroslide para importar a un juego personalizado de Xiro.

### 3.14.5-b — 2026-11-14 · `v3.14.5b`
- **Diapositivas libres:** Tab y niveles en listas, numeración multinivel y pegar con formato
- **Administración:** PANIC espera a que el servidor vuelva y muestra el tiempo transcurrido
- **Diapositivas libres:** Revisar la barra de formato del texto
  - Al escribir, la barra muestra el formato de la selección, con estado mixto si solo una parte lo tiene. Queda en una fila desde 1280 px, con el espaciado en un panel y los tipos de numeración en un menú. Resaltado sin amarillo falso, rotulador con el último color y botón «Sin resaltado». Pulsado y desactivado más claros, aviso visible sin texto seleccionado. Las barras se recorren con flechas como barra de herramientas, con foco visible, «px» en el tamaño y muestras de 32 px.

### 3.14.5-a — 2026-11-14 · `v3.14.5a`
- Borrar complemento desfasado de Chrome
- **Logs:** Registrar los 4xx como warn de una línea en vez de error con traza
  - Los rechazos esperados (401 sin token, 403, 404, validación) salían como
  - «Error no capturado» con la traza completa y sin la ruta pedida, y parecían
  - averías. Ahora son un warn con método, ruta (sin query string) y code.
  - Los 5xx y los errores de PostgreSQL siguen como error con traza.
- **Resultados:** Mostrar en el visor el porcentaje de votos de cada respuesta
  - Cada pregunta del visor muestra un bloque «Votos por respuesta» con el porcentaje y los votos de cada respuesta elegida. En selección múltiple cuenta cada opción marcada. No sale en ordenar, parejas, sopa de letras ni completa la frase.
  - Las encuestas ya no salen como falladas: en vez de «0%» en rojo y «Aciertos 0/N» llevan la etiqueta «Encuesta», y no cuentan en el % de aciertos.
  - Actualiza el hash CSP del script inline de xiro-results-viewer.html.
- **Diapositivas libres:** editor ampliado y texto tipo Word
  - Fases A-D del plan del editor: estilo y sombra configurables, formas libres, alineación y selección múltiple, tablas que se escriben en el lienzo, visor del móvil en horizontal y diálogo de imagen o vídeo con la dirección actual.
  - Texto tipo Word (C1-C2): fuente y tamaño por palabra, tachado, superíndice y subíndice, resaltado, alineación por párrafo (también justificada), cuatro tipos de lista con sangría, interlineado, espacio antes y después y estilos de párrafo. Formato .xiroslide 5 con párrafos, validado con Joi (CanvasTextSchema). Barra de formato dividida en marcado, acciones y estado; el panel derecho solo conserva lo del cuadro.
  - Formato del generador IA (prompt.js, prompt-builder.js) según el formateador.

### 3.14.4 — 2026-11-12 · `v3.14.4`
- **Visual:** Poner la animación de XiRo en todas las páginas dentro de public/legal/

### 3.14.3 — 2026-11-11 · `v3.14.3`
- **AI:** Mayor endurecimiento de las reglas de IA para Evitar repetir respuestas además de las preguntas:
  - Los lotes reciben las preguntas y respuestas ya aceptadas (antes se leía question_text en vez de questionText y la lista nunca llegaba al prompt).
  - Nueva sección «Respuestas ya usadas» y regla de respuesta distinta en quiz, multiple_choice, word_scramble y numeric_approximation.
  - El filtro descarta preguntas cuya respuesta correcta equivale a otra ya aceptada (iguales o con todas sus palabras contenidas), aunque el enunciado cambie.
  - Tras una repetida se piden 2 candidatas de más por lote; hasta el triple de lotes previstos, deteniéndose tras 3 lotes extra sin preguntas nuevas.

### 3.14.2 — 2026-11-11 · `v3.14.2`
- **AI:** Prompt para la IA reforzado para cometer menos errores y emitirlo en formado markdown

### 3.14.1 — 2026-11-10 · `v3.14.1`
- Pedir al prompt que genera las preguntas mediante IA, que no repita preguntas

### 3.14.0 — 2026-11-10 · `v3.14.0`
- Editor de preguntas de los bancos: tarjetas plegables, validación por pregunta y paleta de tipos
  - Ninguna pregunta se descarta en silencio al guardar: la validación dice qué pregunta y qué campo fallan, marca la tarjeta, la despliega y lleva el foco al campo, con «Ir a la pregunta N» en la barra de guardado.
  - validateBody añade fields (ruta y mensaje de cada fallo) a la respuesta 400; el editor lo usa para señalar también las preguntas que rechaza el servidor.
  - Tarjeta reordenada: tipo, enunciado, respuestas y «Más opciones» plegable (tiempo, imagen y multimedia). El tipo elegido ocupa una línea con «Cambiar tipo»; «Cómo funciona» va cerrado.
  - Respuesta correcta con un control «Correcta» visible y con texto. «Ordena» en una columna; en selección múltiple, la puntuación va tras las opciones y se ve la justificación.
  - Bancos grandes: tarjetas plegables con resumen, plegar o desplegar todas, subir, bajar y duplicar; «Añadir al principio» inserta arriba; más de 5 preguntas se abren plegadas. Estado vacío con el camaleón.
  - Borrar una pregunta con contenido pide confirmación. El diálogo de confirmación es accesible (alertdialog) y empieza en «Cancelar».
  - Accesibilidad: nombres accesibles en todos los controles, etiquetas asociadas, foco al añadir opciones, imagen de opción alcanzable por teclado, campos de 16 px en móvil.
  - Paleta de tipos única para el selector, el chip, la sección, las etiquetas de los juegos personalizados y el generador IA. La numérica (verde azulado) y Completa la frase (pizarra) dejan los colores de los roles TV y Standalone.
  - Textos del editor traducidos en los 10 idiomas (121 claves nuevas). La lista de bancos muestra cuántas preguntas tiene cada uno.
  - Los cambios dentro de una pregunta repintan solo su tarjeta. Nuevos módulos question-editor-* y bank-question-list / bank-editor-save; nuevas hojas admin-question-editor.css y admin-question-answers.css.

---

## 3.13.x

### 3.13.1 — 2026-11-10 · `v3.13.1`
- **Páginas legales:** lectura, accesibilidad y enlaces según el idioma
  - Los enlaces legales del pie llevan al texto en el idioma de la interfaz: español para es, ca, eu y gl, inglés para el resto, con una nota cuando no coincide (claves common.legal.text_in_english y text_in_spanish en los 10 idiomas).
  - Nuevo css/legal.css: medida de lectura de unos 70 caracteres, índice de documentos en fichas con la actual marcada y objetivos táctiles de 44 px en móvil.
  - Títulos que no se salen de la tarjeta con el texto ampliado al 200 % y anillo de foco del logo visible sobre la jungla.
  - El correo del titular es un enlace mailto (solo si es una dirección válida).
  - El salto al contenido lleva al título. Se retiran el canvas sin uso y los estilos en línea.

### 3.13.0 — 2026-11-09 · `v3.13.0`
- **Legal y accesibilidad:** textos legales, consentimientos y sin recursos de terceros
  - Aviso legal, privacidad, cookies, términos, reembolsos y accesibilidad en español e inglés (/legal/). Los datos del titular se editan en Configuración → Datos legales.
  - Consentimiento en contacto, registro e inicio de sesión, con versión y fecha guardadas (migración 20261109000001).
  - Se retira Umami. Fuentes, iconos y QR se sirven desde el propio servidor. La telemetría pasa a ser opcional.
  - Los vídeos de YouTube, Vimeo y Dailymotion solo cargan tras un toque del presentador.
  - La compra de licencias del panel queda desactivada salvo LICENSE_CHECKOUT_ENABLED=true.
  - La exportación completa de resultados pasa a ser solo para administradores, con un podio público mínimo para el complemento de PowerPoint.
  - Purga diaria de tokens caducados y caducidad de las rachas en Redis.
  - Accesibilidad: texto alternativo, saltos al contenido, etiquetas, contraste y movimiento reducido.
  - Página de créditos, afirmaciones corregidas, modo tablero como Trivial XiRo! y titular de la portada en Poiret One.

---

## 3.12.x

### 3.12.0 — 2026-11-09 · `v3.12.0`
- **Admin:** el panel se puede usar desde el móvil
  - Por debajo de 1024 px la barra lateral pasa a menú deslizante y una barra superior muestra la pantalla actual.
  - La portada muestra primero las partidas en curso, con botón «Controlar», y un atajo lleva a Juegos en curso desde cualquier pantalla (solo administradores).
  - Listas, Configuración, Usuario y editor de preguntas a una columna; el historial pasa a tarjetas en teléfono.
  - Objetivos táctiles de 44 px y campos a 16 px para que iOS no amplíe la página.
  - Repetir la pestaña Preguntas con un editor abierto ya no pierde los cambios sin guardar.
- Dejar de versionar eslint-public-globals.json: es generado y ya estaba en .gitignore

---

## 3.11.x

### 3.11.4 — 2026-11-09 · `v3.11.4`
- **Admin:** buscador por nombre o PIN en bancos, mezclas, personalizados y Trivial

### 3.11.3 — 2026-11-09 · `v3.11.3`
- **Admin:** las fechas siguen el idioma seleccionado
  - «Última comprobación», la caducidad de la licencia y el alta de usuarios ya no salen siempre en formato español.
  - Se sustituye el `es-ES` fijo por el idioma activo del panel.
- **Login:** se puede usar en pantallas bajas y con lector de pantalla
  - La tarjeta se desplaza cuando no cabe: en móvil apaisado o con el teclado abierto no se llegaba al botón.
  - Los errores y avisos se anuncian, los campos tienen nombre y el foco no se pierde al cambiar de formulario.
  - El selector de idioma queda siempre debajo y los envíos repetidos se ignoran.

### 3.11.2 — 2026-11-09 · `v3.11.2`
- **Changelog:** la fecha de cada versión ya no depende del idioma del sistema

### 3.11.1 — 2026-11-09 · `v3.11.1`
- **Actualizaciones:** el panel muestra las novedades antes de actualizar
  - Nuevo modal con las versiones entre la instalada y la nueva, y el historial anterior plegado.
  - Avisa de las partidas en curso y permite actualizar aunque GitHub no responda.
- **Changelog:** generar la entrada de cada versión a partir de los commits

### 3.11.0 — 2026-11-09 · `v3.11.0`
- **Portada:** XiRo parpadea cada 3-5 s y caza con la lengua una mosca que entra por abajo cada 15-20 s.
- **Calidad de código:**
  - Se dividen en módulos `admin.routes`, `validation`, `RedisSyncBus`, `pdf.service` y `GameEndManager`.
  - Todas las funciones del servidor tienen 50 líneas o menos, ESLint queda sin avisos y los exports públicos del servidor llevan JSDoc.
  - Se validan con Joi las rutas que faltaban y se normaliza el PIN de Trivial.
  - Se registran los fallos de Redis en el cierre de sesión, `TrivialGameState` y el autoguardado.
  - Los tokens de un solo uso del panel se unifican en `admin-token-flow`.
- **API:** `updateTrivialGame` responde 403/404 en los rechazos de propiedad (antes, 400). Se eliminan las rutas sin uso `GET /api/banks/list-files` y `POST /api/quizzes/save-all`.
- **PDF:** los WebP se incrustan con su MIME correcto y una sola conversión a base64.
- **Documentación:** nuevo `CHANGELOG.md` con el historial de versiones y sus novedades.

---

## 3.10.x

### 3.10.7 — 2026-11-04 · `v3.10.7`
- **Standalone:** nuevo botón para cerrar la partida. Se corrige que la sesión siguiera activa al abandonarla.

### 3.10.6 — 2026-11-03 · `v3.10.6`
- **Admin:** la opción «Jugadores en el ranking en partida» pasa a un sitio más apropiado del panel.

### 3.10.5 — 2026-11-03 · `v3.10.5`
- **Corrección:** no se podía cambiar el tiempo de reconexión; el panel mostraba un error.

### 3.10.4 — 2026-11-02 · `v3.10.4`
- **Admin:** la alineación de texto deja de usar listas desplegables y pasa a iconos para la alineación horizontal y vertical.

### 3.10.3 — 2026-11-02 · `v3.10.3`
- **Diapositivas animadas de instrucciones (primera fase):** nuevo tipo de diapositiva «how-to» que explica cada tipo de pregunta, con validador, migraciones de base de datos y locuciones de audio por idioma.
- **Portada:** rediseño de `index.html` tras añadir la casilla para introducir el `session_id`.
- **Corrección visual:** las tarjetas de la pantalla principal siempre salían en dos filas, fuera cual fuera el ancho.

### 3.10.2 — 2026-11-01 · `v3.10.2`
- **Reacciones:** las reacciones con emoji de los jugadores aparecen antes.
- **Corrección (presentador):** habían dejado de verse las pistas de las preguntas numéricas. Ahora, sin imagen, la pista va dentro de la tarjeta de la pregunta y, con imagen, en una franja bajo ella. Se elimina el overlay flotante, que tapaba el enunciado.

### 3.10.1 — 2026-11-01 · `v3.10.1`
- **Portada:** entrada directa a una partida por ID de sesión desde la tarjeta «Jugador» (formulario que lleva a `jugador.html?session=ID`), traducida a los 10 idiomas.

### 3.10.0 — 2026-11-01 · `v3.10.0`
- **Revisión visual completa:**
  - Presentador: títulos, temporizador, contador y botón de revelar sobre un velo oscuro, legibles sobre la selva.
  - Columna de jugadores adaptada a salas grandes (fichas en mosaico si no caben; probado con 100 jugadores).
  - Colores de rol en la tarjeta numérica, el error de carga de PIN y los filtros del lobby.
  - Cuenta atrás: se corrige la costura negra del «3».
  - Jugador: opciones como fichas planas. Admin con «voz de consola» y textos de marca revisados.
- **Portada:** tarjetas de rol sin desbordes, contraste AA y titular «Elige tu rol».

---

## 3.9.x

### 3.9.1-a — 2026-10-31 · `v3.9.1a`
- **Limpieza:** se borra código muerto.

### 3.9.1 — 2026-10-30 · `v3.9.1`
- **Aproximación numérica:** una respuesta aproximada (dentro de la tolerancia) mantiene la racha.

### 3.9.0 — 2026-10-30 · `v3.9.0`
- **Avatares de jugador:** cada jugador elige un avatar al unirse (catálogo Fluent Emoji de 48; el admin decide cuáles se ofrecen en Configuración → Interfaz). Aparece en el lobby, el panel de jugadores, el Top 5, el podio (también en el 3D) y la TV. El servidor valida el avatar contra el conjunto activo.
- **Encuesta de respuesta única:** al revelar, el móvil muestra la gráfica de porcentajes con el voto propio marcado y el número de respuestas.

---

## 3.8.0 — 2026-10-30 · `v3.8.0`
- **Reacciones con emoji en directo:** los jugadores mandan emojis desde el móvil y suben flotando por una columna en el presentador y la TV. Son anónimas y efímeras (no se guardan ni puntúan).
  - Catálogo de 26 emojis y juego de 6 configurable en Configuración → Interfaz.
  - El presentador puede silenciarlas desde el menú ⋯, con la tecla **R** o desde el mando.
  - Una misma regla (`ReactionPolicy`) en servidor y cliente decide cuándo se pueden mandar, para no revelar información durante la pregunta.
- **Corrección (Completa la frase):** al repetir un juego en la misma pestaña, los huecos ya no heredan lo escrito en la partida anterior.

---

## 3.7.x

### 3.7.9 — 2026-10-29 · `v3.7.9`
- **Podio 3D:** los fuegos artificiales se dibujan detrás de los bloques, el título y las filas, sin tapar el fondo de la selva.

### 3.7.8-b — 2026-10-29 · `v3.7.8b`
- **Actualizaciones:** cambia la forma de buscar si hay una versión nueva.

### 3.7.8-a — 2026-10-29 · `v3.7.8a`
- Se retira la monitorización con Grafana/Prometheus, que se había colado por error (está prevista en la hoja de ruta para más adelante).

### 3.7.8 — 2026-10-29 · `v3.7.8`
- **Despliegue con proxy inverso propio (NAS):** nueva plantilla `docker-compose.deploy.nas.yml` sin Caddy, con el backend en `127.0.0.1:3000` (`APP_BIND` y `APP_PORT`). README con ejemplos para Synology DSM 7, QNAP, Nginx Proxy Manager y nginx.
- **Corrección Docker:** en `docker-compose.yml` el backend depende de `chrome`; con `up backend` los PDF fallaban (`ENOTFOUND chrome`).
- **Mantenimiento:** se borra el `server.js` de la primera versión, reglas ESLint más estrictas, refactorización y saneado de código.
- Las preguntas generadas por IA se muestran en otro orden (cambio estético).

### 3.7.7 — 2026-10-27 · `v3.7.7`
- **Corrección (IA):** las preguntas de tipo «Emparejar» no se generaban correctamente.

### 3.7.6 — 2026-10-27 · `v3.7.6`
- **Generador IA:** pantalla de espera animada. Se arregla la cancelación en `/generate`.

### 3.7.5 — 2026-10-26 · `v3.7.5`
- **Presentador:** el menú ⋯ y «Anterior» van en una fila con la misma altura y colores comunes («Siguiente» en blanco como acción principal). En el móvil, «Abandonar» ya no se sale del menú.

### 3.7.4 — 2026-10-25 · `v3.7.4`
- **Presentador:** los botones de control se escalan según la altura de la pantalla.

### 3.7.3 — 2026-10-25 · `v3.7.3`
- **Corrección (Trivial):** al terminar un Trivial se cierra la sesión del todo, para que «Volver» desde el podio no desconecte al presentador ni provoque «Error de conexión» en la siguiente partida.
- **Presentador:** el PIN se lee bien en el mensaje «PIN no válido». Nuevos tests de reconexión tras el fin de partida.

### 3.7.2 — 2026-10-25 · `v3.7.2`
- **Bancos:** aviso antes de borrar preguntas que usan los juegos personalizados (borrar igualmente / no borrar).

### 3.7.1 — 2026-10-25 · `v3.7.1`
- **Corrección:** al guardar un juego personalizado se descartan las preguntas borradas del banco, en lugar de romper la clave foránea.

### 3.7.0 — 2026-10-25 · `v3.7.0`
- **Imágenes en las diapositivas libres:** la importación descarga las URL y lee `data:`. La IA usa imágenes adjuntas, URL y fotos de Wikimedia Commons.
- **Mascota:** el camaleón se dibuja en proporción a la pantalla en la portada y en el presentador.
- **Editor de diapositivas:** se elimina la zona «SAVE», que estaba mal situada.

---

## 3.0 – 3.6

### 3.6.0 — 2026-10-24 · `v3.6.0`
- **Juegos personalizados: navegar adelante y atrás.** Botón «Anterior» y tecla ← en el presentador, el mando y la TV. Lo ya mostrado se revisa sin volver a jugarse: votos, solución, justificación y ranking actual. Cada jugador ve su resultado (o el de su equipo).

### 3.5.0 — 2026-10-24 · `v3.5.0`
- **Podio 3D**, que se activa o desactiva desde el panel de administración.
- **Trivial (jugador):** el dado pasa a la cabecera tras tirar y las casillas caben sin scroll (hasta 7 en un iPhone SE).
- **Trivial:** contorno negro en las letras de las casillas alcanzables, para leerlas sobre fondos claros.

### 3.4.0 — 2026-10-23 · `v3.4.0`
- **Diapositivas personalizadas con IA:** generación de diapositivas libres (texto, diagramas, rejillas, preguntas, iconos) mediante inteligencia artificial.

### 3.3.0 — 2026-10-23 · `v3.3.0`
- **Diapositivas libres portables (`.xiroslide`):** exportar e importar entre instalaciones (JSON con las imágenes en base64) y biblioteca de diapositivas. Los SVG con scripts o enlaces externos se rechazan.
- **Admin:** Configuración → Servidor pasa a navegación vertical, agrupada en cuatro bloques (Juego, Pantalla y sonido, Conexiones, Sistema), accesible por teclado.
- **Corrección (caché):** `pinCache` y `questionBankCache` se invalidan en todos los workers a través de Redis. El botón «limpiar caché» vacía todos los workers.
- **Base de datos:** mejoras y optimización de la conexión.

### 3.2.0 — 2026-10-21 · `v3.2.0`
- **Nuevo tipo de pregunta: Encuesta de selección múltiple**, con porcentajes por opción. También disponible en el generador IA.

### 3.1.1 — 2026-10-20 · `v3.1.1`
- **Admin:** encabezado más compacto y botones de radio para elegir el tipo de pregunta.

### 3.1.0 — 2026-10-20 · `v3.1.0`
- **Diapositiva libre:** el editor adopta un aspecto de consola clara y todos sus textos pasan a i18n (10 idiomas).

### 3.0.0 — 2026-10-20 · `v3.0.0`
- **Nueva diapositiva libre (`canvas`):** lienzo 16:9 con texto, figuras, imagen y vídeo.
  - Editor visual: mover, redimensionar, girar, orden de capas, deshacer y rehacer, barra de formato de texto (8 fuentes) y doble clic para editar.
  - Se reproduce igual en el presentador, la TV, el jugador, el modo sin presentador y el PDF. El vídeo solo se reproduce en el presentador y la TV.
  - Los tipos antiguos (información, texto, imagen, texto + imagen, vídeo) siguen funcionando y se pueden convertir sin pérdida.
- **Corrección (admin):** cambiar de idioma con un editor abierto ya no lo cierra ni pierde los cambios.

---

## 2.3 – 2.8

### 2.8.0 — 2026-10-18 · `v2.8.0`
- **Diapositiva de vídeo** (YouTube, Vimeo, Dailymotion o archivo propio), que solo se reproduce en el presentador y se precarga.

### 2.7.0 — 2026-10-18 · `v2.7.0`
- **Sistema de actualización automática** (contenedor `updater` y aviso o panel de actualización en el admin).
- **Corrección (sopa de letras):** ya no se acepta una palabra contenida dentro de otra. El tablero es opaco en el jugador y en standalone.

### 2.6.5 — 2026-10-18 · `v2.6.5`
- **Licencias:** los fallos transitorios de la validación remota ya no se guardan en caché 24 h.

### 2.6.4 — 2026-10-17 · `v2.6.4`
- **Pie de diapositiva opcional** (hasta 300 caracteres) en las diapositivas Actividad, Info, Texto, Imagen y Texto+Imagen. Se ve en el presentador, el jugador, la TV, standalone y el PDF.
- **Corrección:** las imágenes pequeñas de las diapositivas se amplían al espacio disponible en el presentador y en standalone.

### 2.6.3 — 2026-10-17 · `v2.6.3`
- **i18n:** al jugador se le pide un apodo en lugar de su nombre.

### 2.6.2 — 2026-10-17 · `v2.6.2`
- **Conversión a Markdown para la generación con IA:** conversor propio para PDF, DOCX, ODT, ODP, PPTX, EPUB, RTF, HTML, MD y TXT, que elimina cabeceras, pies, índices, notas y bibliografía. El documento se trocea por secciones entre lotes (`AI_CHUNK_CHARS`), lo que reduce en torno a un 72 % el texto enviado a la IA.
- **Correcciones:** las rachas de la simulación de puntuación máxima dejan de registrarse en el log, y se ignora el aviso de «finalizado» en sesiones ya terminadas.

### 2.6.1 — 2026-10-16 · `v2.6.1`
- **Música:** cambios en la interfaz musical.

### 2.6.0 — 2026-10-13 · `v2.6.0`
- **Nuevo tipo de pregunta: Completa la frase / Rellena los huecos.** De 1 a 3 huecos por frase, puntuación por palabra acertada más un bonus de tiempo, hasta 3 pistas por hueco y modo equipos. Disponible en todas las vistas, el PDF, la importación/exportación JSON, la IA, el Trivial y los bots.
- **Generador IA:** soporte para Sopa de letras y Emparejar.

### 2.5.1 — 2026-10-11 · `v2.5.1`
- **Presentador:** el menú queda siempre por encima de la mascota.
- **Jugador (sopa de letras):** pistas en un máximo de dos filas y enunciado y botón más compactos, con celdas más grandes en el móvil.

### 2.5.0 — 2026-10-11
- **Música reactiva configurable:** sistema completo de música que reacciona a la partida, configurable desde el admin.
- **Admin:** se evitan los falsos avisos de «cambios sin guardar».

### 2.4.1 — 2026-10-10 · `v2.4.1`
- **Intro animada antes de cada partida:** cortinilla, logo letra a letra y cuenta atrás 3-2-1-0 en el presentador, la TV y los móviles, con sonido en el presentador. Versión simplificada para TV antiguas (webOS 3.5). No resta bonus de tiempo y se puede desactivar en Admin → Interfaz.
- **Logo** redibujado, con la R mayúscula del mismo grosor que la X.

### 2.4.0 — 2026-10-10 · `v2.4.0`
- **Nuevo tipo de pregunta: Sopa de letras / Encuentra las palabras.**
- **Nuevas imágenes de la mascota.**
- **Instalación:** los datos de la IA persisten entre reinicios.

### 2.3.0 — 2026-10-09 · `v2.3.0`
- **Presentador:** nueva visualización de las preguntas de tipo «Emparejar».

---

## 2.1 – 2.2

### 2.2.11 — 2026-10-09 · `v2.2.11`
- **IA: Ollama como tercer proveedor** (servidor local u Ollama Cloud), con URL, API key opcional y modelos instalados desde el panel. El proveedor de respaldo es el siguiente que esté configurado.
- **Barra de guardado común** en las 10 pestañas de Configuración y en los editores de bancos, mezclas, personalizados y Trivial: «Todo guardado» / «Cambios sin guardar», «Descartar» y «Guardar». Avisa si se cambia de pestaña o se sale con cambios pendientes.
- **Admin:** los toggle switches neón se sustituyen por un checkbox animado.
- **Mando a distancia:** la partida se elige por `session_id` en lugar de por PIN, para no controlar la partida equivocada cuando dos lobbies comparten PIN.
- **Correcciones:** el presentador remoto podía iniciar una partida sin jugadores; fallaba el botón de volver del visor de resultados.
- La tarjeta standalone cambia de posición en la portada.

### 2.2.10 — 2026-10-08 · `v2.2.10`
- **Despliegue:** se fija `CHROME_WS_ENDPOINT` en `docker-compose.deploy.yml`.

### 2.2.9 — 2026-10-07 · `v2.2.9`
- **Jugador:** todas las opciones de una pregunta usan la misma caja (mayúsculas o minúsculas).

### 2.2.8 — 2026-10-06 · `v2.2.8`
- **Prompts:** las numéricas piden respuesta entera y tolerancias mayores que 0, y los anagramas tienen de 7 a 10 letras (antes la subida fallaba con decimales).
- El prompt de subida usa por defecto el tipo `quiz` en lugar de `multiple`.
- Se borran del repositorio los ficheros `.json` de datos de bancos de preguntas.

### 2.2.7 — 2026-10-06 · `v2.2.7`
- **IA:** las preguntas se generan en el idioma del banco, con prompts más claros (tolerancia híbrida explicada y documento antes de las instrucciones).

### 2.2.6 — 2026-10-05 · `v2.2.6`
- **IA: Gemini como segundo proveedor**, elegible desde el panel, con respaldo automático (si un lote falla o devuelve un 429, se repite con el otro proveedor). `docs/AI_SETUP.md` sustituye a `GROQ_SETUP.md`.
- **Corrección (IA, numéricas):** `maxPoints` deja de ser obligatorio y se respeta una tolerancia de 0.

### 2.2.5 — 2026-10-05 · `v2.2.5`
- **Jugador (numérica):** el ejemplo del campo («Ej: 123456») es más pequeño para que quepa en el móvil.

### 2.2.4 — 2026-10-05 · `v2.2.4`
- **Versión visible:** el pie de las páginas muestra la versión en ejecución (endpoint `GET /api/version`).

### 2.2.3 — 2026-10-05 · `v2.2.3`
- **Contacto:** se registra cada envío del formulario de contacto (identificador y respuesta del servidor SMTP) para poder rastrear correos que no llegan.

### 2.2.2 — 2026-10-05 · `v2.2.2`
- **Admin (configuración):** al volver a una pestaña tras guardar se ve el valor nuevo, no el anterior.

### 2.2.1 — 2026-10-05 · `v2.2.1`
- **Configuración:** si no se puede escribir `runtime-overrides.json` (típico en Docker por permisos), el panel muestra el error y revierte el cambio, en vez de decir «guardado» y perderlo al recargar.

### 2.2.0 — 2026-10-04 · `v2.2.0`
- **Nueva página de Inicio en el admin:** partidas en curso, últimas partidas y estado de la licencia.
- **Equipos:** la puntuación de equipo es la media de sus jugadores, ajustada cuando los equipos tienen distinto tamaño. Sincronización de miembros entre workers.
- **Inicio de partida:** errores claros (PIN no válido, partida ya en marcha, sin jugadores, equipo vacío, juego sin preguntas).
- **Lobby:** indicaciones para entrar sin escanear el QR.
- **Historial:** confirmación escribiendo «BORRAR» para eliminar partidas.
- Nuevas ilustraciones de la mascota para cada modo de juego y páginas de error rediseñadas.

### 2.1.8 — 2026-10-03 · `v2.1.8`
- **Reconexión del presentador configurable** (`PRESENTER_RECONNECTION_TIMEOUT`): minutos que se mantiene la partida si se desconecta la pantalla del presentador.
- **Jugador:** aviso «Respuesta no aceptada» cuando el juego ya no admite respuestas.
- **TV:** filtro y tipo «Juegos Trivial» en el lobby.
- **Visor de resultados:** columna de equipo y panel de miembros y aciertos.
- Se elimina el Tailwind de la raíz del proyecto y se reorganiza la guía CSS (`docs/CSS_GUIDE.md`). Ajustes en timers, equipos y sincronización por Redis.

### 2.1.7 — 2026-09-30 · `v2.1.7`
- **Buscador de juegos por PIN o título** (mínimo 3 caracteres) en los lobbies del presentador, standalone y TV.

### 2.1.6 — 2026-09-30
- README más legible.

### 2.1.5 — 2026-09-29
- **Documentación de despliegue con imágenes publicadas:** dos formas de instalar (`docker-compose.deploy.yml` con Caddy, o desde el código fuente).
- Los scripts de gestión leen el puerto de Postgres de `.env` y el despliegue conserva la API key de Groq entre actualizaciones.
- Instrucciones mejoradas.

### 2.1.4 — 2026-09-29
- **Bots:** líder humano en el sistema de bots («Xiro»).
- Las instalaciones pasan a estar licenciadas por defecto.

### 2.1.3 — 2026-09-28
- **Presentador:** se avanza de diapositiva con la flecha y con Intro.

### 2.1.2 — 2026-09-28
- **Corrección:** el parámetro `teams` se codificaba dos veces en la URL del presentador.

### 2.1.1 — 2026-09-27 (commit «Versión 2.1.0»)
Gran versión de calidad, seguridad y refactorización:
- **Seguridad:** escapado de los textos de usuario en el admin, el presentador, el jugador, la TV y standalone. Protección contra inyección en CSV (fórmulas), PDF (*path traversal*) y SQL.
- **Refactorización:** el revelado de la TV y del presentador, los editores del admin, la exportación de resultados, los handlers de socket y el Trivial de la TV se dividen en módulos. ESLint queda sin avisos.
- **Nueva función:** el jugador ve el desglose de «Emparejar» y la respuesta correcta de cada tipo al revelar.
- **Correcciones:**
  - «Tiempo agotado» tapaba la respuesta correcta.
  - El jugador reenviaba el orden o emparejamiento de la pregunta anterior.
  - Las respuestas de ordenar o emparejar se rechazaban tras pausar el tiempo.
  - El mando revelaba la pregunta siguiente antes de mostrarse.
  - Anagrama con imagen, reconexión y botones Finalizar/Abortar del Trivial en la TV.
  - Modales de la TV en blanco.
  - No se podía guardar la configuración de Groq en Docker.
  - Los módulos JS se cargaban dos veces.
  - No se pueden eliminar desde el admin archivos que están en uso.
- Prompt para crear el `.json` de preguntas traducido (i18n) y mejorado.

---

## 2.0.x

### 2.0.8 — 2026-09-23
- **Visor de resultados:** desglose de las preguntas de cada jugador.

### 2.0.7 — 2026-09-23
- **Corrección:** problemas de hash de assets con el middleware.

### 2.0.6 — 2026-09-22
- Nueva presentación de los puntos aleatorios e instrucciones para crear el `.json`.
- **Corrección:** cálculo del hash de assets.

### 2.0.4 — 2026-09-22
- **Admin:** cambios en el panel y **recarga automática de assets** (versionado).
- **Corrección:** el dado del jugador siempre aparece centrado.
- Se borran archivos NFS.

### 2.0.2 — 2026-09-21
- **Partidas con puntuación aleatoria:** nuevo modo en el que cada pregunta puede valer una cantidad de puntos aleatoria.
- Cambios estéticos en el panel de administración de juegos. Nuevo texto en las preguntas tipo quiz. Funciones simplificadas.

---

## 1.1 – 1.4

### 1.4.7 — 2026-09-18
- **Admin:** botones para mostrar u ocultar todos los juegos a la vez.

### 1.4.5 — 2026-09-18
- **Correcciones:** mejoras y arreglos en el sistema de reconexión.

### 1.4.3 — 2026-09-18
- **Corrección:** se podía iniciar una partida por equipos con equipos sin jugadores.
- Mejoras de seguridad. `.dockerignore` versionado para que no entren en la imagen Docker archivos internos que no deben publicarse.
- Pequeñas mejoras y errores corregidos.

### 1.4.1 — 2026-09-17
- **Personalización:** subir y borrar logos de terceros.

### 1.4.0 — 2026-09-17
- **Corrección:** el jugador no veía bien la respuesta correcta en las preguntas de respuesta múltiple.

### 1.3.4 — 2026-09-13
- **Admin:** mejor visualización en dispositivos móviles.

### 1.3.3 — 2026-08-29
- **Logo personalizado y personalización de la interfaz.**
- **Corrección:** error al crear el toggle switch.

### 1.3.2 — 2026-08-28
- Traducciones completas de «Editar y crear Trivia».
- **Corrección:** error al importar bancos con `language`.

### 1.3.0 — 2026-08-28
- **Imagen en las tarjetas de los juegos.**

### 1.2.8 — 2026-08-28
- **Idioma de los juegos:** cada juego tiene un idioma asignado.

### 1.2.7 — 2026-08-28
- **Interruptor del fondo animado** y nuevos estilos de toggle switch. Ajustes en la animación del fondo.

### 1.2.6 — 2026-08-27
- **Login:** mostrar u ocultar la contraseña. Mejoras en las hojas de palmera del fondo.

### 1.2.5 — 2026-08-26
- Animaciones del fondo mejoradas.

### 1.2.4 — 2026-08-26
- **Nuevos bancos de preguntas de ejemplo** («El rey pescador», «Tomates verdes fritos»).
- **Fondo animado:** hojas que se mueven.
- Auditoría visual de las páginas estáticas.

### 1.2.3 — 2026-08-24
- **Standalone:** puntuación máxima obtenida y nuevo logo «Xiro Standalone».
- Cambios visuales en el panel de administración.

### 1.2.1 — 2026-08-23
- **Tarjeta de TV** que se puede mostrar solo en dispositivos antiguos.
- Mejoras visuales.

### 1.2.0 — 2026-08-22
- **Mejoras visuales y coherencia entre páginas.**
- **Standalone:** se pide el nombre en el modo en solitario.

### 1.1.5 — 2026-08-10
- **Corrección:** tiempo de partida en las estadísticas del juego. Mejoras en el modo standalone.

### 1.1.4 — 2026-08-05
- Las tarjetas de los juegos muestran el número correcto de preguntas.

### 1.1.2 — 2026-08-03
- Cambios en la estética de `standalone.html`.

### 1.1.1 — 2026-07-19
- Mejoras en la documentación del administrador.

### 1.1.0 — 2026-07-19
- **Licencia ligada a una sola máquina:** huella de instancia, *lease* y validación remota de la licencia.

---

## 1.0.x

### 1.0.24 — 2026-07-13
- Imagen Docker actualizada.

### 1.0.23 — 2026-07-13
- **Mezcla de preguntas:** cambios en el modo que combina preguntas de varios bancos.

### 1.0.22 — 2026-07-11
- Node actualizado. Nueva presentación de los nombres de jugadores en el lobby. Documentación actualizada.

### 1.0.20 — 2026-07-10
- Mejoras en el sistema standalone. La portada (`index.html`) pasa a 5 tarjetas.

### 1.0.18 — 2026-07-09
- **Modo standalone:** jugar sin presentador.

### 1.0.17 — 2026-07-08
- Traducciones mejoradas en el sistema i18n.

### 1.0.16 — 2026-07-08
- **Corrección:** las contraseñas no se guardaban en `runtime-overrides.json`. Imagen actualizada.

### 1.0.15 — 2026-07-08
- **Sistema de pago por uso** (licencias por usuario y control de capacidad de las sesiones).
- **Recuperación de contraseñas.**

### 1.0.14 — 2026-07-06
- **Corrección:** botones de la vista de TV.

### 1.0.13 — 2026-07-05
- Aviso cuando se hace una instalación nueva de XiRo.

### 1.0.12 — 2026-07-05
- Paquete Docker actualizado. Corrección de un icono.

### 1.0.11 — 2026-07-04
- `tv.html` no cargaba con el sistema i18n; se desactiva de momento en esa vista.

### 1.0.10 — 2026-07-04
- **Nuevo banco de preguntas de ejemplo:** juego de Montilla.
- `docker-compose.deploy.yml` para desplegar en un servidor externo y cambios en la imagen pública de Docker Hub.
- **Correcciones:** problemas de conexión; las tarjetas de respuesta de selección múltiple no se veían bien en el jugador.

### 1.0.8 — 2026-06-27
- **Correcciones (Emparejar):** las preguntas no eran responsivas en el jugador y fallaba la reconexión del jugador.
- Imagen Docker actualizada.

### 1.0.7 — 2026-06-27
- Versión del contenedor Docker actualizada.

### 1.0.0 – 1.0.6 — 2026-06-25 / 2026-06-26
Primera versión pública de XiRo! (el número osciló entre 1.0.0, 1.0.5, 1.0.2 y 1.0.6 mientras se ajustaba la imagen Docker).
- **Commit inicial:** plataforma autoalojada de quiz en tiempo real.
  - Socket.IO con varios workers (adaptador Redis y PM2 en clúster), PostgreSQL y Redis.
  - 6 tipos de pregunta y 4 modos de juego: Banco de preguntas, Mezcla, Personalizado y Trivial.
  - Modo equipos, rachas con bonus progresivo y reconexión transparente de jugadores y presentador.
  - Vistas de presentador, jugador y TV, y mando a distancia desde el móvil.
  - Generador de preguntas con IA (Groq), exportación a PDF (Puppeteer + Chromium) e importación/exportación JSON de bancos.
  - Panel de administración con cuentas admin/editor, interfaz multilingüe (ES/EN), complemento para PowerPoint, copias de seguridad y restauración.
- **Corrección:** el tiempo de expiración estaba fijo en el código y el panel de control no tenía efecto.
- **Docker:** Chromium pasa a un contenedor aparte, imagen reducida y optimizada, y se corrige un error que impedía por completo el despliegue en Docker (1.0.6).
