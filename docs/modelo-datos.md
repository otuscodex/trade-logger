# Modelo de datos

Qué guarda la app, dónde y con qué forma. Se actualiza en el mismo cambio que modifique cualquiera
de estos ficheros. Los tipos de referencia están en `src/shared/`.

## Dónde se guarda cada cosa

| Fichero | Ubicación | Contenido | Versión |
| --- | --- | --- | --- |
| `positions.json` | Carpeta de datos | Posiciones, lotes, ventas e historial | `schemaVersion: 1` |
| `positions.json.bak` | Carpeta de datos | Copia de `positions.json` antes de la última escritura | — |
| `positions.json.antes-de-restaurar-…` | Carpeta de datos | Posiciones que había antes de restaurar una copia | — |
| `prices-cache.json` | Carpeta de datos | Última cotización conocida de cada ticker | Sin versión |
| `settings.json` | Carpeta de datos | Ajustes de la app | `schemaVersion: 1` |
| `config.json` | `%APPDATA%\Trade Logger` (o `Trade Logger Beta`) | Solo la ruta de la carpeta de datos | Sin versión |
| Administrador de credenciales | Windows | Clave de Claude (servicio `Trade Logger` o `Trade Logger Beta`, cuenta `anthropic-api-key`) | — |

Todas las escrituras de JSON son atómicas: se escribe un `.tmp` y se renombra.

## `positions.json`

```
PositionsFile
├── schemaVersion: 1
├── positions: Position[]
│   ├── lots: Lot[]          (cada compra)
│   └── sales: Sale[]        (cada venta; apunta a sus lotes por id)
└── history: HistoryEntry[]  (apunta a su posición por id)
```

### Position

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `ticker` | texto | Símbolo de Yahoo Finance, en mayúsculas (`SAN.MC`, `AAPL`) |
| `exchange` | texto | Bolsa, tal como la da Yahoo |
| `name` | texto | Nombre del valor |
| `currency` | texto | Divisa ISO de 3 letras (`EUR`, `USD`); todos los importes de la posición van en ella |
| `lots` | `Lot[]` | Lotes, abiertos y vendidos |
| `sales` | `Sale[]` | Ventas, en orden cronológico |
| `createdAt` | fecha y hora ISO | Cuándo se creó la posición |

### Lot

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `date` | `AAAA-MM-DD` | Fecha de compra |
| `quantity` | entero > 0 | Acciones |
| `price` | número > 0 | Precio por acción |
| `fee` | número ≥ 0 | Comisión de compra |
| `expectedSellFee` | número ≥ 0 | Comisión de venta prevista, para estimar el resultado |
| `eurRate` | número o `null` | Tipo BCE del día: 1 EUR = `eurRate` unidades de la divisa (1 si es EUR) |
| `saleId` | texto, opcional | Si está vendido, la venta que lo cerró |

Un lote está **abierto** si no tiene `saleId`.

### Sale

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `date` | `AAAA-MM-DD` | Fecha de venta |
| `price` | número > 0 | Precio por acción |
| `fee` | número ≥ 0 | Comisión real de toda la orden |
| `eurRate` | número o `null` | Tipo BCE del día de la venta |
| `lotIds` | texto[] | Lotes vendidos, del más antiguo al más nuevo |

### HistoryEntry

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `at` | fecha y hora ISO | Cuándo se registró |
| `kind` | `buy`, `sell`, `edit-lot`, `delete-lot`, `undo-sale` | Tipo de operación |
| `positionId` | texto | Posición afectada |
| `ticker`, `currency` | texto | Copia, para leer el historial aunque la posición ya no exista |
| `summary` | texto | Resumen legible de lo que pasó |

### Reglas que mantiene el proceso principal

- Orden FIFO: los lotes se ordenan por `date` y, a igual fecha, por orden de inserción.
- Una venta cierra los N lotes abiertos más antiguos y les pone su `saleId`.
- Solo se editan o borran lotes abiertos. Deshacer una venta quita la última y libera sus lotes.
- Al borrar el último lote de una posición, la posición se elimina.

## `prices-cache.json`

Objeto cuyas claves son los tickers en mayúsculas y cuyos valores son `PriceQuote`:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `symbol` | texto | Ticker |
| `name`, `exchange`, `quoteType` | texto | Datos del valor según Yahoo |
| `currency` | texto | Divisa ya normalizada (peniques `GBp` → `GBP`, dividiendo el precio entre 100) |
| `price` | número | Último precio |
| `marketTime` | fecha y hora ISO o `null` | Hora de la cotización |
| `fetchedAt` | fecha y hora ISO | Cuándo la descargó la app |

Es una caché: se puede borrar sin perder nada.

## `settings.json`

| Campo | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `schemaVersion` | 1 | 1 | Versión del formato |
| `devMode` | booleano | `false` | Muestra la pestaña «Dev» |
| `theme` | `light`, `dark` o `system` | `system` | Tema de la interfaz |

Un valor ausente o no válido toma el valor por defecto.

## Copia de seguridad (`trade-logger-copia-AAAA-MM-DD.json`)

Fichero que crea el usuario desde Ajustes y guarda donde quiera.

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `format` | `"trade-logger-backup"` | Identifica el fichero |
| `version` | 1 | Versión del formato de copia |
| `createdAt` | fecha y hora ISO | Cuándo se hizo |
| `appVersion` | texto | Versión de la app que la hizo |
| `positions` | `PositionsFile` | El contenido completo de `positions.json` |
| `settings` | `AppSettings` | El contenido de `settings.json` |

No incluye la clave de Claude ni la caché de precios. Al restaurar se valida la forma completa de
`positions` y, antes de sustituirlo, el `positions.json` actual se copia a
`positions.json.antes-de-restaurar-<fecha y hora>`.

## `config.json`

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `dataDir` | texto | Ruta de la carpeta de datos elegida |
