---
name: xiro
description: Diseña diapositivas libres para XiRo a partir de una descripción y las entrega como archivo .xiroslide (para «Importar archivo») y copiadas al portapapeles (para «Pegar»), con vista previa PNG comprobada. También revisa, previsualiza o modifica archivos .xiroslide exportados de XiRo. También crea juegos personalizados completos (.xirogame, para «Importar juego»), con diapositivas, instrucciones y preguntas en su orden, y, si el usuario lo pide, bancos de preguntas (JSON formato 2, con el esquema de XiRo) listos para importar. Úsala siempre que el usuario diga «dile a /xiro…», «/xiro …», pida una diapositiva, lámina o slide para XiRo o para un juego personalizado de XiRo, mencione un .xiroslide o un .xirogame, pida un juego, una partida o un concurso para XiRo, o pida preguntas, un banco de preguntas o un cuestionario para XiRo, aunque no nombre la skill.
argument-hint: "[descripción de la diapositiva, del juego completo o de las preguntas]"
---

# /xiro: diapositivas libres, juegos completos y bancos de preguntas para XiRo

Petición: $ARGUMENTS

**Qué se pide.** 
- **Diapositivas**: sigue esta guía.
- **Un juego** (juego personalizado, partida, concurso, presentación con preguntas, «explica X y pregunta sobre ello»), o diapositivas y preguntas a la vez: ve a «Juegos completos». Sale un solo `.xirogame`.
- **Solo preguntas**, un banco o un cuestionario: ve a «Bancos de preguntas» y no hagas diapositivas.

Sin petición expresa de preguntas ni de un juego, esta skill solo hace diapositivas.

Hay que entregar una o varias diapositivas libres (`slide_type: canvas`) bien diseñadas, en un `.xiroslide` que XiRo importe **sin avisos**, y además en el portapapeles. Todo pasa por la herramienta de la skill, que normaliza, valida y pinta con los módulos reales de XiRo (copiados en `scripts/lib/xiro/`, formatVersion 7: estilo, formas libres, texto tipo Word, tablas, gráficos, roles y patrones), así que la vista previa es la de XiRo.

## Herramienta

```bash
node ~/.claude/skills/xiro/scripts/xiroslide.mjs build   <spec.json> [--out DIR|archivo.xiroslide] [--no-copy] [--no-preview]
node ~/.claude/skills/xiro/scripts/xiroslide.mjs check   <archivo.xiroslide> [--preview]   # qué haría XiRo al importarlo + vista previa
node ~/.claude/skills/xiro/scripts/xiroslide.mjs unpack  <archivo.xiroslide> [--dir DIR]   # .xiroslide → spec.json + assets/ para modificarlo
node ~/.claude/skills/xiro/scripts/xiroslide.mjs copy    <archivo.xiroslide>               # copiar un .xiroslide al portapapeles
node ~/.claude/skills/xiro/scripts/xiroslide.mjs preview <spec.json|archivo.xiroslide>     # solo vista previa
node ~/.claude/skills/xiro/scripts/xiroslide.mjs game    <juego.json> [--out DIR|archivo.xirogame] [--no-preview] [--no-write]   # juego completo
node ~/.claude/skills/xiro/scripts/xiroslide.mjs check   <archivo.xirogame>                # ¿lo importaría XiRo? Si no, dónde falla
node ~/.claude/skills/xiro/scripts/xiroslide.mjs bank    <banco.json>                      # banco de preguntas
```

Si la skill está en otra carpeta, usa la ruta base que indica Claude Code al cargarla. Escribe la ruta completa en cada orden: las variables de shell no pasan de una llamada a otra.

Necesita Node 18 o superior y ninguna dependencia. `build`:
- escribe `<nombre>.xiroslide` en `~/Downloads` (o en `--out`). Solo sobrescribe archivos que generó la propia skill; si el nombre está cogido por otro, añade `-2`, `-3`…;
- lo copia al portapapeles (pbcopy, comprobado);
- deja la vista previa en `<carpeta del spec>/<nombre>-preview/`: `index.html` y `slide-N.png`;
- lista los AVISOS de diseño: letra reducida para caber, texto cortado, palabras partidas, palabras solas en la última línea, contraste medido sobre los píxeles reales, líneas que se montan, elementos fuera del lienzo, imágenes que no llenan su caja…

Si `build` da `ERROR`, no se genera nada. Lee el mensaje, corrige el spec y repite.

## Flujo

1. **Entender la petición.** Qué contenido lleva, cuántas diapositivas, para qué sirve (portada, reglas, ronda, pregunta, información, descanso, cierre…), qué estilo y colores, y qué imágenes ha dado el usuario (rutas o URL).
   - Los textos que dé el usuario van tal cual. Los que faltan, escríbelos tú: breves y en el idioma del usuario (español por defecto, bien acentuado).
   - No preguntes salvo que falte algo imprescindible que no se pueda inventar, como «mi logo» sin archivo. Lo demás (estilo, paleta, textos de apoyo, composición) lo decides tú y lo cuentas al final.
2. **Dirección de arte y diseño.** Lee entera la sección 0 de `references/diseno.md` (dirección de arte, tópicos de IA que no son punto de partida, revisión final) y es obligatoria. Decide una identidad visual que salga del tema, el público, el propósito y el tono, y apúntala en `_estilo`. Luego lee el resto de `diseno.md` (rejilla, métricas de las fuentes, paletas, SVG) y `references/formato.md` (sintaxis del spec). Los `examples/` enseñan técnicas, no son plantillas: no copies su aspecto. Elige la composición de cada diapositiva por su contenido, sin repetir la misma en toda la serie. Calcula el alto de cada caja de texto con la fórmula de la guía antes de escribirla.
3. **Escribir el spec.** Hazlo en una carpeta de trabajo: `$CLAUDE_JOB_DIR/tmp/xiro/<slug>/` si existe esa variable, si no `${TMPDIR:-/tmp}/xiro/<slug>/`. Las imágenes del usuario se referencian por su ruta absoluta, sin copiarlas. Los iconos, fondos y gráficos van como `svg` en línea. Varias diapositivas van en un mismo spec (`slides`), con la misma rejilla y la misma paleta.
4. **Construir:** `node ~/.claude/skills/xiro/scripts/xiroslide.mjs build <carpeta>/spec.json`. Usa `--out` si el usuario quiere el archivo en otra carpeta, y `--no-copy` si no quiere que se toque su portapapeles.
5. **Revisar.** Abre con Read **cada** `slide-N.png` y lee los AVISOS. Corrige lo que estorbe y vuelve a construir, hasta 3 vueltas:
   - todos los avisos de texto reducido, cortado o partido, de palabras solas y de contraste;
   - lo que se ve mal: desalineado, apretado, vacío descompensado, jerarquía floja, poco legible a ×0,2 (móvil).

   - la **revisión final de dirección de arte** (sección 0 de `diseno.md`): mira todos los PNG juntos y responde a sus siete preguntas. Si la serie parece una presentación genérica de IA, con tarjetas repetidas, paleta o letra previsibles, adornos que no aportan o la misma composición una y otra vez, rediséñala.

   Puede quedar un aviso solo si es intencionado, y entonces lo explicas.
6. **Entregar.** Contesta en el idioma del usuario y en pocas líneas:
   - la ruta del `.xiroslide` y si quedó copiado en el portapapeles;
   - cómo meterlo en XiRo (abajo);
   - la ruta de la vista previa PNG;
   - las decisiones que tomaste: la dirección de arte y por qué encaja con el tema, la paleta, los textos que escribiste tú y las imágenes convertidas.

   Si el usuario sigue la sesión desde otro dispositivo y tienes `SendUserFile`, mándale el `.xiroslide` y los PNG.

### Cómo se importa en XiRo (para el mensaje final)

En el panel de administración, abre el juego personalizado y pulsa «Añadir diapositiva libre». Luego:
- **Pegar**: usa lo que hay en el portapapeles. Si el navegador no deja leerlo (XiRo por HTTP en la red local), XiRo abre un cuadro para pegarlo con ⌘V o Ctrl+V.
- **Importar archivo**: elige el `.xiroslide`.

Una sola diapositiva se abre en el editor: pulsa «Aplicar» y guarda el juego. Varias se añaden al final del juego tras confirmar. Para reutilizarlas en otros juegos, en ese mismo selector, Biblioteca → «Importar a la biblioteca».

## Modificar o revisar un .xiroslide existente

- «Cambia esta diapositiva» o «haz otra como esta»: primero `unpack <archivo> --dir <carpeta de trabajo>`; luego edita `spec.json` (las imágenes quedan en `assets/`); por último `build`. Las diapositivas exportadas de XiRo traen todas las props explícitas, así que no habrá avisos de valores por defecto.
- «¿Está bien este archivo?»: `check <archivo> --preview` dice qué haría XiRo (si lo rechaza, qué quitaría y por qué) y enseña la vista previa.

## Reglas

- Nunca escribas a mano el `.xiroslide`, el base64 ni los ids. Todo sale de `build`.
- No digas que está listo si `build` falló o si no has mirado los PNG.
- Imágenes: solo las que dé el usuario (archivo o URL suya) o SVG que dibujes tú. No busques ni descargues fotos de internet por tu cuenta. Nunca inventes datos, gráficos, fotos ni pruebas científicas o clínicas.
- Atajos: `layout` + `role` sin caja coloca el elemento en el hueco del patrón; tabla con `columns` + `rows` y alto automático; gráfico con `props.data` (crea la tabla oculta). Pautas de patrones, tablas, gráficos y temas: `references/diseno.md` sección 5b.
- Respeta los límites de XiRo: 50 elementos por diapositiva, 20 px mínimo por lado, las 8 fuentes de la lista, tablas de hasta 20 × 10 celdas, gráficos de hasta 24 categorías y 8 series (siempre vinculados por `id` a una tabla de la misma diapositiva). Si el diseño pide más, simplifícalo o reorganízalo.

## Juegos completos

Un `.xirogame` lleva un juego personalizado entero: ajustes, portada, diapositivas libres, instrucciones animadas y preguntas, en su orden y con todas sus imágenes y audios.

1. Lee `references/juego.md` (formato), `references/banco.md` (reglas de cada tipo de pregunta) y, para las diapositivas, lo que pide el paso 2 del flujo de arriba: la dirección de arte también es obligatoria aquí.
2. **Guion antes que diseño.** Decide el recorrido del juego: qué se cuenta, en qué orden y qué se pregunta después de contarlo. Cada pregunta repasa algo ya explicado o abre lo que viene; nada de bloques de 10 diapositivas seguidas sin preguntar. Varía los tipos de pregunta según el contenido. Los datos salen de lo que dé el usuario o de fuentes que hayas leído (archivos del repo, documentos): no inventes hechos, y apunta los que añadas tú para decírselo.
3. Escribe `juego.json` en la carpeta de trabajo. Con más de 5 o 6 diapositivas es mejor generarlo con un script corto (Node o Python) que repita rejilla, paleta y estilos. Ejemplo completo: `examples/juegos/bici.json`.
4. `node ~/.claude/skills/xiro/scripts/xiroslide.mjs game <carpeta>/juego.json`. Con `ERROR` no se genera nada: corrige y repite. El mensaje dice el elemento y el campo.
5. **Revisa** como en el flujo de diapositivas: abre cada `slide-N.png`, corrige los AVISOS y pasa la revisión final de dirección de arte. Abre también cada `elemento-N-area.png`: el área de «Toca la imagen» va pintada en magenta y tiene que cubrir lo que pide la pregunta. Repasa la lista numerada que imprime la orden: es el orden del juego. En un juego con decisiones, abre `camino.png` y comprueba que cada opción lleva a donde dice la historia.

**Juegos con decisiones** («elige tu aventura», «que el público decida», ramas): la opción más votada de una encuesta decide el paso siguiente. Cada elemento lleva `key` y `next`, y las encuestas que deciden, `to` (un destino por opción). Solo encuestas, nubes de palabras, diapositivas e instrucciones: nada que puntúe. Ramas que se reúnen, nunca bucles. Formato en `references/juego.md` («Juegos con decisiones»); ejemplo: `examples/juegos/volcan.json`. En el guion, escribe primero el mapa (qué decide cada encuesta y a dónde lleva) y después las diapositivas de cada rama.
6. Entrega: la ruta del `.xirogame`, cómo importarlo (panel → Juegos personalizados → «Importar juego»), el recorrido en pocas líneas, las decisiones de diseño y los datos que hayas añadido tú para que los revise. No se copia al portapapeles: XiRo importa el juego solo como archivo.

XiRo crea el juego y un banco con sus preguntas (oculto al presentador), los dos con PIN nuevo. Guarda el `juego.json`: para cambiar algo se edita y se vuelve a construir. No hay `unpack` de `.xirogame`.

## Bancos de preguntas

Solo si el usuario lo pide. Se genera un JSON de banco (formato 2) con la estructura de `references/banco-schema.json`, copia de `app/public/data/schema.json` de XiRo.

1. Lee entero `references/banco.md`: reglas de cada uno de los 13 tipos, límites y qué dejar en `null` (imágenes, audios, área de `hotspot`).
2. Entiende la petición: tema, número de preguntas, tipos, idioma (el del usuario por defecto), dificultad, tiempo. Lo que el usuario escriba va tal cual; lo que falte lo decides tú. Sin tipo indicado, `quiz` de 4 opciones. No preguntes salvo que falte algo imprescindible.
3. Escribe el banco en la carpeta de trabajo (como en el flujo de diapositivas) y ejecuta:
   `node ~/.claude/skills/xiro/scripts/xiroslide.mjs bank <carpeta>/banco.json [--out DIR|archivo.json]`
   Valida con las reglas de XiRo y deja `~/Downloads/<nombre>.json`. Si da `ERROR`, no escribe nada: corrige y repite.
4. Entrega, en el idioma del usuario y en pocas líneas: la ruta del `.json`, cuántas preguntas de cada tipo, cómo importarlo (panel de bancos de preguntas de XiRo → «Importar»), qué datos o cifras conviene que revise y qué preguntas pueden llevar imagen o audio, que se añaden después en XiRo!.

Reglas propias: no inventes hechos ni cifras, no rellenes `media` ni rutas de recursos, no añadas campos fuera del esquema y no digas que está listo si `bank` falló.

## Mantenimiento

La skill no lleva una copia a mano de las reglas: usa los ficheros reales de XiRo copiados en `scripts/lib/xiro/`, con la misma estructura que en el repo (`origin.json` dice de qué versión y commit salieron). Son el modelo y sus módulos (`public/js/core/slide-canvas-*.js`, `slide-package.js`, `video-source.js`), el render y `css/slide-canvas.css`, los validadores Joi (`CanvasSlideValidator.js`, `CanvasTextSchema.js`, `CanvasTableSchema.js`, `SlidePackageValidator.js`), la importación (`services/slide-package/*`), el formato y el validador de los juegos completos (`game-package.js`, `GamePackageValidator.js`, `import-media.js` y los esquemas de preguntas que cargan), las fuentes del lienzo y el build de navegador de joi. La lista está en `scripts/lib/vendor-files.mjs`.

Cuando XiRo cambie el formato:
1. `node ~/.claude/skills/xiro/scripts/sync-xiro.mjs <ruta a la carpeta app de XiRo>` vuelve a copiar esos ficheros. Si XiRo añade un módulo nuevo que cargan los que ya están, añádelo a `vendor-files.mjs`.
2. Si hay props nuevas, añádelas al spec en `scripts/lib/build-extras.mjs` (con mensajes claros) y a `references/formato.md`. Lo demás (normalizar, validar, pintar) ya sale de XiRo.
3. `node ~/.claude/skills/xiro/scripts/selftest.mjs --xiro <ruta a la carpeta app de XiRo>` comprueba:
   - que la copia es idéntica al repo;
   - que los ejemplos se construyen sin avisos, medidos en Chrome;
   - que la simulación de importación da lo mismo que el importador real del repo, en más de 60 paquetes de diapositivas y 40 de juegos, buenos y malos;
   - que cada tipo de pregunta, campo y tema de instrucciones de XiRo tiene su sitio en la skill (`lib/game-questions.mjs`, `lib/bank.mjs`).

   Copia los módulos a una carpeta temporal, así que no ejecuta nada dentro del repo.
