# Guía de CSS

Todo el CSS de XiRo! se escribe a mano. No hay paso de compilación, ni
`npm run`, ni ficheros de entrada que generen otros: lo que hay en
`app/public/css/` es exactamente lo que sirve el navegador.

## Qué carga cada página

| Página | Hojas de estilo |
|---|---|
| `admin.html` | `common.css`, `output-admin.css`, `drag-drop.css`, `tokens.css`, `admin.css`, `admin-login.css` (login y tarjeta de `account-deleted.html`: consola clara, tarjeta blanca con borde inferior coral), `admin-login-reveal.css` (botón para mostrar la contraseña en el login), `admin-sidebar.css` (voz de consola: Syne en títulos, DM Sans, JetBrains Mono; barra lateral de filas compactas con estado activo `.is-active`), `checkbox.css` (checkbox animado del admin), `admin-savebar.css` (barra de guardado común: Configuración y editores de Preguntas), `admin-config-nav.css` (columna de secciones de Configuración → Servidor, que pasa a tira horizontal si no cabe), `admin-reactions.css` (selector de reacciones con emoji de Configuración → Interfaz), `admin-ai-config.css` (pestaña IA de Configuración), `admin-ai-wait.css` (pantalla de espera del generador IA de bancos: tarjeta que se escribe sola, reloj y tipos pedidos), `fill-blanks.css` (vista previa de «Completa la frase» en el editor), `admin-question-type-picker.css` (rejilla de radios del tipo de pregunta en el editor de bancos), `admin-hotspot-editor.css` (dibujo del área de «Toca la imagen» sobre la imagen de la pregunta), `admin-question-editor.css` (tarjetas plegables del editor de preguntas de los bancos: cabecera con acciones, campos, avisos de validación, botones, barra de la lista y estado vacío), `admin-question-answers.css` (sección de respuestas del color de cada tipo, control «Correcta», pares y «Cómo funciona»), `admin-question-more.css` (barra plegable «Más opciones» con tiempo, imagen y multimedia), `admin-question-list.css` (barra de la lista de preguntas, pie y estado vacío), `admin-editor-header.css` + `admin-editor-header-panel.css` (cabecera fija compacta de los editores de banco, mezcla, personalizado y trivial, y su panel «Ajustes»), `admin-featured-games.css` (juegos destacados: fila «Destacar» de ese panel, diálogo «Ya hay 4» y bloque de Configuración → Interfaz), `admin-decision-tone.css` (radio en fila «Tono del final» de los juegos con decisiones, dentro de ese panel; colores del editor), `slide-canvas.css` + `admin-slide-canvas.css` (lienzo de la diapositiva libre y su capa de edición), `admin-slide-canvas-ui.css` (editor de la diapositiva libre: cabecera, barras, mesa), `admin-slide-canvas-textbar.css` (su barra de formato tipo Word: letra, carácter, párrafo y espaciado), `admin-slide-canvas-panel.css` (su panel de propiedades, selector de plantillas y diálogo de imagen o vídeo) y `admin-slide-canvas-library.css` (importar, pegar y biblioteca del selector de plantillas, diálogo de texto para copiar o pegar a mano y lista de avisos), `admin-update-changelog.css` (modal de novedades previo a actualizar, Configuración → Actualizaciones), `admin-server-health.css` + `admin-server-health-data.css` (Configuración → Salud del servidor: veredicto, franja de cifras, pestañas, paneles, medidores y pastillas de estado; servicios, tablas, evolución, registros y las tablas de dispositivos en versión clara), `admin-custom-insert-menu.css` (menú del «+» del juego personalizado: insertar al principio, al final o en una posición, y contador «×N» de preguntas repetidas), `admin-list-loading.css` (listas de bancos, mezclas, personalizados y Trivial: esqueleto de carga y tarjetas que solo se calculan cerca de la pantalla), `admin-game-package.css` (botón «Importar juego» de la lista de juegos personalizados y su diálogo: zona para soltar, barra de subida, resumen y lista de errores) y, los últimos, `admin-mobile.css` (por debajo de 1024 px: barra superior y barra lateral como menú deslizante), `admin-mobile-content.css` (vistas del panel a una columna) y `admin-mobile-history.css` (historial como tarjetas por debajo de 640 px) |
| `jugador.html` | `common.css`, `output-player.css`, `jugador-base.css`, `jugador-quiz.css`, `jugador-effects.css`, `word-search.css` (sopa de letras), `fill-blanks.css` + `fill-blanks-player.css` (completa la frase), `hotspot.css` («Toca la imagen»: imagen con el área y los toques), `triangle.css` («Triángulo»: mando del triángulo, reparto y tabla «tú / real»), `word-cloud.css` + `fonts.css` (nube de palabras y sus fuentes autoalojadas), `player-timer.css` (temporizador informativo en la barra del apodo, sincronizado con el del presentador), `dice3d.css` (dado 3D del Trivial) + `trivial-player.css` (pantalla del dado y elección de casilla), `game-intro.css` (intro con logo y cuenta atrás), `slide-footer.css` (pie de diapositiva), `reactions-tray.css` (bandeja de reacciones con emoji), `player-reconnect.css` (pantallas de reconexión: recarga, conexión perdida, servidor reiniciando y respuesta sin enviar, con el camaleón de cada estado sobre la tarjeta) + `player-reconnect-action.css` (su botón, p. ej. «Reintentar») |
| `presentador.html` | `common.css`, `output-presenter.css`, `presenter.css`, `presenter-stage-veil.css` (velos oscuros bajo el texto blanco del escenario: enunciado, cabecera de la pregunta, aviso del lobby, pregunta numérica), `presenter-players-fit.css` (columna de jugadores: fichas en mosaico cuando las filas no caben; la densidad la decide `js/presenter/presenter-players-fit.js`), `presenter-slide-nav.css` (zona de controles: «Siguiente», «Anterior», «¡Empezar!» y «Mostrar juegos» escalan con la altura de la pantalla; el menú ⋯ y «Anterior» forman una fila abajo a la izquierda con el mismo alto, `--stage-nav-height`; `--stage-nav-reserve` es el hueco libre de abajo), `presenter-matching.css` (tablero de las preguntas de emparejar), `word-search.css` (sopa de letras), `fill-blanks.css` (completa la frase), `hotspot.css` («Toca la imagen»), `triangle.css` («Triángulo»: repartos, media y receta al revelar), `word-cloud.css` + `fonts.css` (nube de palabras), `presenter-lobby-*.css`, `launch-card.css` (contraseña de lanzamiento en la tarjeta de juego: pastilla del candado, tarjeta abierta con el campo y acento de cada rol; también en standalone y TV), `presenter-filter-tips.css` (explicación inmediata de los filtros Trivial, Personalizados, Juegos, Bancos y Todos del selector de juegos, con el borde del color de cada filtro), `game-sections.css` (secciones «Destacados», «Más jugados» y «Catálogo» del selector de juegos e insignias de sus tarjetas; también en standalone), `fireworks.css`, `presenter-podium3d.css` (podio final en 3D: lienzo, etiquetas y filas compactas del 4º al 10º), `reactions-stream.css` (corriente de reacciones con emoji y aviso al silenciarlas), `neon.css`, `index-style.css`, `game-intro.css` (intro con logo y cuenta atrás), `slide-footer.css` (pie de diapositiva) |
| `index.html`, `contact.html`, `instrucciones.html`, manuales | `common.css`, `output-index.css`, `index-style.css` (+ `about.css` en `about.html`, `contact-captcha.css` en `contact.html` (desafío antibot «Encaja la pieza en su sombra»), `tokens.css` en los manuales; `index.html` añade `tokens.css`, `index-cards.css` (tarjetas de rol, titular y pie de la portada) , `index-join.css` (panel de entrada por ID de sesión) e `index-xiro-hunt.css` (escena de XiRo cazando moscas de `js/core/xiro-hunt.js`, que sustituye a la imagen `.player-chameleon`)) |
| `standalone.html` | `common.css`, `index-style.css`, `output-standalone.css`, `launch-card.css`, `game-sections.css`, `word-search.css`, `fill-blanks.css` + `fill-blanks-player.css`, `hotspot.css`, `triangle.css`, `word-cloud.css`, `slide-footer.css` |
| `tv.html` | `tv.css`, `launch-card.css`, `word-search.css`, `fill-blanks.css`, `hotspot.css`, `triangle.css`, `word-cloud.css` (+ `fonts.css`, sus fuentes), `slide-footer.css`, `reactions-stream.css` (las nueve pensadas para navegadores de TV antiguos: sin grid, gap ni variables) y `game-intro.css` (intro; en TV antiguas cae a `.gi-legacy`, sin animaciones) |
| `health.html` | `tokens.css`, `health.css`, `health-devices.css` (tarjeta «Dispositivos»: tabla por tipo de dispositivo con las anomalías resaltadas; solo variables de `health.css`) |
| `xiro-results-viewer.html` | `tokens.css`, `xiro-result-viewer.css`, `xiro-result-evolution.css` (sección «Evolución de preguntas» y aviso de pregunta repetida en el detalle; usa las variables de `xiro-result-viewer.css`), `word-cloud.css` + `fonts.css` (imagen de la nube de palabras en el detalle de la pregunta) |
| `error/*.html` | `common.css` |
| `legal/*.html`, `legal/en/*.html` | `common.css`, `output-index.css`, `index-style.css`, `tokens.css`, `legal.css` (medida de lectura de la tarjeta, índice de documentos en fichas con la actual marcada, títulos que no se salen con el texto ampliado y anillo de foco del logo sobre la jungla) |

## Los ficheros

- **`common.css`**: reset base y clases utilitarias de una sola propiedad
  (`bg-plum-600`, `p-4`, `rounded-2xl`, `hover:bg-camaleon-700`…). El HTML y el
  JS del proyecto usan estas clases directamente. Está minificado; las clases
  nuevas se añaden en la sección final **"Mantenido a mano"**, legible.
- **`output-admin.css`, `output-player.css`, `output-presenter.css`,
  `output-index.css`, `output-standalone.css`**: estilos propios de cada
  sección. El prefijo `output-` es histórico; son ficheros normales que se
  editan directamente.
- **`tokens.css`**: variables de diseño (colores de marca, escalas
  `plum`/`aubergine`/`camaleon` de 50 a 950, tipografía, radios, espaciado).
  Fuente de verdad junto con `DESIGN.md`.
- **El resto** (`admin.css`, `jugador-*.css`, `presenter*.css`, `tv.css`…):
  estilos de componente por página.

## Añadir una clase utilitaria

Antes de usar una clase en HTML o JS, comprueba que existe:

```bash
grep -c '\.bg-plum-300{' app/public/css/common.css
```

Si devuelve `0`, añádela al final de `common.css`, en la sección "Mantenido a
mano". Usa los valores de `tokens.css`; no inventes colores.

```css
.bg-plum-300{background-color:#e4abde}
.text-aubergine-800{color:#52335b}
.border-camaleon-600{border-color:#557400}
```

### Variantes

El nombre de la clase lleva el prefijo de la variante, y en el selector hay que
escapar `:` y `/` con `\`:

```css
/* hover: y focus: */
.hover\:bg-plum-700:hover{background-color:#793475}
.focus\:border-plum-500:focus{border-color:#b05baa}

/* group-hover: (el padre lleva la clase "group") */
.group:hover .group-hover\:text-plum-600{color:#94438e}

/* opacidad con barra: bg-plum-600/20 */
.bg-plum-600\/20{background-color:rgb(148 67 142/.2)}

/* responsive: md: = 768px, lg: = 1024px */
@media (min-width:768px){.md\:text-3xl{font-size:1.875rem;line-height:2.25rem}}
```

Orden: las variantes `hover:`/`focus:` van **después** de la clase base del
mismo color, para que ganen en la cascada. Las responsive van dentro de su
`@media`, después de las clases base.

### Clases construidas en JS

Si un fichero JS compone el nombre (`` `bg-${color}-100` ``), todas las
combinaciones posibles tienen que existir en `common.css`. Es preferible tener
en el JS un mapa con los nombres completos y literales, como
`_CUSTOM_CARD_COLORS` en `js/admin/modules/custom-question-cards.js`, para
poder buscarlos con `grep`.

## Paleta

- **Marca**: `plum` (ciruela) y `aubergine` (berenjena). No uses los morados o
  índigos genéricos (`purple`, `violet`, `indigo`) como color de marca; solo
  existen para colores de categoría (equipo "Morado", fichas del Trivial).
- **Acción principal del admin**: `camaleon-600` con hover `camaleon-700`.
- **Colores por rol** (jugador, presentador, TV, solitario, admin): ver
  `DESIGN.md` y `tokens.css`.

## Fuentes e iconos

Ningún recurso se carga de CDN. Las fuentes están en `public/fonts/` (licencias en
`public/fonts/licenses/`) y se declaran en `css/fonts.css`, una regla por línea;
el navegador solo descarga las que usa. Font Awesome está en
`public/vendor/fontawesome/`. Una fuente nueva necesita su fichero, su regla y su
entrada en `credits.html`.

## Caché

No hace falta tocar la versión de los ficheros. El middleware
`app/middlewares/assetVersioning.js` añade `?v=<hash del contenido>` a cada
`href` de CSS al servir el HTML, así que un cambio en un CSS invalida la caché
del navegador automáticamente.
