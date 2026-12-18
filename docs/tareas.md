# Tareas

Lo pendiente, en orden. Se trabaja una tarea cada vez y solo cuando el propietario la aprueba. Al
terminarla, sale de aquí, se anota en el [journal](journal.md) y se refleja en la
[especificación](especificacion.md).

## Aprobadas

Ninguna por ahora.

## Propuestas

1. **Informe fiscal anual.** Por cada venta del año: lotes vendidos (FIFO), coste y venta con
   comisiones, y ganancia o pérdida en euros con el tipo BCE guardado. Exportable para la
   declaración de la renta.
2. **Gráfico de evolución** de cada posición desde la compra.
3. **Exportar datos y copia de seguridad** (CSV o copia con un clic).

## Ideas para más adelante

- **Versionado del modelo de datos** (por definir): cómo numerar los cambios del modelo y migrar
  los datos existentes. `positions.json` ya guarda `schemaVersion: 1` como punto de partida.
- Proveedor de precios alternativo con clave (Twelve Data, EODHD o Financial Modeling Prep) si Yahoo
  falla de forma persistente.
- Firmar el instalador para evitar el aviso de SmartScreen.
