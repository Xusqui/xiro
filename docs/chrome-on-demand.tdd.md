# Evidencia TDD de Chrome bajo demanda

El alcance sale de la solicitud de exportar un juego personalizado a PDF desde el panel, con Chrome detenido antes y después de su uso. No se usó un plan externo.

## Comportamientos verificados

| Comportamiento | Prueba | Evidencia |
| --- | --- | --- |
| La exportación reserva Chrome, genera el PDF, cierra el navegador y libera Chrome antes de enviar el archivo | `app/services/__tests__/chrome-on-demand.test.js` | El caso pasa por el servicio real de PDF y el manejador del actualizador con Puppeteer y transporte HTTP simulados |
| Dos exportaciones comparten el arranque y el apagado espera a la última | `app/services/__tests__/chrome-on-demand.test.js` | Dos reservas simultáneas provocan un arranque. Chrome sigue activo al liberar la primera |
| Se recupera un arranque fallido, una reserva abandonada, un apagado fallido y una respuesta perdida | `app/services/__tests__/chrome-on-demand.test.js` | Las pruebas comprueban que Chrome acaba detenido y que se puede exportar de nuevo |
| El controlador aplica el perfil `pdf` solo a Chrome, prefiere la imagen local y espera una respuesta HTTP | `app/updater/__tests__/chrome-on-demand-docker.test.js` | Se verifican los comandos Compose, la descarga cuando falta la imagen y la limpieza tras superar los tiempos de espera |
| Chrome queda fuera del arranque normal | `docker compose -f <plantilla> config --format json` con y sin `--profile pdf` | Validación satisfactoria de las tres plantillas. Chrome aparece solo con el perfil activo y tiene política de reinicio `no` |

## Resultados

- **RED.** `npm run test:clean -- --runInBand chrome-on-demand.test.js` falló inicialmente con `Cannot find module '../../updater/chrome-lifecycle'`. La segunda iteración produjo fallos de comportamiento al esperar `--pull never` y la recuperación si faltaba la imagen. Resultado observado en esa iteración: 2 pruebas fallidas y 8 aprobadas.
- **GREEN.** Desde `app/`, `npm run test:clean -- --runInBand chrome-on-demand deployment.test.js update-job.test.js version.test.js` pasó 67 pruebas en 5 suites. `npm run lint`, `bash -n manage.sh` y `git diff --check` pasaron.
- **Cobertura.** Desde `app/`, `npm run test:coverage -- --runInBand chrome-on-demand --collectCoverageFrom=services/pdf-chrome-lease.js --collectCoverageFrom=updater/chrome-lifecycle.js --collectCoverageFrom=updater/chrome-service.js --coverageReporters=text` pasó 16 pruebas. Los tres archivos nuevos alcanzaron en conjunto 98,76 % de líneas, 86,95 % de ramas, 95,45 % de funciones y 98,90 % de sentencias.
- **Límites de la verificación.** La sesión no tenía acceso a un daemon de Docker y la apertura de sockets locales devolvía `EPERM`. Queda pendiente comprobar una exportación con Browserless real en el NAS. Las pruebas permanecen en los directorios locales ignorados por el repositorio. Los checkpoints Git se omitieron porque el directorio `.git` es de solo lectura y las reglas del repo prohíben forzar la inclusión de esas pruebas.

## Corrección del cierre del navegador

- **RED.** `npm run test:clean -- --runInBand --testPathPattern='pdf|PDF|chrome-on-demand'` reprodujo 20 fallos en `pdf-and-answer-html.test.js`. El navegador simulado devuelve `undefined` al cerrarse y el servicio intentaba llamar a `.catch()` sobre ese valor.
- **GREEN.** Tras usar `await` dentro de `try/catch`, `npm run test:clean -- --runInBand --testPathPattern='pdf|PDF|chrome-on-demand|slide-types.contract|howto-slide'` pasó 238 pruebas en 17 suites. Las pruebas existentes se conservaron tal como estaban.
