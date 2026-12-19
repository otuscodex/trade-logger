# Tareas

Lo pendiente, en orden. Se trabaja una tarea cada vez y solo cuando el propietario la aprueba. Al
terminarla, sale de aquí, se anota en el [journal](journal.md) y se refleja en la
[especificación](especificacion.md).

## Aprobadas

Ninguna por ahora.

## Propuestas

**Valores en seguimiento.** Una pantalla nueva, «Valores», con lo que cotiza en bolsa y se puede
comprar en el bróker del propietario: acciones, ETF y ETC. Quedan fuera las criptomonedas, los bonos
y los fondos (el modelo debe poder ampliarse más adelante). Cada valor se identifica por su
**ISIN**, que pasa a ser obligatorio, y tiene un ticker de Yahoo en euros (por ejemplo, Xetra o
Tradegate) del que sale el precio. En este orden:

1. **Pantalla de Valores y migración.**
   - Lista de valores en seguimiento con su precio actual, que se actualiza como el de las
     posiciones. Detalle de cada valor con su gráfica (1 mes, 6 meses, 1 año, 5 años y máximo) y
     datos básicos: nombre, ISIN, tipo (acción, ETF o ETC), bolsa y divisa, precio y variación del
     día, máximo y mínimo de 52 semanas y, en las acciones, sector y capitalización. Si Yahoo no da
     precio, el valor se ve «sin precio».
   - Se añade un valor por ISIN (precisión total: Yahoo da sus tickers y se elige la bolsa).
   - Toda posición cuelga de un valor. Se pueden seguir valores sin inversión, actual o pasada. Una
     compra de un valor que no está en la lista lo añade automáticamente.
   - Un valor **sin ninguna operación** se puede **eliminar**. Con operaciones no se puede eliminar.
   - Un valor con **operaciones pasadas y sin posición abierta** se puede **ocultar** para que no
     salga en la pantalla de Valores (con opción de ver los ocultos). Es la única situación en que
     se puede ocultar. Si se vuelve a comprar, reaparece automáticamente.
   - Migración: cada posición existente crea su valor. Las que no tengan ISIN quedan marcadas «ISIN
     pendiente» para completarlo, sin bloquear nada. Cambia el modelo de datos (nueva versión del
     fichero con su conversión).
2. **Búsqueda por nombre.** Al escribir un nombre («Tesla»), Yahoo da los candidatos (ticker, bolsa,
   nombre) y Claude pone el ISIN de cada uno. La app lo comprueba buscando ese ISIN en Yahoo y solo
   lo da por bueno si vuelve al mismo valor. Si no se puede comprobar, o no hay clave de Claude, se
   muestran los candidatos y el ISIN se escribe a mano.
3. **Intérprete.** Reconoce frases como «añade Tesla como valor» (herramienta nueva, por ejemplo
   `propose_add_security`), lleva a la pantalla de Valores y muestra las opciones encontradas. Se
   confirma siempre: si está clarísimo, una sola opción para pulsar; si no, las que más se parecen.

## Ideas para más adelante

- Importar desde Excel **añadiendo** a lo ya registrado (hoy la importación sustituye los datos).
- Completar en bloque el bruto y las retenciones de los dividendos importados (el Excel solo da el
  neto), por ejemplo a partir del extracto anual del bróker.
- Importar directamente capturas o PDFs del bróker con Claude.
- **Versionado del modelo de datos** (por definir): una política general para numerar los cambios
  del modelo y migrar los datos. Ya existe la primera conversión (`positions.json` 1 → 2, en la
  0.1.25), que puede servir de base.
- Proveedor de precios alternativo con clave (Twelve Data, EODHD o Financial Modeling Prep) si Yahoo
  falla de forma persistente.
- Bonos y fondos como tipos de valor (Yahoo no da precio de muchos de ellos).
- Firmar el instalador para evitar el aviso de SmartScreen.
