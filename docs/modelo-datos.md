# Modelo de datos

Qué guarda la app, dónde y con qué forma. Se actualiza en el mismo cambio que modifique cualquiera
de estos ficheros. Los tipos de referencia están en `src/shared/`.

## Dónde se guarda cada cosa

| Fichero | Ubicación | Contenido | Versión |
| --- | --- | --- | --- |
| `positions.json` | Carpeta de datos | Valores, posiciones, lotes, ventas, dividendos, devoluciones de prima, splits e historial | `schemaVersion: 7` |
| `positions.json.bak` | Carpeta de datos | Copia de `positions.json` antes de la última escritura | — |
| `positions.json.antes-de-restaurar-…` | Carpeta de datos | Posiciones que había antes de restaurar una copia | — |
| `positions.json.antes-de-importar-…` | Carpeta de datos | Posiciones que había antes de importar un historial desde Excel | — |
| `positions.json.vN-…` | Carpeta de datos | El fichero en un formato antiguo N, guardado tal cual antes de convertirlo al actual | `schemaVersion: N` |
| `prices-cache.json` | Carpeta de datos | Última cotización conocida de cada ticker | Sin versión |
| `settings.json` | Carpeta de datos | Ajustes de la app | `schemaVersion: 1` |
| `config.json` | `%APPDATA%\Trade Logger` (o `Trade Logger Beta`) | Solo la ruta de la carpeta de datos | Sin versión |
| Administrador de credenciales | Windows | Clave de Claude (servicio `Trade Logger` o `Trade Logger Beta`, cuenta `anthropic-api-key`) | — |

Todas las escrituras de JSON son atómicas: se escribe un `.tmp` y se renombra.

## `positions.json`

```
PositionsFile
├── schemaVersion: 7
├── securities: Security[]   (valores en seguimiento)
├── positions: Position[]    (cada una apunta a su valor por id)
│   ├── lots: Lot[]          (cada compra)
│   ├── sales: Sale[]        (cada venta)
│   │   └── parts: SalePart[] (qué acciones salen de qué lote, por id)
│   ├── dividends: Dividend[] (cada cobro)
│   ├── capitalReturns: CapitalReturn[] (cada devolución de prima)
│   │   └── allocations: CapitalReturnAllocation[] (parte de cada lote)
│   └── splits: Split[]      (cada split o contrasplit)
└── history: HistoryEntry[]  (apunta a su posición por id)
```

### Security

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `isin` | texto o `null` | Código ISIN en mayúsculas, validado con su dígito de control y único. `null` («ISIN pendiente») solo en valores que vienen de posiciones antiguas sin ISIN |
| `ticker` | texto | Fuente del precio: símbolo de Yahoo Finance, en mayúsculas (`TSLA`, `SAP.DE`); el de la bolsa elegida (o el de otra del país, si es aproximado) salvo que se cambie a mano. Vacío desde la 0.1.43 si el valor no tiene fuente de precio |
| `exchange` | texto | Bolsa, con nombre legible desde la 0.1.41 («Nasdaq», «Xetra»; antes, tal como la daba Yahoo). Ticker y bolsa no se repiten entre valores |
| `name` | texto | Nombre del valor |
| `kind` | `stock`, `etf`, `etc` o `null` | Acción, ETF o ETC; `null` si no se sabe (valores creados al convertir posiciones antiguas) |
| `hidden` | booleano | Oculto en la lista de Valores. Solo puede ser `true` si el valor tiene posición y no está abierta |
| `createdAt` | fecha y hora ISO | Cuándo se añadió |
| `figi` | texto o `null`, opcional | FIGI de clase de acción de OpenFIGI (`BBG…`, 12 caracteres): identifica el valor en todo el mundo. Único entre valores |
| `listingFigi` | texto o `null`, opcional | FIGI de la cotización elegida (el valor en esa bolsa). Si OpenFIGI no da la de la bolsa principal de un país, el compuesto del país (en Alemania, `GR`, que Yahoo da en Xetra) |
| `exchCode` | texto o `null`, opcional | Código de bolsa de OpenFIGI (Bloomberg) de esa cotización: `GY`, `LN`, `UW`… |
| `currency` | texto o `null`, opcional | Divisa de origen de la cotización tal como la da la fuente del precio, con sus mayúsculas: `GBp` (peniques) no es `GBP` |
| `priceSource` | `yahoo`, opcional | De dónde sale el precio; el símbolo es `ticker`. Nunca identifica el valor |
| `priceStatus` | `exact`, `approx`, `none` o `manual`, opcional | Fiabilidad de la fuente del precio (desde la 0.1.43): misma bolsa con precio reciente; otra bolsa del país o dato antiguo; sin precio (`ticker` vacío); símbolo escrito a mano |

Los cinco primeros campos opcionales existen desde la 0.1.42 (`priceStatus`, desde la 0.1.43) y solo en los valores añadidos con «Añadir
valor» (OpenFIGI). En los demás faltan o son `null`, y el precio sale igualmente de Yahoo con
`ticker`. No cambian la versión del fichero: una versión anterior de la app los ignora. Al cambiar
`ticker` a mano se vacían `listingFigi` y `exchCode`, `currency` pasa a ser la del nuevo símbolo,
`priceSource` queda en `yahoo` y `priceStatus` pasa a `manual` (o `none` si se deja vacío); al cambiar el ISIN se vacían `figi`, `listingFigi` y `exchCode`.

Un valor sin posición no tiene operaciones y se puede eliminar.

### Position

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `securityId` | texto | Valor del que cuelga; como mucho una posición por valor |
| `ticker`, `exchange`, `name`, `isin` | texto (`isin` puede ser `null`) | Copia de los datos de su valor, que mantiene el proceso principal en cada escritura |
| `currency` | texto | Divisa ISO de 3 letras; todos los importes de la posición van en ella. Siempre `EUR` en las posiciones nuevas; otra solo en las anteriores a la 0.1.27 |
| `lots` | `Lot[]` | Lotes, abiertos y vendidos |
| `sales` | `Sale[]` | Ventas, en orden cronológico |
| `dividends` | `Dividend[]` | Dividendos cobrados, por fecha |
| `capitalReturns` | `CapitalReturn[]` | Devoluciones de prima o de capital, por fecha |
| `splits` | `Split[]` | Splits y contrasplits, en orden de fecha |
| `createdAt` | fecha y hora ISO | Cuándo se creó la posición |

### Lot

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `date` | `AAAA-MM-DD` | Fecha de compra |
| `quantity` | número > 0, hasta 6 decimales | Acciones compradas |
| `price` | número > 0 | Precio por acción |
| `fee` | número ≥ 0 | Comisión de compra |
| `expectedSellFee` | número ≥ 0 | Comisión de venta prevista, para estimar el resultado |
| `eurRate` | número o `null` | Tipo BCE del día: 1 EUR = `eurRate` unidades de la divisa (siempre 1 en euros) |

Lo que queda abierto de un lote no se guarda: es `quantity` menos lo que suman las partes de todas
las ventas que apuntan a él. Un lote está **abierto** si le queda algo, y **tocado** si alguna venta
saca acciones de él.

### Sale

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `date` | `AAAA-MM-DD` | Fecha de venta |
| `price` | número > 0 | Precio por acción |
| `fee` | número ≥ 0 | Comisión real de toda la orden |
| `eurRate` | número o `null` | Tipo BCE del día de la venta |
| `quantity` | número > 0, hasta 6 decimales | Acciones vendidas (suma de sus partes) |
| `parts` | `SalePart[]` | De qué lotes salen, del más antiguo al más nuevo |

### SalePart

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `lotId` | texto | Lote del que salen las acciones |
| `quantity` | número > 0, hasta 6 decimales | Acciones de ese lote en esta venta |

### Dividend

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `date` | `AAAA-MM-DD` | Fecha de cobro; no anterior a la primera compra |
| `gross` | número > 0 o `null` | Bruto, a céntimos; `null` si solo se conoce el neto |
| `withholdingOrigin` | número ≥ 0 | Retención en el país del valor (0 si `gross` es `null`) |
| `withholdingSpain` | número ≥ 0 | Retención española (0 si `gross` es `null`) |
| `net` | número > 0 | Neto cobrado; con bruto, `gross − withholdingOrigin − withholdingSpain` |

### CapitalReturn

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `date` | `AAAA-MM-DD` | Fecha de cobro |
| `amount` | número > 0, a céntimos | Importe cobrado, en euros |
| `allocations` | `CapitalReturnAllocation[]` | Cómo se repartió entre los lotes |

### CapitalReturnAllocation

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `lotId` | texto | Lote que tenía acciones ese día |
| `amount` | número, a céntimos | Parte del importe que le toca, en proporción a sus acciones; suman `amount` |

Lo que resta a cada acción no se guarda: es `amount` entre las acciones que el lote tenía ese día
(lo comprado menos lo vendido en ventas anteriores a la fecha), que se calcula al vuelo. Así un
split posterior no obliga a cambiar nada. Por eso, mientras exista la devolución, no se puede
añadir ni deshacer una venta anterior ni corregir o borrar los lotes que tienen parte.

### Split

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `date` | `AAAA-MM-DD` | Primer día con las acciones nuevas |
| `from` | número > 0, hasta 6 decimales | Acciones antiguas… |
| `to` | número > 0, hasta 6 decimales | …que pasan a ser estas (10 por 1: `from` 1, `to` 10) |
| `lots` | `SplitLotSnapshot[]` | Lotes ajustados: `id`, `quantity` y `price` de antes, `newQuantity` y `newPrice` de después |
| `sales` | `SplitSaleSnapshot[]` | Ventas ajustadas: `id`, `quantity`, `price` y `parts` de antes |

Los lotes y ventas guardados ya están en acciones nuevas; las copias de antes sirven para deshacer
el split con los valores exactos. Para deshacerlo, los lotes tienen que seguir con `newQuantity` y
`newPrice` (no se han corregido después).

### HistoryEntry

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `id` | texto (UUID) | Identificador |
| `at` | fecha y hora ISO | Cuándo se registró |
| `kind` | `buy`, `sell`, `edit-lot`, `delete-lot`, `undo-sale`, `edit-position`, `dividend`, `edit-dividend`, `delete-dividend`, `split`, `undo-split`, `capital-return`, `delete-capital-return`, `import`, `add-security`, `edit-security`, `hide-security`, `show-security`, `delete-security` | Tipo de operación |
| `positionId` | texto | Posición afectada; vacío en lo que afecta a un valor sin posición |
| `securityId` | texto, opcional | Valor afectado (en las entradas desde la 0.1.36) |
| `ticker`, `currency` | texto | Copia, para leer el historial aunque la posición ya no exista |
| `summary` | texto | Resumen legible de lo que pasó |

### Reglas que mantiene el proceso principal

- Antes de cada escritura se enlazan posiciones y valores: una posición con un valor válido toma de
  él ticker, bolsa, nombre e ISIN; una sin valor (conversión, importación) se enlaza con el valor de
  su ISIN (o, sin ISIN, de su ticker y bolsa) que aún no tenga posición y le pasa sus datos, o crea
  uno. Un valor con posición abierta o sin posición nunca queda oculto.

- Orden FIFO: los lotes se ordenan por `date` y, a igual fecha, por orden de inserción.
- Una venta de N acciones las toma de los lotes abiertos más antiguos: vacía los que hagan falta y
  deja el último a medias si sobra. Cada trozo es una `SalePart`.
- Las cantidades se redondean a 6 decimales tras cada suma o resta.
- Solo se editan o borran lotes no tocados. Deshacer una venta quita la última, y sus acciones
  vuelven a estar abiertas en sus lotes.

### Versiones de `positions.json`

| Versión | Desde | Cambio |
| --- | --- | --- |
| 1 | 0.1.0 | Solo acciones enteras. El lote vendido llevaba `saleId` y la venta `lotIds` (lotes completos). |
| 2 | 0.1.25 | Fracciones de acción y ventas por número de acciones con `quantity` y `parts`. |
| 3 | 0.1.27 | `isin` en cada posición. |
| 4 | 0.1.29 | `dividends` en cada posición. |
| 5 | 0.1.32 | `splits` en cada posición. |
| 6 | 0.1.33 | `capitalReturns` en cada posición. |
| 7 | 0.1.36 | `securities` (valores) y `securityId` en cada posición. |

Al abrir un fichero en un formato antiguo, la app lo copia tal cual a
`positions.json.v<N>-<fecha y hora>`, lo convierte paso a paso hasta el actual y lo guarda. Cada paso
se comprueba en la forma de su versión:
- 1 → 2: cada lote de `lotIds` pasa a ser una parte con todas sus acciones; se quita `saleId`.
- 2 → 3: `isin: null` en cada posición.
- 3 → 4: `dividends: []` en cada posición.
- 4 → 5: `splits: []` en cada posición.
- 5 → 6: `capitalReturns: []` en cada posición.
- 6 → 7: cada posición crea su valor con su ticker, bolsa, nombre e ISIN (`null` si no lo tenía),
  `kind: null` y `hidden: false`, y apunta a él con `securityId`.

Una versión más nueva que la app no se abre.
- Al borrar el último lote de una posición, la posición se elimina.

Una importación desde Excel no añade campos: crea posiciones, lotes, ventas, dividendos (con
`gross: null`) y devoluciones de prima normales, y una entrada `import` del historial por valor.
Sustituye las operaciones pero conserva los valores en seguimiento: cada posición importada se
enlaza con el valor de su ISIN, si ya estaba, o crea el suyo. El
libro y la interpretación de Claude solo viven en memoria hasta aceptar o cancelar; no se guardan.

## `prices-cache.json`

Objeto cuyas claves son los tickers en mayúsculas y cuyos valores son `PriceQuote`:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `symbol` | texto | Ticker |
| `name`, `exchange`, `quoteType` | texto | Datos del valor según Yahoo |
| `currency` | texto | Divisa ya normalizada (peniques `GBp` → `GBP`, dividiendo el precio entre 100) |
| `quoteCurrency` | texto, opcional | Divisa tal como la da Yahoo (`GBp`). Desde la 0.1.42 |
| `price` | número | Último precio, en `currency` |
| `changePct` | número o `null` | Variación del día en %. Falta en las entradas anteriores a la 0.1.36 |
| `eurPrice` | número o `null` | El precio en euros (igual a `price` si es EUR; si no, con el cambio de Yahoo del momento). Falta en las entradas anteriores a la 0.1.27 |
| `marketTime` | fecha y hora ISO o `null` | Hora de la cotización |
| `fetchedAt` | fecha y hora ISO | Cuándo la descargó la app |

Es una caché: se puede borrar sin perder nada.

## `settings.json`

| Campo | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `schemaVersion` | 1 | 1 | Versión del formato |
| `devMode` | booleano | `false` | Muestra la pestaña «Dev» |
| `theme` | `light`, `dark` o `system` | `system` | Tema de la interfaz |
| `defaultFee` | número entre 0 y 1000, o `null` | `null` | Comisión por orden en euros que se propone al comprar y vender; `null` = sin comisión fija |
| `primaryMarkets` | booleano | `false` | Los valores ya se pasaron una vez a su bolsa principal (0.1.41); no se cambia desde la app |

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
`positions` (en formato 1 o 2; el 1 se convierte al 2) y, antes de sustituirlo, el `positions.json` actual se copia a
`positions.json.antes-de-restaurar-<fecha y hora>`.

## `config.json`

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `dataDir` | texto | Ruta de la carpeta de datos elegida |
