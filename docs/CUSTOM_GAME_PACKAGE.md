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

## Exportar

`GET /api/custom-games/:id/export` (sesión de admin o editor). Un editor solo exporta sus juegos (`assertEditorCanModifyResource`); el admin, todos. Responde el archivo como adjunto (`<nombre-del-juego>.xirogame`) con la cabecera `X-Xiro-Export-Warnings` (número de avisos). Errores: 400 id no válido, 403 `OWNER_FORBIDDEN`, 404 `GAME_NOT_FOUND`, 413 `GAME_PACKAGE_TOO_LARGE` (más de 100 MB; con los recursos se para en cuanto se pasa).

- `services/game-package/export-query.js`: dos consultas (ajustes del juego; elementos en orden con su pregunta y opciones en JSON).
- `services/game-package/question-from-row.js`: fila de `questions` → pregunta del formato (inversa de `bank.service.js`; «Completa la frase» vuelve con corchetes).
- `services/game-package/package-media.js`: lee cada fichero de `/uploads/` una vez, tipo por sus bytes, y deja los avisos.
- `services/game-package/export.service.js`: junta todo; una pregunta repetida va una vez al banco.
- Admin, `public/js/admin/modules/custom-game-export.js`: botón de icono en la tarjeta de cada juego (entre PDF y borrar, solo si el juego es tuyo) y fila «Exportar a PDF» + «Exportar juego» en el editor (solo con el juego guardado). Con cambios sin guardar pregunta antes, porque se exporta lo guardado en el servidor. Tras descargar dice cuántos recursos no entraron.

## Código

- `public/js/core/game-package.js` (UMD, `window.XiroGamePackage`): constantes, `mediaRef`/`mediaKeyOf`, `forEachMediaSite`/`listMediaSites` (recorrido de los sitios con recurso, con su ubicación), `mapMedia` (copia con cada recurso cambiado; comparte la tabla `media` sin copiarla) y `fileNameFor`.
- `application/validators/GamePackageValidator.js`: `validateGamePackage(data)` devuelve `{ value, errors }`. Valida todo y devuelve todos los errores; `value` es null si hay alguno. Los bytes de cada recurso no se miran aquí: se comprueban al importar.

## Errores

Cada error es `{ code, params, where }`. `where` dice dónde está, con posiciones desde 1 como en el editor:

- `{ section: 'game', field }`: ajustes del juego.
- `{ bank_question, item, question, field, option }`: una pregunta (`item` es el primer elemento que la usa; `question`, el enunciado recortado a 60 caracteres).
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

Con un error de sobre (`not_a_game_package`, `too_new`, `bad_envelope`) no se sigue validando; en los demás casos se devuelven todos.

## Pruebas

- `__tests__/game-package.contract.test.js`: falla si aparece un tipo de diapositiva (`SLIDE_INSERTS`, `customGameQuestionSchema`) o de pregunta (`question-types.js`) que el formato no recoge. Un tipo nuevo necesita su ejemplo en `__tests__/helpers/game-package-fixtures.js`.
- `application/validators/__tests__/GamePackageValidator.test.js` y `public/js/core/__tests__/game-package.test.js`.
