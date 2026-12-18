# Tareas

Lo pendiente, en orden. Se trabaja una tarea cada vez y solo cuando el propietario la aprueba. Al
terminarla, sale de aquí, se anota en el [journal](journal.md) y se refleja en la
[especificación](especificacion.md).

## Aprobadas

Ninguna por ahora.

## Propuestas

1. **Modelo de datos documentado.** Un `docs/modelo-datos.md` con el modelo de datos actual
   (`positions.json`, `prices-cache.json`, `settings.json`, `config.json`: campos, tipos y reglas) y
   un visor de ese documento en la pestaña «Dev», renderizado igual que el journal y la
   especificación.
2. **Visor de datos crudos.** En la pestaña «Dev», los ficheros JSON que guarda la app
   (`positions.json`, `prices-cache.json`, `settings.json`, `config.json`) como un árbol navegable
   y fácil de leer: nodos plegables, número de elementos, fechas e importes legibles. Solo lectura.
   La clave de Claude nunca aparece, porque no está en esos ficheros sino en el Administrador de
   credenciales.
3. **Tema oscuro.** Selector rápido Claro / Oscuro / Sistema, a mano en la cabecera y también en
   Ajustes. Se recuerda entre sesiones (en `settings.json`). Las dos ediciones lo tienen.
4. **Informe fiscal anual.** Por cada venta del año: lotes vendidos (FIFO), coste y venta con
   comisiones, y ganancia o pérdida en euros con el tipo BCE guardado. Exportable para la
   declaración de la renta.
5. **Gráfico de evolución** de cada posición desde la compra.
6. **Exportar datos y copia de seguridad** (CSV o copia con un clic).

## Ideas para más adelante

- **Versionado del modelo de datos** (por definir): cómo numerar los cambios del modelo y migrar
  los datos existentes. `positions.json` ya guarda `schemaVersion: 1` como punto de partida.
- Proveedor de precios alternativo con clave (Twelve Data, EODHD o Financial Modeling Prep) si Yahoo
  falla de forma persistente.
- Firmar el instalador para evitar el aviso de SmartScreen.
