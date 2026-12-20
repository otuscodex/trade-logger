# Tareas

Lo pendiente, en orden. Se trabaja una tarea cada vez y solo cuando el propietario la aprueba. Al
terminarla, sale de aquí, se anota en el [journal](journal.md) y se refleja en la
[especificación](especificacion.md).

## Aprobadas

Ninguna por ahora.

## Propuestas

Ninguna por ahora.

## Ideas para más adelante

- Completar con OpenFIGI (FIGI del valor, cotización y divisa de origen) los valores añadidos antes
  de la 0.1.42, a partir de su ISIN.
- Usar también OpenFIGI al comprar un valor nuevo desde «Nueva compra» y en «Editar valor», que hoy
  siguen buscando en Yahoo.
- Clave gratuita de OpenFIGI (en el Administrador de credenciales) si los límites sin clave se
  quedan cortos.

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
