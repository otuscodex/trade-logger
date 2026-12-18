# Tareas

Lo pendiente, en orden. Se trabaja una tarea cada vez y solo cuando el propietario la aprueba. Al
terminarla, sale de aquí, se anota en el [journal](journal.md) y se refleja en la
[especificación](especificacion.md).

## Aprobadas

Ninguna por ahora.

## Propuestas

1. **Aviso de actualización con la app abierta.** La app ya comprueba cada hora si hay versión
   nueva y la descarga en segundo plano, pero el botón para aplicarla solo aparece en la pantalla de
   bienvenida. Falta un icono o aviso discreto de «Actualizar» en la pantalla principal para
   reiniciar cuando se quiera, sin forzar nunca. Vale para la normal y para la Beta.
2. **Quitar las referencias al dictado.** La barra del intérprete queda como una simple entrada de
   texto en lenguaje natural; cómo llega el texto (teclado, dictado propio…) es cosa del usuario.
   Se quitan de la app el atajo Win+H y las menciones al dictado y al audio, y se actualiza la
   especificación.
3. **Novedades para todos.** Un `CHANGELOG.md` nuevo, separado del journal: qué cambia en cada
   versión publicada, en lenguaje de usuario. La app lo muestra en una pantalla de Novedades
   visible para todos.
4. **Modo desarrollo.** Un interruptor en Ajustes que muestra una pestaña «Dev» con el journal y la
   especificación.

   Para las dos: los `.md` del repo se incluyen al compilar y se muestran renderizados (títulos,
   listas, negritas, tablas, enlaces) con el estilo de la app; solo los fragmentos de código se ven
   como código. Cada versión enseña sus propios documentos y nada se escribe dos veces.
5. **Modelo de datos documentado.** Un `docs/modelo-datos.md` con el modelo de datos actual
   (`positions.json`, `prices-cache.json`, `settings.json`, `config.json`: campos, tipos y reglas) y
   un visor de ese documento en la pestaña «Dev», renderizado igual que el journal y la
   especificación.
6. **Visor de datos crudos.** En la pestaña «Dev», los ficheros JSON que guarda la app
   (`positions.json`, `prices-cache.json`, `settings.json`, `config.json`) como un árbol navegable
   y fácil de leer: nodos plegables, número de elementos, fechas e importes legibles. Solo lectura.
   La clave de Claude nunca aparece, porque no está en esos ficheros sino en el Administrador de
   credenciales.
7. **Tema oscuro.** Selector rápido Claro / Oscuro / Sistema, a mano en la cabecera y también en
   Ajustes. Se recuerda entre sesiones (en `settings.json`). Las dos ediciones lo tienen.
8. **Informe fiscal anual.** Por cada venta del año: lotes vendidos (FIFO), coste y venta con
   comisiones, y ganancia o pérdida en euros con el tipo BCE guardado. Exportable para la
   declaración de la renta.
9. **Gráfico de evolución** de cada posición desde la compra.
10. **Exportar datos y copia de seguridad** (CSV o copia con un clic).

## Ideas para más adelante

- **Versionado del modelo de datos** (por definir): cómo numerar los cambios del modelo y migrar
  los datos existentes. `positions.json` ya guarda `schemaVersion: 1` como punto de partida.
- Proveedor de precios alternativo con clave (Twelve Data, EODHD o Financial Modeling Prep) si Yahoo
  falla de forma persistente.
- Firmar el instalador para evitar el aviso de SmartScreen.
