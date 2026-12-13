# Juegos completos para XiRo (`juego.json` → `.xirogame`)

`xiroslide.mjs game juego.json` construye un juego personalizado entero y lo comprueba con el validador real de XiRo. Ejemplo que pasa el selftest: `../examples/juegos/bici.json`.

```json
{
  "game": { "name": "Pon tu bici a punto", "language": "es", "cover": { "slide": 1 }, "use_streaks": true },
  "items": [
    { "slide": { "background": { "color": "#f7c600" }, "elements": [] } },
    { "howto": "hotspot" },
    { "question": { "question_text": "Toca la cadena", "type": "hotspot", "time_limit": 25,
        "url_recurso": "bici.png", "hotspot_area": { "points": [[370, 580], [760, 556], [760, 724]] } } }
  ]
}
```

Las claves que empiezan por `_` son comentarios. Cualquier otra clave desconocida es un error.

## `game`: ajustes

| Clave | Valor |
|---|---|
| `name` | Obligatorio. Nombre del juego; el banco importado se llama igual. |
| `language` | `es`, `ca`, `en`, `eu`, `gl`, `fr`, `de`, `pt`, `ja`, `zh`. |
| `cover` | Portada: un archivo o URL de imagen, `{ "svg": "<svg …>" }`, o `{ "slide": N }` para usar la diapositiva N (contando solo diapositivas). Sin ella, el juego va sin portada. |
| `use_streaks`, `streak_threshold` (1–20), `streak_bonus_percentage` (0–2) | Bonus por racha de aciertos. |
| `use_double_streaks`, `double_streak_threshold`, `double_streak_bonus_percentage` | Segunda racha, con los mismos límites. |
| `use_random_points`, `random_points_min`, `random_points_max` | Puntuación al azar. |
| `visible_to_presenter` | `true` por defecto. |
| `slide_theme` | Tema de las diapositivas nuevas, o `null`. Normalmente no hace falta: las del archivo ya llevan sus colores. |

No lleva PIN (XiRo crea uno al importar) ni contraseña de lanzamiento (se pone en el panel).

## `items`: el juego, en orden

De 1 a 1000 elementos. Cada uno lleva **una sola** de estas claves:

- `slide`: una diapositiva libre, `{ background, elements, layout }`, con la misma sintaxis que en `formato.md`. Aquí no valen las imágenes enlazadas (`"embed": false`): todo viaja dentro del archivo. Los vídeos sí van por URL, como elemento `video`.
- `howto`: instrucciones animadas y con voz de un tipo de pregunta. El valor es el tipo: `"quiz"`, `"hotspot"`, `"triangle"`… Ponla justo antes de la primera pregunta de un tipo poco conocido; no hace falta para `quiz`.
- `question`: una pregunta, con las claves y reglas de `banco.md`, más lo de abajo.

Las diapositivas antiguas (`text`, `image`, `text-image`, `comment`, `info`, `video`) no se generan: una diapositiva libre hace lo mismo.

## Preguntas: imágenes, audios y área

Donde un banco lleva `null`, un juego lleva el recurso:

| Campo | Qué admite |
|---|---|
| `url_recurso` | Recurso principal: imagen o audio (MP3, WAV, OGG o WebM, hasta 10 MB). |
| `question_image_url` | Imagen del enunciado. |
| `option_image_url` (en una opción) | Imagen de la respuesta. |

Cada uno es una ruta (relativa al `juego.json`, absoluta o con `~`), una URL, o `{ "svg": "<svg …>" }` para un dibujo tuyo. Las imágenes admiten hasta 5 MB; si pesan más, se reducen. Sin recurso, quita el campo o ponlo en `null`. `tipo_contenido` sobra: sale del archivo.

XiRo no admite SVG fuera de las diapositivas, así que aquí se pasa a PNG con Chrome. Sin Chrome, usa PNG o JPEG.

`hotspot` («Toca la imagen») necesita:
- `url_recurso`: la imagen.
- `hotspot_area`: `{ "points": [[x, y], …] }`, de 3 a 30 vértices **en píxeles de la imagen original** (en un SVG, unidades de su `viewBox`; si `width`/`height` no tienen la proporción del `viewBox`, se tiene en cuenta el margen o el recorte que pone `preserveAspectRatio`), dados en orden alrededor de la zona.
- `hotspot_tolerance` (opcional): % del ancho a partir del cual un toque fuera ya no puntúa; 5 por defecto.
- `image_credit` (opcional): autor y licencia de la foto, hasta 300 caracteres. Ponlo siempre que la imagen no sea del usuario ni un dibujo tuyo.

La orden deja `elemento-N-area.png` con el área pintada encima: ábrelo siempre.

Otras claves opcionales de cualquier pregunta: `hint` y `justification`.

## Salida

- `~/Downloads/<nombre>.xirogame` (o `--out`). Solo sobrescribe archivos que generó la skill.
- Vista previa en `<carpeta del spec>/<nombre>-preview/`: `index.html`, `slide-N.png` y `elemento-N-area.png`. Cada construcción borra las de la anterior que ya no correspondan.
- `--no-preview` no pinta ni mide las diapositivas; `--no-write` solo comprueba.
- Límite: 100 MB por archivo. Un recurso repetido se guarda una sola vez.
