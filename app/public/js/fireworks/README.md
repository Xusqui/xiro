# Fuegos artificiales del podio final

Fuegos de fondo del podio final en el presentador, con la configuración de admin «Fuegos». La vista
previa de admin (`fireworks-preview.html`) usa el mismo código. Basado en el CodePen de Caleb Miller
(https://codepen.io/MillerTime/pen/XgpNwb, licencia MIT en `LICENSE.txt`).

## Ficheros

```
public/js/fireworks/
├── utils.js        # MyMath, colores, createBurst, DirtyBounds (zona sucia del lienzo principal)
├── stage.js        # Stage: un lienzo con dpr y escala de calidad
├── particles.js    # Star, Spark, BurstFlash (con pool de objetos)
├── shells.js       # Tipos de fuego (Shell) y efectos
├── sound.js        # soundManager
├── simulation.js   # stepParticles: un paso de simulación
├── render.js       # renderFrame: dibujo de un frame en los dos lienzos
├── quality.js      # FireworksQuality: regulador de resolución interna
└── fireworks.js    # FireworksController: lienzos, bucle, lanzamientos
public/js/core/frame-pacer.js   # XiroFramePacer, compartido con el podio 3D
```

Son scripts clásicos (sin módulos) y se cargan en este orden en `presentador.html` y en
`fireworks-preview.html`: utils, stage, particles, shells, sound, simulation, render, quality,
`core/frame-pacer.js` y fireworks. `__tests__/fireworks-controller.test.js` falla si las dos páginas
no cargan la misma lista o si el pacer o el regulador van después del controlador.

## Uso

`presenter/presenter-podio-fireworks.js` crea el controlador al renderizar el podio
(`startFireworks({ behindPodium })`) y lo destruye al salir (`stopFireworks()`). Con el podio 3D,
`behindPodium` pone los fuegos detrás de los bloques y activa `transparentTrails`. Con «reducir
movimiento» no se lanzan.

## Rendimiento

Lo caro es el relleno de píxeles, no la CPU: el hilo principal gasta unos 0,2 ms por frame, pero
fundir las estelas y borrar el lienzo principal recorre la pantalla entera en cada frame, y en 4K o
con dpr 2 eso pasa del presupuesto de 16,7 ms. Reglas:

- **Ritmo**: `XiroFramePacer` limita a ~60 fps saltando un número entero de refrescos (120 Hz → 60,
  144 Hz → 72, 240 Hz → 60). La física va por tiempo real, así que el movimiento no cambia.
- **Resolución adaptativa**: `FireworksQuality` solo baja la resolución interna si se pierden frames
  de forma sostenida, por escalones de ×0,8, nunca por debajo del equivalente a 1080p (2 MP), y vuelve
  a subir tras 5 s limpios (el doble de espera si una subida sale mal, hasta 1 min). Al cambiar de
  escala se conservan las estelas. Con 1080p o menos nunca actúa. El tamaño en pantalla no cambia.
- **Borrado parcial**: el lienzo principal borra solo la zona dibujada en el frame anterior
  (`DirtyBounds`). Todo lo que se dibuje en él debe entrar en `fw.mainBounds`.
- **Fundido de estelas**: con estelas opacas (podio clásico) es un solo relleno negro
  semitransparente source-over por frame. El lienzo tiene que seguir opaco: tras cada cambio de
  tamaño se rellena de negro por debajo una vez (`trailsNeedBlack`). Con `transparentTrails`
  (podio 3D) se reduce la alpha con destination-in.
- **Simulación intocable**: el orden de las operaciones y de las partículas fija el reparto de los
  números aleatorios. `fireworks-controller.test.js` compara el estado con una referencia fija
  (semilla 12345, 1280×720, 60 Hz); si cambia, el dibujo cambia.
- El redimensionado de la ventana se aplica 150 ms después del último evento.

## Problemas frecuentes

- No se ven: comprobar que `fireworks.css` está cargado, el orden de los scripts y la consola.
- Se quedan en pantalla al cambiar de pantalla: `stopFireworks()` debe llamarse al salir del podio.
- Tirones en Safari de Mac solo a pantalla completa y solo en un monitor, aunque se baje la
  resolución: suele ser el refresco variable del monitor (Adaptive-Sync, p. ej. 40-60 Hz). Con el
  monitor a 60 Hz fijos (Ajustes del Sistema → Pantallas → Frecuencia de actualización) va fluido.
  No es del código: pasa igual con los fuegos y el podio 3D apagados, y Chrome no lo sufre.
