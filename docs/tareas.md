# Tareas

Lo pendiente, en orden. Se trabaja una tarea cada vez y solo cuando el propietario la aprueba. Al
terminarla, sale de aquí, se anota en el [journal](journal.md) y se refleja en la
[especificación](especificacion.md).

## Aprobadas

Ninguna por ahora.

## Propuestas

Para reconstruir el histórico del propietario (operaciones desde 2025 en un bróker que opera siempre
en euros) y usar la app para la declaración. En este orden:

1. **Todo en euros.** El bróker del propietario cobra y muestra todo en euros, también los valores
   americanos, así que la app se olvida de la divisa: posiciones, precios, comisiones y resultados en
   euros, con el precio actual tomado de una cotización en euros (por ejemplo, Xetra). El tipo BCE
   deja de hacer falta. La posición guarda también el **ISIN**, que es como la identifica el bróker.
   Al implementar se decide qué hacer con los datos que ya existan en otra divisa.
2. **Comisión por defecto.** En Ajustes, una comisión por orden (por ejemplo, 1 €) que se propone al
   registrar una compra o una venta, y que se puede cambiar en cada operación (0 € en un plan de
   ahorro).
3. **Dividendos.** Cada cobro guarda fecha, bruto, retención en origen, retención española y neto.
   El rendimiento de la app usa el **bruto**: las retenciones se anotan para la declaración, pero no
   restan. Un dividendo se puede registrar aunque la posición ya esté cerrada (se cobra días después
   de vender). Si solo se conoce el neto, el bruto queda pendiente de completar.
4. **Retorno total por posición.** Realizado + dividendos + latente, en euros y en porcentaje. Sin
   vista de patrimonio de toda la cartera.
5. **Dividendos en el informe fiscal.** Junto a las ventas (ganancias y pérdidas patrimoniales), un
   apartado de dividendos del año (rendimientos del capital mobiliario): bruto, retenciones por país
   y neto. La app da los datos, no calcula impuestos.
6. **Splits y contrasplits.** El usuario indica la fecha y la proporción (por ejemplo, 10 por 1) y la
   app ajusta acciones y precio de los lotes abiertos sin cambiar su coste.
7. **Devoluciones de prima o de capital.** En una posición, el usuario registra un cobro que no es
   dividendo (fecha e importe). No cuenta como rendimiento del capital: reduce el coste de
   adquisición de las acciones que había ese día, repartido entre sus lotes abiertos en proporción a
   las acciones, y así aumenta la ganancia (o reduce la pérdida) cuando se vendan. Se puede registrar a
   mano o con el intérprete en lenguaje natural («devolución de prima de 3 € en Hamborner»), que lo
   propone y abre el formulario para confirmar.
8. **Importar el histórico desde un Excel con Claude.** El proceso principal lee el `.xlsx` y envía
   sus filas a Claude, que devuelve cada movimiento clasificado (compra, venta, dividendo o ignorar)
   con fecha, ISIN, acciones e importe neto. Claude no calcula: la app deduce precio y comisión,
   reconstruye el FIFO y comprueba que las acciones finales de cada ISIN cuadran con el extracto.
   **Antes de guardar nada, la app muestra la relación completa de lo interpretado** para que el
   usuario la puntee: una fila por movimiento con la fila del fichero de la que sale, cómo se ha
   interpretado (tipo, fecha, valor, acciones, importe, precio y comisión deducidos) y sus avisos.
   Cada fila se puede marcar como revisada, corregir o descartar, y lo que se ignora (por ejemplo,
   correcciones del bróker) aparece también, con el motivo. Incluye la confirmación de cada ISIN con
   su ticker y el cuadre de acciones por valor. Solo al aceptar se guarda todo de una vez, con copia
   de seguridad previa; el historial marca lo importado. Casos vistos: planes de ahorro (sin comisión),
   adjudicación de una OPV con reserva y reembolso (un único lote al coste efectivo) y correcciones
   del bróker que se anulan entre sí (se ignoran). Coste estimado: menos de 1 $ por importación.

## Ideas para más adelante

- Importar directamente capturas o PDFs del bróker con Claude.
- **Versionado del modelo de datos** (por definir): una política general para numerar los cambios
  del modelo y migrar los datos. Ya existe la primera conversión (`positions.json` 1 → 2, en la
  0.1.25), que puede servir de base.
- Proveedor de precios alternativo con clave (Twelve Data, EODHD o Financial Modeling Prep) si Yahoo
  falla de forma persistente.
- Firmar el instalador para evitar el aviso de SmartScreen.
