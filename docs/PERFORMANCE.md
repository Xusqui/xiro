# Rendimiento

Qué hace XiRo! para cargar rápido, cómo se comprueba y qué no hay que romper. Todo es automático: ningún fichero se genera a mano ni hay paso de compilación.

## Carga de las páginas

| Pieza (`app/middlewares/`) | Qué hace |
|---|---|
| `assetVersioning.js` | Pone `?v=<hash del contenido>` a cada JS, CSS y JSON de textos. Cambia el fichero, cambia la dirección. |
| `staticCacheControl.js` | Un año de caché para lo que lleva versión y para las subidas con nombre único; el HTML, sin caché. |
| `compressedAssetCache.js` + `compressedAssetStore.js` | Brotli al máximo (o gzip sin HTTPS) una sola vez por fichero y en memoria. Mientras se prepara, responde `compression` como siempre. |
| `modulePreload.js` | Anuncia en el HTML los módulos ES que la página va a importar, para no descubrirlos en cascada. |
| `scriptBundles.js` | Junta en `/js/bundles/<página>-<n>.js` los scripts clásicos seguidos de admin, presentador, jugador y standalone. |
| `i18nBundles.js` | Junta los textos de un idioma en `/js/i18n/bundles/<idioma>/<secciones>.json`. Si falla, `i18n-core.js` pide las piezas sueltas. |

Reglas:

- Los HTML del disco siguen con sus `<script>` sueltos: se agrupan al servir. Un script nuevo se añade como siempre y entra solo en su grupo.
- Dentro de un grupo solo van scripts **seguidos**, con el mismo `defer` y el mismo modo estricto, y con solo comentarios en medio. Un `<script>` inline o un módulo parte el grupo.
- En un error del navegador, el comentario `/* js/….js */` dentro del grupo dice de qué fichero es.
- `tv.html` e `index.html` quedan fuera a propósito (televisores antiguos): una sola línea que no entiendan dejaría en blanco todo el grupo.

## Panel de administración

- Las listas (bancos, mezclas, personalizados, Trivial) se piden con `cargarListaDeVista()` (`list-loading.js`): esqueleto si tarda más de 150 ms, «Reintentar» si falla, y descarta la respuesta de una sección que ya no se ve.
- Las tarjetas llevan `content-visibility: auto` (`admin-list-loading.css`): solo se calculan las cercanas a la pantalla. Por eso las listas no se paginan: el buscador necesita la lista entera.
- `getAllBanksWithCounts()` comparte la petición en curso. Los editores piden el juego y los bancos a la vez.

## Servidor

- **Documentos a Markdown** (Generador IA y diapositivas con IA): `ai-generator/markdown/document-thread.js` los convierte en un hilo aparte, de uno en uno por proceso, con 60 s y 384 MB de límite. En el hilo principal, un PDF de 178 páginas paraba 230 ms las partidas de ese proceso (medido en un Mac). Cualquier otro cálculo largo debe ir también en un hilo.
- **PDF y generación con IA** no usan cola: el trabajo lo hacen Chrome o el proveedor de IA, y el proceso solo espera.
- **Consultas e inserciones** en lote (`unnest`, `= ANY`), nunca una por fila.
- **Lo lento queda en el log**: `infrastructure/observability/slow-operations.js` avisa con `Petición lenta` y `Consulta lenta` a partir de 500 ms, las dos con el mismo `traceId`. Nunca valores de la consulta. Las consultas dentro de una transacción (`client.query`) no se vigilan por separado.

## Velocidad que ven los usuarios

`public/js/core/page-speed.js` (inicio, jugador, presentador, admin y Modo Solitario) escucha lo que mide el navegador y, al salir de la página, manda **una** vez una nota por medida: 0 bien, 1 regular, 2 lento.

| Medida | Bien hasta | Regular hasta |
|---|---|---|
| `ready` — página lista para usar | 3 s | 6 s |
| `fcp` — primer contenido | 1,8 s | 3 s |
| `lcp` — contenido principal | 2,5 s | 4 s |
| `ttfb` — respuesta del servidor | 0,8 s | 1,8 s |
| `inp` — respuesta al tocar | 200 ms | 500 ms |
| `cls` — saltos de la página | 0,1 | 0,25 |

- `POST /api/page-speed` (público, Joi con listas cerradas, 1000 por minuto e IP) suma contadores por página y clase de dispositivo. `counter-store.js` los guarda en memoria y los vuelca a Redis cada 10 s (es el mismo almacén que `DEVICE_LOGS.md`).
- `GET /api/health/page-speed?period=24h|7d|30d` (solo administradores) alimenta la tabla «Velocidad de carga de las páginas»: Configuración → Servidor → Salud del servidor → Dispositivos. En rojo, menos del 75 % de visitas buenas con al menos 20 visitas.
- Privacidad: sin tiempos sueltos, IP, apodo ni nada guardado en el dispositivo, y sin terceros. Está descrito en la política de privacidad (español e inglés); si cambia lo que se envía, hay que actualizarla.
- El fichero es ES5: la portada lo carga en televisores con webOS 3.5.

## Presupuestos

`app/scripts/measure-page-load.js` carga cada página con un móvil medio y 4G lento, sin caché, y falla si alguna se pasa de `app/scripts/page-load-budgets.js`. Se ejecuta en un ordenador con Chrome, contra la beta o producción:

```bash
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/measure-page-load.js https://mi-servidor
```

Los límites valen para HTTPS (HTTP/2). Por HTTP sin cifrar el navegador baja los ficheros de seis en seis y todo tarda más.

Medianas de 3 cargas, en local, con esa simulación (12-12-2026):

| Página | Peticiones | KB | Lista para usar |
|---|---|---|---|
| Jugador | 208 → 134 | 425 → 325 | 6,9 → 3,8 s |
| Presentador | 274 → 141 | 813 → 606 | 7,9 → 5,4 s |
| Administración | 297 → 73 | 963 → 695 | 6,0 → 5,2 s (primer contenido: 6,0 → 2,4 s) |
| Modo Solitario | 102 → 46 | 403 → 322 | 3,7 → 3,3 s |
