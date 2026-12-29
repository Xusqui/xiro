# Juego personalizado completo en un archivo (`.xirogame`)

Un `.xirogame` lleva un juego personalizado entero (ajustes, preguntas y diapositivas, en su orden) con todas sus imágenes y audios, para llevarlo a otra instalación de XiRo! o guardarlo. Plan y estado de las fases: `omit/PLAN_EXPORTAR_JUEGO.md`.

## Formato (versión 1)

```json
{
  "format": "xiro-game",
  "formatVersion": 1,
  "generator": "XiRo! 3.18.3",
  "exportedAt": "2026-12-04T10:00:00Z",
  "game": { "name": "Repaso de Historia", "language": "es", "image_url": "media:m1", "use_streaks": false, "slide_theme": null },
  "bank": { "questions": [ { "questionText": "¿Capital de Francia?", "type": "quiz", "options": [] } ] },
  "items": [
    { "kind": "question", "index": 0 },
    { "kind": "slide", "slide_type": "canvas", "slide_canvas": {}, "slide_footer": null },
    { "kind": "slide", "slide_type": "video", "slide_video": "https://…" }
  ],
  "media": { "m1": { "mime": "image/png", "data": "<base64>" } }
}
```

- `game`: los campos de crear un juego personalizado (`createCustomGameSchema`). El PIN no viaja: al importar siempre se crea uno nuevo, y si el archivo lo trae se descarta.
- `bank.questions`: solo las preguntas que usa el juego, en el formato de las preguntas de banco (`questionSchema`), aunque vinieran de varios bancos. El banco no lleva nombre, PIN ni portada: se derivan del juego al importar. Un juego sin preguntas puede omitir `bank`.
- `items`: el orden del juego. Una pregunta apunta a su posición en `bank.questions` (`index`, desde 0); una pregunta usada dos veces va una sola vez en el banco. Una diapositiva lleva los campos de su tipo (`customGameQuestionSchema`): `canvas`, `howto`, `video`, `text`, `image`, `text-image`, `comment` e `info`.
- `media`: una tabla para todo el archivo, como en el JSON de bancos (`docs/BANK_JSON_MEDIA.md`). Clave `m<número>`; MIME de imagen (PNG, JPEG, GIF, WebP, SVG) o de audio (MP3, WAV, OGG, WebM); datos en base64 sin saltos de línea.
- Sitios con recurso: portada del juego (`image_url`), `url_recurso`, `question_image_url` y `option_image_url` de las preguntas, `slide_image` de las diapositivas `image` y `text-image`, y fondo (`background.image`) e imágenes (`src`) del lienzo. Todos llevan `media:<clave>`. Los vídeos conservan su URL.
- Límite: 100 MB por archivo y 1000 elementos.
- `warnings` (opcional, solo al exportar): recursos que no se pudieron meter en el archivo, `{ code, value, where }` con `code` `media_unreadable` (no existe o no se puede leer), `media_unsupported` (no es imagen ni audio admitido) o `external_media` (URL de otra web, que no se descarga). Esos sitios conservan su ruta, así que al importar dan `external_media`: el archivo dice qué falta y dónde.

## Formato 2: juegos con decisiones

Solo los juegos con árbol (`docs/DECISION_GAMES.md`) se escriben con `formatVersion: 2`; los lineales siguen en la 1, que leen también las instalaciones anteriores (`GP.LINEAR_FORMAT_VERSION`, `GP.DECISION_FORMAT_VERSION`; `GP.FORMAT_VERSION` es la más alta que se lee, 2). Una instalación anterior responde `too_new` en vez de importar el juego sin caminos.

- `decisionTree`: el árbol tal cual (`{ version: 1, start, nodes: { <clave>: { x, y, next } | { x, y, options: [{ text, to }] } } }`).
- `decisionEndTone`: tono del final, `calm` o `celebrate` (`decision_end_tone` del juego). Va fuera de `game` para que una instalación que lee el formato 2 sin este ajuste lo ignore; un archivo sin él se importa con `calm`.
- Cada elemento lleva `node_key`, la clave de su paso. Sin árbol, `node_key` se descarta.
- El importador lo valida con `validateDecisionTree` (las mismas reglas que impiden lanzar: tipos admitidos, opciones con texto e iguales a las de la encuesta, destinos, bucles, pasos sueltos). Cada error es `bad_decision_tree` con `params.reason` (el código del mapa: `missing_destination`, `type_not_allowed`, `unreachable`…) y `where: { node, option, item }` (`item`, el elemento del archivo con esa clave). Un árbol con `formatVersion` 1 da `decision_tree_needs_v2`. El diálogo de importar pinta esos errores con los textos del mapa (`admin.decisions.error.*`).
- Validación del árbol: `application/validators/game-package-decisions.js`. Al importar, `insertCustomGame` guarda el árbol y las claves (`writeDecisionTree`, `writeNodeKeys`).

## Exportar

`GET /api/custom-games/:id/export` (sesión de admin o editor). Un editor solo exporta sus juegos (`assertEditorCanModifyResource`); el admin, todos. Responde el archivo como adjunto (`<nombre-del-juego>.xirogame`) con la cabecera `X-Xiro-Export-Warnings` (número de avisos). Errores: 400 id no válido, 403 `OWNER_FORBIDDEN`, 404 `GAME_NOT_FOUND`, 413 `GAME_PACKAGE_TOO_LARGE` (más de 100 MB; con los recursos se para en cuanto se pasa). Un juego con decisiones sale en el formato 2 (arriba).

- `services/game-package/export-query.js`: dos consultas (ajustes del juego; elementos en orden con su pregunta y opciones en JSON).
- `services/game-package/question-from-row.js`: fila de `questions` → pregunta del formato (inversa de `bank.service.js`; «Completa la frase» vuelve con corchetes).
- `services/game-package/package-media.js`: lee cada fichero de `/uploads/` una vez, tipo por sus bytes, y deja los avisos.
- `services/game-package/export.service.js`: junta todo; una pregunta repetida va una vez al banco.
- Admin, `public/js/admin/modules/custom-game-export.js`: botón de icono en la tarjeta de cada juego (entre PDF y borrar, solo si el juego es tuyo) y fila «Exportar a PDF» + «Exportar juego» en el editor (solo con el juego guardado). Con cambios sin guardar pregunta antes, porque se exporta lo guardado en el servidor. Tras descargar dice cuántos recursos no entraron.

## Importar

`POST /api/custom-games/import` (sesión de admin o editor; multipart, campo `file`, hasta 100 MB). Todo o nada:

1. Lee y valida todo: el validador y, después, cada recurso por sus bytes (`import-media.js`): imagen hasta 5 MB y audio hasta 10 MB, como los bancos; el audio solo como recurso principal de una pregunta; el SVG solo en el lienzo y sin contenido activo (`svg-guard.js`). Con cualquier error, 422 `GAME_PACKAGE_REJECTED` con `params.errors` (como mucho 200, cada uno con su `where`) y `params.total`, sin escribir nada.
2. Escribe cada recurso una vez en `/uploads/` (`import-<hash>.<ext>`, flag `wx`).
3. Una transacción: banco (solo si hay preguntas; nombre y portada del juego, oculto al presentador) con sus preguntas (`createBankWithQuestions`) y juego con sus elementos (`insertCustomGame`), cada `index` cambiado por el id nuevo. Los dos con PIN nuevo de 6 cifras (`newUniquePin`) y del usuario que importa. Nombre repetido: «(Importado)», «(Importado 2)»… Si algo falla, `ROLLBACK`.

Respuesta 201: `{ gameId, gameName, pin, bankId, bankName, bankPin, items, questions }` (`bank*` null sin preguntas). Otros errores: 400 `GAME_PACKAGE_NO_FILE` / `GAME_PACKAGE_INVALID`, 413 `GAME_PACKAGE_TOO_LARGE`, 422 `GAME_PACKAGE_TOO_NEW`, 503 `GAME_PACKAGE_NO_PIN`.

Errores de recursos (además de los del validador): `media_unsupported` (no es imagen ni audio admitido), `media_too_large` (`params.maxMb`), `media_not_allowed_here` (audio fuera del recurso principal, SVG fuera del lienzo) y `media_unsafe_svg`. Todos con `params.key`.

Admin: botón «Importar juego» en la cabecera de la lista de juegos personalizados (`public/js/admin/modules/custom-game-import.js`, estilos en `css/admin-game-package.css`). El diálogo acepta soltar o elegir el archivo, sube con barra de progreso (XHR; `fetch` no la da) y pasa a «Comprobando…»; si va bien resume juego, elementos, banco y PIN con «Abrir juego»; si no, «No se ha importado nada» con los errores como «Elemento 12 · Diapositiva libre · imagen 3: …» (como mucho 50 en pantalla, «y N más» y «Copiar errores», que también copia en HTTP sin la API del portapapeles). Los textos de cada código y ubicación están en `custom-game-import-text.js` (`admin.custom.package.*`, 10 idiomas).

Memoria medida (4 dic 2026): un archivo de 93 MB con 14 imágenes de 5 MB sube unos 190 MB de RSS sobre el propio archivo al leerlo y validarlo (pico de unos 280 MB por importación a la vez) y tarda unos 0,1 s en validarse.

La skill `/xiro` también genera `.xirogame` (`docs/XIRO_SKILL.md`) con copias de estos módulos: si cambian el formato, el validador o los esquemas de pregunta, ejecuta `sync-xiro.mjs` y `selftest --xiro app`.

## Código

- `public/js/core/game-package.js` (UMD, `window.XiroGamePackage`): constantes, `mediaRef`/`mediaKeyOf`, `forEachMediaSite`/`listMediaSites` (recorrido de los sitios con recurso, con su ubicación), `mapMedia` (copia con cada recurso cambiado; comparte la tabla `media` sin copiarla), `locate` (completa la ubicación de una pregunta con su elemento y enunciado) y `fileNameFor`.
- `application/validators/GamePackageValidator.js`: `validateGamePackage(data)` devuelve `{ value, errors }`. Valida todo y devuelve todos los errores; `value` es null si hay alguno. Los bytes de cada recurso no se miran aquí: se comprueban al importar.

## Errores

Cada error es `{ code, params, where }`. `where` dice dónde está, con posiciones desde 1 como en el editor:

- `{ section: 'game', field }`: ajustes del juego.
- `{ bank_question, item, question, question_type, field, option }`: una pregunta (`item` es el primer elemento que la usa; `question`, el enunciado recortado a 60 caracteres; `question_type`, su `type`).
- `{ item, slide_type, field, element }`: una diapositiva (`element`, el elemento del lienzo).
- `{ media }`: una entrada de la tabla `media`.
- `{ field }`: el sobre.

| `code` | Cuándo | `params` |
|---|---|---|
| `not_a_game_package` | No es un objeto o `format` no es `xiro-game` | |
| `too_new` | `formatVersion` mayor que el que conoce la instalación (HTTP 422 `GAME_PACKAGE_TOO_NEW`) | `version`, `supported` |
| `bad_envelope` | Falta `game` o `items`, `items` vacío, `media` no es un objeto… | `message` |
| `bad_game` | Un ajuste del juego no es válido | `message` |
| `bad_question` | Una pregunta no es válida | `message` |
| `bad_slide` | Una diapositiva no es válida | `message` |
| `unknown_item` | `kind` o `slide_type` desconocidos | `kind`, `slide_type` |
| `missing_question` | `index` no existe en `bank.questions` | `index` |
| `bad_media_entry` | Clave, MIME o base64 no válidos en `media` | |
| `missing_media` | `media:<clave>` que no está en `media` | `key` |
| `external_media` | Una imagen o audio que no es `media:<clave>` (URL de otra web, ruta de `/uploads/`…) | `value` |
| `bad_decision_tree` | Formato 2: el árbol no se puede jugar (`where`: `node`, `option`, `item`) | `reason` y los del mapa |
| `decision_tree_needs_v2` | Trae `decisionTree` con `formatVersion` 1 | `version` |

Los errores que vienen de Joi (`bad_envelope`, `bad_game`, `bad_question`, `bad_slide`) llevan, además de `message` (español, texto de reserva), los datos del fallo de `validation/error-facts.js`: `type` (tipo de Joi o de regla propia, p. ej. `string.max`, `hotspot.missing`), `field`, `value` (recortado a 200 caracteres), `length`, `count`, `limit`, `min`, `max`, `pos`, `dupePos` y `valids`, los que apliquen. El diálogo los explica en el idioma del panel con `public/js/admin/modules/import-error-text.js` (el mismo que «Importar preguntas»), p. ej. «Pregunta 3 «…» · Anagrama: la palabra «ELECTROCARDIOGRAMA» tiene 18 letras. Debe tener entre 7 y 10 letras.».

Con un error de sobre (`not_a_game_package`, `too_new`, `bad_envelope`) no se sigue validando; en los demás casos se devuelven todos.

## Pruebas

- `__tests__/game-package.contract.test.js`: falla si aparece un tipo de diapositiva (`SLIDE_INSERTS`, `customGameQuestionSchema`) o de pregunta (`question-types.js`) que el formato no recoge. Un tipo nuevo necesita su ejemplo en `__tests__/helpers/game-package-fixtures.js`.
- `application/validators/__tests__/GamePackageValidator.test.js` y `public/js/core/__tests__/game-package.test.js`.
- `application/validators/__tests__/GamePackageValidator.decisions.test.js`, `services/game-package/__tests__/export.decisions.test.js` y `__tests__/game-package.decisions.roundtrip.test.js` (formato 2).
- `__tests__/game-package.roundtrip.test.js`: importar y volver a exportar un juego con todos los tipos (más tema, audio, imagen del enunciado, SVG y puntuación de la selección múltiple) da el mismo juego. Usa la importación y exportación reales sobre `__tests__/helpers/game-package-memory-db.js`, una BD en memoria que solo entiende sus consultas: si se añade una consulta al importador o al exportador, hay que enseñársela.
- Admin: `custom-game-import-text.test.js`, `custom-game-import.test.js` y `custom-game-export.test.js`; `__tests__/game-package-export-wiring.test.js` comprueba botones, `<script>`, hoja de estilos y que cada clave de texto exista en los 10 idiomas.
- `services/game-package/__tests__/`: exportar (`export.service`, `package-media`, `question-from-row`, `export-query`) e importar (`import.service` con BD falsa, `import-media`, `import-names`); `services/db/__tests__/game-import-cores.test.js` para los núcleos con transacción abierta.
