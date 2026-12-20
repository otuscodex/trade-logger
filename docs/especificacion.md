# Especificación de Trade Logger

Foto técnica actual de la aplicación. Se actualiza con cada cambio que se fusiona.

**Versión descrita:** 0.1.34

## Qué es

App de escritorio para Windows para registrar compras y ventas de acciones, ETFs y criptomonedas, y
ver cómo evoluciona cada posición. Todo va en euros, como lo cobra y muestra el bróker,
aunque el valor cotice en otra divisa. No hay vista de cartera total.

## Conceptos

| Término | Definición |
| --- | --- |
| Valor | Lo que cotiza en bolsa y se sigue en la app: acción, ETF o ETC (sin criptomonedas, bonos ni fondos). Se identifica por su ISIN, obligatorio, y, si se añadió con OpenFIGI, por su FIGI de clase de acción. Aparte guarda la bolsa elegida, la divisa de origen y la fuente del precio: un símbolo de Yahoo Finance (por ejemplo `SAN.MC`, `TL0.DE`, `AAPL`), que solo dice de dónde sale el precio y nunca identifica el valor. Puede tener posición o no. |
| Posición | Todo lo que se tiene de un valor, con todos los importes en euros. Cuelga siempre de su valor; como mucho una por valor. |
| Lote | Cada compra: fecha, acciones (admite fracciones, hasta 6 decimales), precio, comisión de compra, comisión de venta prevista y tipo BCE. |
| Venta | Vende un número de acciones, que salen de los lotes más antiguos primero (FIFO). Puede vaciar varios lotes y dejar el último a medias; cada trozo de lote es una «parte» de la venta. Guarda fecha, acciones, precio, comisión real, tipo BCE y sus partes. |
| Dividendo | Cada cobro de una posición, abierta o ya vendida: fecha, bruto, retención en origen, retención española y neto. Si solo se conoce el neto, el bruto queda pendiente. |
| Devolución de prima | Cobro que no es dividendo (devolución de prima de emisión o de capital): fecha e importe. No es rendimiento: reduce el coste de adquisición de las acciones que se tenían ese día. |
| Split | Cambio en el número de acciones de un valor sin cambiar lo invertido: un split 10 por 1 convierte cada acción en 10; un contrasplit 1 por 10, cada 10 en 1. Se guarda la fecha (primer día con las acciones nuevas) y la proporción. |
| Historial | Registro de cada compra, venta, dividendo, devolución de prima, split, corrección, borrado y operación deshecha. |

## Reglas de negocio

- Cantidades con hasta 6 decimales (fracciones de acción). Se redondean a 6 decimales tras cada
  suma o resta para evitar errores de coma flotante.
- Venta siempre FIFO, por número de acciones: se toman del lote abierto más antiguo y, si no
  llegan, del siguiente, y así sucesivamente. Ejemplo: con dos lotes de 1 acción, vender 1,5 vacía
  el primero y deja 0,5 en el segundo. No se puede vender más de lo que queda abierto.
- La fecha de una venta no puede ser anterior al lote más reciente del que saca acciones ni a la
  venta anterior.
- Una compra no puede tener fecha anterior a un lote del que ya se ha vendido algo.
- Solo se pueden corregir o borrar lotes de los que no se ha vendido nada. Se puede deshacer la
  última venta, que devuelve sus acciones a los lotes de donde salieron.
- Las comisiones de un lote vendido en parte se reparten en proporción a las acciones: la parte
  vendida se lleva su parte de comisión de compra, y lo que queda abierto conserva el resto de la
  comisión de compra y de la de venta prevista.
- Dividendos: con bruto, el neto es bruto − retención en origen − retención española (a céntimos) y
  las retenciones no pueden superarlo; sin bruto, solo se guarda el neto y las retenciones son 0. Un
  dividendo no puede ser anterior a la primera compra de la posición, pero sí posterior a venderlo
  todo. El rendimiento usa el **bruto** (las retenciones no restan: se anotan para la declaración);
  si falta, usa el neto. No se puede borrar el último lote de una posición con dividendos.
- Retorno total de una posición = resultado realizado + dividendos (brutos, o netos si falta el
  bruto) + resultado latente. El porcentaje es sobre lo invertido: el coste de todas sus compras con
  comisiones, también las ya vendidas. Sin precio actual, lo abierto no suma y se marca «sin
  latente»; una posición cerrada no necesita precio.
- Splits: al registrar uno, todas las compras y ventas anteriores a su fecha pasan a acciones
  nuevas (acciones × proporción, precio ÷ proporción). Los importes no cambian: coste, ingresos,
  comisiones, resultados e informe fiscal quedan igual, salvo diferencias de redondeo por debajo del
  céntimo en un contrasplit con fracciones. Así todo el historial queda en las mismas unidades que
  el precio actual y el gráfico de Yahoo, que ya vienen ajustados. Las partes de cada lote vendidas
  se redondean a 6 decimales de forma acumulada, para que las de un lote vendido entero sigan
  sumando el lote. Reglas: no puede haber ventas en o después de la fecha del split; tiene que
  haber alguna compra anterior; los splits se registran en orden de fecha; después no se puede
  registrar una compra ni una venta anterior al último split, ni mover un lote al otro lado de un
  split; un contrasplit que deje alguna cantidad por debajo de 0,000001 se rechaza. Se puede
  deshacer el último split, que devuelve cantidades y precios exactos (se guardan los originales),
  si no hay ventas posteriores y sus lotes no se han corregido después.
- Devoluciones de prima: el importe (a céntimos) se reparte entre los lotes comprados antes de la
  fecha, en proporción a las acciones que cada uno tenía ese día (lo comprado menos lo vendido en
  ventas anteriores); el último lote se lleva la diferencia de redondeo. Cada acción de esos lotes
  que se venda ese día o después, o que siga abierta, resta su parte del coste de adquisición: sube
  el resultado de la venta y el latente, y baja el coste abierto. No es dividendo ni cuenta en
  «Dividendos», pero sí en el retorno total, a través del realizado y el latente; lo invertido no
  cambia. Reglas: solo en posiciones en euros; tiene que haber acciones ese día; no puede dejar
  negativo el coste por acción de ningún lote (lo que supere el coste sería rendimiento: se registra
  como dividendo); después no se puede registrar una compra o venta anterior, ni deshacer una venta
  anterior, ni corregir o borrar un lote que tenga parte de ella. Se puede borrar, y entonces todo
  vuelve a su coste de compra, también en ventas ya hechas.
- Fechas nunca futuras; comisiones ≥ 0.
- Comisión por defecto (Ajustes): la comisión por orden del bróker, en euros. Se propone en cada
  compra (comisión de compra y de venta prevista) y en cada venta, y se puede cambiar en cada una.
  Sin ella, la compra propone las comisiones del último lote de la posición y la venta, la comisión
  de venta prevista de los lotes de los que sale, en proporción.
- Resultado de una venta = ingresos − comisión de venta − coste de las acciones vendidas, cada parte con
  su proporción de comisión de compra.
- Resultado latente de un lote = valor actual de lo que queda − su comisión de venta prevista − su coste
  con comisión de compra (todo en proporción a lo que queda).
- Todo en euros, por comodidad: las posiciones nuevas son siempre en EUR y su tipo BCE es 1. Si el
  ticker cotiza en otra divisa, el precio actual y el gráfico se pasan a euros con el cambio de Yahoo
  (par `USDEUR=X`, etc.), igual que hace el bróker. En la gráfica, si Yahoo no tiene histórico del
  par (pasa con `TWDEUR=X`), se usa el inverso (`EURTWD=X`). La ficha del valor muestra el precio en su
  divisa de origen y, debajo, su equivalente en euros, con el par de Yahoo usado, el cambio y la
  hora del dato.
- Posiciones antiguas en otra divisa (anteriores a la 0.1.27): siguen en su divisa, con el tipo de
  referencia del BCE de cada compra y venta (o el último anterior), que puede quedar vacío y se puede
  editar.
- ISIN obligatorio en los valores, validado con su dígito de control. Solo los valores que vienen
  de posiciones antiguas sin ISIN lo tienen pendiente («ISIN pendiente»), y se puede completar
  editando el valor; un valor con ISIN no puede quedarse sin él. No puede haber dos valores con el
  mismo ISIN, ni con el mismo ticker y bolsa.
- Una compra va a la posición de su valor: el elegido, o el de su ISIN (aunque el ticker sea otro)
  o, sin ISIN, el de su ticker y bolsa. Si el valor no existe, se añade a la lista de valores, y
  entonces el ISIN y el tipo son obligatorios.
- Valores: uno **sin ninguna operación** (sin posición) se puede eliminar; con operaciones, no. Uno
  con **operaciones pasadas y sin posición abierta** se puede ocultar de la lista de Valores (con
  opción de ver los ocultos); es la única situación en que se puede ocultar. Si se vuelve a comprar,
  reaparece solo. Al borrar el último lote de una posición, la posición desaparece y el valor queda
  en seguimiento sin operaciones.

## Pantallas

1. **Bienvenida:** instalación, versión con búsqueda de actualizaciones, carpeta de datos.
2. **Valores:** lista de valores en seguimiento (nombre, ticker, ISIN o «ISIN pendiente», tipo,
   bolsa, precio en euros, variación del día y situación de la posición: acciones abiertas,
   «Cerrada» o «Sin operaciones»), con «Mostrar ocultos» y «Añadir valor» (búsqueda por ISIN o
   por nombre, ver «Buscar valores (OpenFIGI)»; los datos se rellenan solos al elegir). Detalle de cada valor
   (ver «Bolsa principal»): en la cabecera, chips con el tipo, la bolsa con nombre legible
   («Nasdaq», no «NasdaqGS») y el ISIN; tres cifras: precio en su divisa de origen (debajo, su equivalente en euros,
   la bolsa y la hora), variación del día (en % y en euros por acción y en la posición) y tu posición (acciones
   y, si está abierta, su valor y el resultado latente); y una gráfica en euros con periodos de 1
   mes, 6 meses, 1 año, 5 años y máximo (cierres diarios hasta 1 año y semanales a partir de ahí).
   Bajo las cifras, la fuente del precio (Yahoo Finance y su símbolo), el país, la divisa de origen
   y el FIGI y, si no cotiza en euros, el cambio usado (par de Yahoo, cambio y hora del dato). Acciones: editar valor, ocultar o mostrar, eliminar, ver posición y
   comprar. Los precios de las posiciones abiertas y de los valores visibles se actualizan al abrir
   y cada 5 minutos; los datos básicos se piden al abrir el detalle (5 minutos en memoria).
3. **Posiciones:** barra del intérprete; lista de posiciones abiertas, o todas (lotes, acciones,
   precio medio, precio actual, coste, valor, resultado latente, realizado, dividendos y retorno
   total); detalle con gráfico de evolución,
   «Ver valor», lotes, ventas y dividendos (registrar, corregir y borrar), devoluciones de prima (registrar,
   con el reparto por lotes antes de guardar, y borrar) y splits (registrar y deshacer el último).
4. **Historial.**
5. **Informe fiscal:** por año, cada venta con sus lotes FIFO, valor de transmisión, de adquisición
   y resultado en euros; totales de ganancias, pérdidas y saldo neto; cada dividendo con bruto,
   retenciones y neto, y sus totales por país; avisos; exportación a CSV y PDF.
6. **Novedades:** `CHANGELOG.md` renderizado, visible para todos.
7. **Dev** (solo con el modo desarrollo activo): journal, especificación y modelo de datos renderizados, con
   pestañas internas (los enlaces entre documentos funcionan), y «Datos guardados»: los JSON de la
   app (`positions.json`, `prices-cache.json`, `settings.json`, `config.json`) como árbol navegable
   de solo lectura, con fechas legibles y una etiqueta por elemento (ticker, fecha, tipo).
8. **Ajustes:** clave de Claude (guardar con validación, reemplazar, borrar); comisión por defecto; tus datos (exportar
   lotes y ventas a CSV, crear y restaurar copia de seguridad); apariencia (tema) e
   interruptor del modo desarrollo.

Cabecera de la pantalla principal: selector de tema (Claro / Oscuro / Sistema), estado de los precios, Ajustes, Inicio, Nueva compra y, cuando
hay una versión nueva ya descargada, el botón «Actualizar a X.Y.Z» (reinicia e instala).

Actualizaciones: la app las busca al abrir y cada hora mientras está abierta, y las descarga en
segundo plano. Nunca fuerza el reinicio; si no se pulsa el botón, la versión se instala al cerrar.

Formularios: nueva compra (ISIN con búsqueda en Yahoo de sus tickers, comprobación del ticker; si
el valor es nuevo, ISIN y tipo obligatorios), añadir valor, editar valor (ticker, bolsa, nombre, ISIN
y tipo; cambiar el ticker solo cambia de dónde sale el precio),
venta, dividendo (el neto se calcula a partir del bruto y las retenciones), corrección de lote. Confirmaciones
para borrar un lote y deshacer una venta.

## Gráfico de evolución

En el detalle de cada posición: cierre diario desde unos días antes de la primera compra (Yahoo,
`chart` con intervalo diario), línea discontinua con el precio medio de lo abierto y marcas de cada
compra (▲) y venta (▽) a su precio. Cruz y ficha al pasar el ratón. SVG propio, sin librería de
gráficos. El histórico se guarda en memoria durante la sesión (una petición por ticker y día). Si el
valor cotiza en otra divisa y la posición es en euros, cada cierre se pasa a euros con el cambio de
Yahoo de ese día (o del último anterior). En una posición antigua en otra divisa, si no coincide con
la del histórico, no se dibuja.

## Informe fiscal

Calculado en `src/shared/tax.ts` (lo usan la interfaz y la exportación):
- Valor de transmisión = acciones × precio de venta − comisión de venta, en euros al tipo BCE de la venta.
- Valor de adquisición = Σ (acciones × precio + parte proporcional de la comisión de compra) de cada
  parte de lote vendida, cada una al tipo BCE de su fecha de compra. Euros = importe / tipo BCE. Si
  un lote se vende en varias ventas, cada una se lleva su parte de la comisión de compra. Las
  devoluciones de prima anteriores o del mismo día restan su parte, y se muestran junto a cada lote.
- Resultado = transmisión − adquisición, redondeado a céntimos por venta.
- Aviso por la regla de los dos meses (art. 33.5.f LIRPF): pérdida con compras del mismo valor en
  los dos meses anteriores o posteriores a la venta, sin contar los lotes de los que sale la venta. Solo avisa.
- Una venta sin tipo BCE (suyo o de algún lote) se muestra pero no suma en los totales.
- Dividendos (rendimientos del capital mobiliario): cada cobro del año con país (las dos letras del
  ISIN), bruto, retención en origen, retención española y neto; totales y, por país, bruto y
  retención en origen, para la deducción por doble imposición. Un dividendo sin bruto, o de una
  posición antigua en otra divisa, se muestra pero no suma. La app no calcula el impuesto ni el
  límite de la deducción.
- El año aparece en el selector si tiene ventas o dividendos.
- Exportación desde el proceso principal, que recalcula a partir de `positions.json`: CSV para Excel
  en español (`;`, coma decimal, BOM UTF-8) y PDF A4 apaisado (`printToPDF` de una ventana oculta
  sin JavaScript). Se guarda donde elija el usuario.

## Exportar y copia de seguridad

- **CSV de operaciones:** una fila por compra (lote), por venta, por dividendo, por devolución de prima y por split, en formato de Excel en
  español (`;`, coma decimal, BOM UTF-8). Solo para consultar; no se puede importar.
- **Copia de seguridad:** un único JSON (`trade-logger-backup`, versión 1) con las posiciones y los
  ajustes. No incluye la clave de Claude ni la caché de precios. Formato en
  [modelo-datos.md](modelo-datos.md).
- **Restaurar** en dos pasos: el proceso principal abre y valida el fichero y muestra un resumen
  (fecha, versión, posiciones, lotes y ventas); solo si el usuario confirma, reemplaza los datos. La
  interfaz nunca envía rutas: el fichero pendiente lo guarda el proceso principal.
- Antes de restaurar se copia el `positions.json` actual a `positions.json.antes-de-restaurar-<fecha>`
  en la carpeta de datos.

## Tema

Claro, oscuro o el de Windows (`system`, por defecto). Se guarda en `settings.json`. El proceso
principal aplica `nativeTheme.themeSource`; la interfaz cambia sola con `prefers-color-scheme` y la
barra de título de Windows lo sigue. Toda la paleta está en variables CSS, con un bloque para el
modo oscuro.

## Intérprete

- Texto libre en lenguaje natural. La app no tiene dictado: cómo llega el texto (teclado, un
  dictado propio del usuario…) es cosa de cada uno.
- Modelo `claude-opus-5-5`, esfuerzo `low`, respaldo de servidor `fallbacks: "default"`.
- Herramientas estrictas: `propose_buy`, `propose_sell`, `propose_dividend`, `propose_capital_return`, `propose_split`, `propose_edit_lot`,
  `propose_delete_lot`, `propose_undo_last_sale`, `propose_add_security`, `reject_request`. Una herramienta por respuesta.
- `propose_add_security` («añade Tesla como valor», «quiero seguir el MSCI World») lleva el ISIN, si
  el usuario lo da, o el nombre del valor. La app va a Valores y abre «Añadir valor» con esa búsqueda
  hecha (ver «Buscar valores (OpenFIGI)»). Siempre se confirma: si hay un único valor con el ISIN
  comprobado, se ofrece solo ese en su bolsa principal, para pulsarlo, con un enlace para ver
  todas las opciones; si no, se muestran todas. Un valor que ya se sigue, o que no es acción, ETF o
  ETC, se rechaza.
- `propose_dividend` lleva bruto, retenciones y neto; si el usuario solo dice lo cobrado, es el neto
  y el bruto queda vacío (el modelo no lo calcula).
- `propose_capital_return` lleva la fecha y el importe de una devolución de prima o de capital.
- `propose_split` lleva la fecha y la proporción como acciones antiguas (`from`) y nuevas (`to`):
  10 por 1 es 1 → 10; contrasplit 1 por 10 es 10 → 1. El contexto incluye los splits y las devoluciones de prima de cada posición.
- La propuesta se valida contra los datos y abre el formulario correspondiente. Nada se guarda sin
  confirmación.
- Los importes se entienden en euros. `propose_buy` lleva el ISIN si el usuario lo da.
- Una comisión que no se dice queda vacía y el formulario propone la de Ajustes; «sin comisión» o
  «plan de ahorro» es 0.
- Envía a Anthropic la frase, la fecha de hoy, los valores en seguimiento (ticker, nombre e ISIN), las posiciones (ticker, nombre, ISIN) con sus lotes (acciones
  compradas y que quedan, precio, comisiones y si se pueden corregir) y las 5 últimas entradas del
  historial.
- `propose_sell` lleva el número de acciones (admite decimales). Si el usuario habla de lotes
  («vende dos lotes», «vende todo»), el modelo suma lo que queda en esos lotes.

## Buscar valores (OpenFIGI)

Desde la 0.1.42 los valores se identifican con OpenFIGI (Bloomberg) y Yahoo Finance queda solo para
los precios. OpenFIGI organiza cada valor en tres niveles: el FIGI de clase de acción (el valor en
todo el mundo), el FIGI compuesto (sus cotizaciones en un país) y el FIGI de cada cotización (una
bolsa, con su ticker y su código de bolsa de Bloomberg, por ejemplo `GY` para Xetra).

- «Añadir valor» tiene un solo campo de búsqueda, por nombre o por ISIN, y el botón Buscar (la
  búsqueda se lanza al pulsarlo o con Intro, nunca letra a letra).
- **Por ISIN** (se reconoce por su formato y su dígito de control): OpenFIGI da el valor y todas sus
  cotizaciones en una sola consulta. No usa Claude. Un ISIN con buena forma pero mal dígito de
  control se avisa sin consultar.
- **Por nombre:** dos fuentes, todo comprobado en OpenFIGI por ISIN.
  - OpenFIGI busca el texto en renta variable y la app agrupa las cotizaciones por valor (FIGI de
    clase de acción), de más a menos cotizaciones, hasta 6. Solo acciones (también preferentes y
    certificados de depósito como los ADR) y productos cotizados (ETF y ETC): fuera futuros,
    opciones, warrants y fondos. OpenFIGI solo encuentra el nombre como lo escribe Bloomberg
    («TAIWAN SEMICONDUCTOR MANUFAC») o el ticker, no abreviaturas ni marcas.
  - Claude (`claude-opus-5-5`, esfuerzo `low`, salida JSON con esquema estricto, respaldo
    `fallbacks: "default"`) propone el ISIN de cada candidato (o null) y, además, hasta 4 ISIN de lo
    que el usuario probablemente busca aunque no esté entre los candidatos («TSMC», «LVMH»,
    «Google»): la acción principal y sus ADR u otras clases.
  - Un ISIN de Claude vale si OpenFIGI lo encuentra; el de un candidato, además, tiene que llevar al
    mismo FIGI de clase de acción. Primero salen los de lo que busca el usuario y luego los
    candidatos, sin repetir valor. Sin clave de Claude no se busca por nombre y se pide buscar por ISIN.
  - Los ADR, CEDEAR o BDR son otro valor, con su propio ISIN, y salen como una opción aparte.
- Cada resultado muestra nombre, ISIN, tipo (Acción, ADR, ETF o ETC…) y en qué países cotiza.
  Si solo hay uno, se elige solo; siempre se confirma con «Añadir valor».
- **Bolsas:** se muestran todas las cotizaciones que da OpenFIGI, sin descartar ninguna, por país.
  El código de bolsa se limpia (OpenFIGI a veces lo da con su descripción, «TT (Taiwan Stock
  Exchange)», que se lee como `TT`). Una tabla propia (`src/shared/markets.ts`) da país, nombre y
  sufijo de Yahoo de unas 60 bolsas de Europa, América, Asia, Oceanía y África; las bolsas que no
  están en la tabla (plataformas paneuropeas como Cboe Europe, Turquoise o Equiduct, por ejemplo)
  salen igual, con su código de Bloomberg y su ticker, en «Otras bolsas».
- **Bolsa propuesta:** la principal del país del ISIN o, si ese país no tiene bolsa (ETF y ETC
  irlandeses o luxemburgueses, por ejemplo), la del primero que la tenga de Alemania, Países Bajos,
  Francia, Italia, España, Reino Unido, Suiza y EE. UU. Si su precio sale de otra bolsa del mismo
  país, se propone esa; si el país no tiene ninguna con precio, se prueba el siguiente (hasta 4).
  Con «Cambiar» se elige país (con cuántas bolsas tiene) y una bolsa de ese país.
- **Fuente del precio** de la bolsa elegida (`src/main/priceSource.ts`). Candidatos: los símbolos que
  da Yahoo al buscar el ISIN (son del mismo valor) y uno de respaldo (ticker de OpenFIGI + sufijo de
  la tabla; en Yahoo las clases de acción llevan guion, `BRK/B` → `BRK-B`, y Hong Kong va con 4
  cifras). Se piden todos a Yahoo en una consulta y se comprueba cada uno: que sea de esa misma
  bolsa (por su sufijo), que el nombre cuadre si no viene de la búsqueda por ISIN y que el precio
  sea reciente (7 días como mucho). Resultado:
  - **Exacto:** Yahoo tiene esa misma bolsa con precio reciente. Se guarda sin preguntar.
  - **Aproximado:** el precio de esa bolsa en Yahoo es antiguo, o Yahoo no la tiene pero sí otra
    bolsa del mismo país. Se usa la del mismo país con precio reciente y se avisa («El último precio
    de Frankfurt en Yahoo es del 30/06/2023: se usa el de Xetra»), con las otras fuentes para elegir.
  - **Sin precio:** nada de lo anterior. El valor se añade igual, «sin fuente de precio», y se
    ofrecen como alternativas las demás cotizaciones del ISIN con precio reciente.
  - En los dos últimos casos también se puede escribir un símbolo de Yahoo, que se comprueba
    (queda como «elegido a mano»).
  - Cada opción muestra su bolsa, su símbolo, su precio en su divisa y en euros y, si tiene más de 4
    días, de cuándo es.
- Se guardan el ISIN, el FIGI del valor, el FIGI y el código de la cotización elegida, la divisa de
  origen tal como la da Yahoo (`GBp`, peniques, no es `GBP`), la fuente del precio (Yahoo Finance y
  su símbolo, vacío si no hay) y su estado (exacto, aproximado, sin precio o a mano). Ver
  `docs/modelo-datos.md`. La bolsa del valor es la elegida aunque el precio salga de otra.
- La ficha muestra la bolsa (con su código y país), el FIGI, la fuente del precio con su estado (si
  es aproximada, de qué bolsa sale) y la divisa de origen. Un valor sin fuente de precio avisa de que
  se elija una en «Editar valor» y no muestra gráfica.
- La fuente del precio se puede cambiar en «Editar valor» («Fuente del precio: símbolo de Yahoo
  Finance»). Cambiarla a mano no cambia el valor: se anota en el historial, se actualiza la divisa
  de origen, el estado pasa a «elegido a mano» y se olvidan la cotización y el código de bolsa de
  OpenFIGI. Cambiar el ISIN olvida también el FIGI del valor.
- Debajo de los resultados, y en el aviso cuando no se encuentra nada, se sugiere localizar el ISIN
  (por ejemplo, en la ficha del valor en el bróker) y buscar por ISIN.
- Envía a OpenFIGI el ISIN o el texto buscado; a Yahoo, el ISIN y los símbolos candidatos; y a
  Anthropic el texto buscado y los candidatos de OpenFIGI (nombre, tipo y algunos tickers con su
  bolsa). Ningún dato del usuario.
- Sin clave, OpenFIGI admite 5 búsquedas por texto y 25 consultas de ISIN (de hasta 10 ISIN) por
  minuto. Si se pasa, se pide esperar un minuto.
- Comprar un valor nuevo desde «Nueva compra», editar un valor e importar siguen buscando en Yahoo.

## Bolsa principal

- Cada valor toma sus precios de un ticker, el de su bolsa principal, y su posición usa el mismo:
  lista y ficha del valor, posiciones y gráficas muestran la misma cotización, pasada a
  euros si cotiza en otra divisa.
- El ISIN solo dice el país emisor, no la bolsa. La bolsa principal es, entre las que da Yahoo al
  buscar el ISIN, la del país emisor (US: Nasdaq, NYSE, NYSE American, NYSE Arca o Cboe; DE: Xetra;
  ES: Bolsa de Madrid; FR, NL, BE, PT: Euronext; IT, GB, CH y otras) o, si no hay ninguna (por
  ejemplo, ETF irlandeses), la primera de Yahoo, que va por relevancia.
- Las bolsas se muestran con nombre legible a partir del código de Yahoo (NMS, NGM y NCM son
  «Nasdaq»; NYQ, «NYSE»; GER, «Xetra»…).
- Al buscar un ISIN en Yahoo (comprar un valor nuevo, editar valor, importación) la bolsa
  principal va primero y es la que se propone. Se puede elegir otra con «Editar valor». Al añadir un
  valor, la bolsa se elige como se explica en «Buscar valores (OpenFIGI)».
- Una sola vez, al abrir la 0.1.41, cada valor con ISIN pasa al ticker de su bolsa principal, con su
  posición, y queda anotado en el historial. Se saltan las posiciones antiguas que no están en euros.
  Si Yahoo no responde se reintenta en el siguiente arranque; cuando termina se anota
  `primaryMarkets` en `settings.json` y no se repite.

## Importar historial desde Excel

Desde Ajustes («Tus datos») o desde la lista vacía. Pensado para reconstruir de una vez el historial
llevado en un Excel.

1. **Elegir el fichero** (`.xlsx`, hasta 20 MB). El proceso principal lo lee con `xlsx.ts`: valores
   de las hojas visibles (textos, números, booleanos, fechas según el formato de la celda, valor
   guardado de las fórmulas; las celdas tapadas por una combinación se omiten) y lo guarda en
   memoria. Muestra hojas, filas y un coste aproximado.
2. **Interpretar con Claude** (`claude-opus-5-5`, esfuerzo `high`, en streaming, `max_tokens`
   64 000, salida JSON con esquema estricto, respaldo `fallbacks: "default"`). Se envía el contenido
   de todas las hojas visibles, una línea por fila con la letra de cada columna, sin el nombre ni la
   ruta del fichero (como máximo 400 000 caracteres). Claude **clasifica y copia, no calcula**:
   - el papel de cada hoja (movimientos, saldos, resumen u otra) y la fila de cabecera;
   - cada fila de las hojas de movimientos: compra (o plan de ahorro), venta, dividendo,
     devolución de prima, pago, reembolso o adjudicación de OPV, corrección del bróker o «no se
     importa», con fecha, ISIN, nombre, acciones y efectivo con su signo tal como están en la fila,
     una nota y si tiene dudas;
   - los saldos de acciones por ISIN y fecha que dé el libro (extractos, aperturas, cierres).
3. **Revisar.** La app reconstruye todo (`buildImport`, en `src/shared/importer.ts`, el mismo
   código en la interfaz y en el proceso principal) y muestra:
   - cada fila con su texto original, la interpretación, el precio y la comisión deducidos, errores y
     avisos; se puede marcar como revisada, corregir (tipo, fecha, ISIN, nombre, acciones, efectivo,
     plan de ahorro, comisión) o descartar, con filtros (sin revisar, con avisos, no se importan);
   - los valores con su ticker de Yahoo (se busca por ISIN y se propone el primero; editable; sin
     ticker, el ISIN), sus operaciones y acciones al final;
   - el cuadre de acciones con cada saldo del libro y las diferencias;
   - la comisión por orden (la de Ajustes, editable).
4. **Aceptar.** Solo sin errores. El proceso principal repite la reconstrucción con lo revisado,
   valida el resultado y **sustituye** las posiciones y el historial, tras copiar el `positions.json`
   anterior a `positions.json.antes-de-importar-<fecha y hora>`. El historial anota una entrada
   «Importado» por valor.

Reglas de la reconstrucción:
- Orden por fecha y, a igual fecha, el del libro. Todo en euros (tipo BCE 1).
- Compra: precio = (pagado − comisión) / acciones. Venta: precio = (cobrado + comisión) / acciones,
  FIFO. Comisión: la fijada en la fila o, si no, la de la orden; 0 en planes de ahorro y cuando el
  importe no llega a la comisión (con aviso). Comisión de venta prevista: la de la orden, salvo en
  lotes sin comisión.
- Una venta que excede lo abierto en una millonésima vende lo que queda (aviso); si excede más, error.
- Dividendo: por el neto, con el bruto pendiente (aviso). Devolución de prima: como en la posición.
- OPV: los pagos menos los reembolsos de un ISIN son el coste del lote adjudicado, sin comisión.
- Correcciones del bróker: no se importan; las de cada ISIN deben sumar cero acciones y cero euros.
- Comprobaciones: el importe, las acciones, la fecha y el ISIN que copia Claude deben aparecer en la
  fila (aviso si no); signos coherentes con el tipo, ISIN válido, fecha no futura (error); filas de
  las hojas de movimientos sin interpretar (aviso).

## Datos

El detalle de cada fichero está en [modelo-datos.md](modelo-datos.md).

| Dónde | Qué |
| --- | --- |
| Carpeta elegida por el usuario | `positions.json` (valores, posiciones, lotes, ventas, historial; escritura atómica + `.bak`), `prices-cache.json`, `settings.json` (ajustes: `devMode`) |
| `%APPDATA%\Trade Logger\config.json` | Solo la ruta de la carpeta de datos |
| Administrador de credenciales de Windows | Clave de Claude (servicio `Trade Logger`, cuenta `anthropic-api-key`) |

## Servicios externos

| Servicio | Para qué | Qué recibe |
| --- | --- | --- |
| Yahoo Finance (`yahoo-finance2`) | Cotizaciones (con variación del día), comprobación y búsqueda de tickers, cambio de divisa a euros, histórico diario o semanal y datos básicos (`quote` y `quoteSummary` con `assetProfile` o `fundProfile`), unos 15 min de retraso | Tickers, ISIN o nombre buscado, pares de divisas y, para el histórico, la fecha de inicio; visita anónima para su cookie |
| OpenFIGI (`api.openfigi.com`, de Bloomberg) | Identificar valores y sus cotizaciones (por ISIN o por texto), gratis y sin clave | El ISIN o el texto buscado |
| BCE (`data-api.ecb.europa.eu`) | Tipo de referencia diario | Divisa y rango de fechas |
| Anthropic (`api.anthropic.com`) | Intérprete, importación y búsqueda de valores por nombre | Ver «Intérprete», «Importar historial desde Excel» y «Buscar valores (OpenFIGI)» |
| GitHub Releases | Actualizaciones | Petición de `latest.yml` y del instalador |

Todas las llamadas salen del proceso principal. La interfaz tiene CSP estricta y se comunica por IPC.
La ventana no puede navegar fuera de la app ni abrir ventanas; los enlaces `https` de los documentos
se abren en el navegador del sistema.

## Arquitectura

- Electron 45, React 19, TypeScript 5, electron-vite, electron-builder (NSIS), electron-updater.
- `src/main`: ventana, actualización, carpeta de datos (`workspace.ts`), posiciones, precios y BCE,
  secretos (`secrets.ts`), intérprete (`assistant.ts`), cliente de OpenFIGI (`openfigi.ts`) y búsqueda
  de valores (`securitySearch.ts`) con su fuente de precio (`priceSource.ts`), importación (`importer.ts`) y un lector mínimo de
  `.xlsx` propio (`xlsx.ts`, sin dependencias: ZIP con `zlib` y XML con expresiones regulares).
- `src/preload`: expone `window.trades`.
- `src/shared`: tipos y cálculos comunes (FIFO, resultados), la edición (`edition.ts`) y la tabla de
  bolsas de OpenFIGI con su paso a Yahoo (`markets.ts`).
- `src/renderer`: interfaz React con CSS propio. Los documentos `.md` del repo se incluyen al compilar
  (`?raw` de Vite, `src/renderer/src/docs.ts`) y se renderizan con `react-markdown` + `remark-gfm`,
  sin HTML incrustado.
- Dependencias de producción: `electron-updater` y `@napi-rs/keyring` (nativa). El resto se empaqueta
  en el bundle.

## Ediciones

| | Trade Logger | Trade Logger Beta |
| --- | --- | --- |
| Para qué | Uso real | Probar cambios antes de publicarlos |
| appId | `com.otuscodex.tradelogger` | `com.otuscodex.tradelogger.beta` |
| Instalador | `TradeLogger-Setup-X.Y.Z.exe` | `TradeLoggerBeta-Setup-X.Y.Z-beta.N.exe` |
| `name` del paquete | `trade-logger` | `trade-logger-beta` |
| Carpeta del programa | `%LOCALAPPDATA%\Programs\trade-logger` | `%LOCALAPPDATA%\Programs\trade-logger-beta` |
| Caché del actualizador | `%LOCALAPPDATA%\trade-logger-updater` | `%LOCALAPPDATA%\trade-logger-beta-updater` |
| Datos | `%APPDATA%\Trade Logger`, carpeta sugerida `Trade Logger Data` | `%APPDATA%\Trade Logger Beta`, carpeta sugerida `Trade Logger Beta Data` |
| Clave de Claude | Servicio `Trade Logger` | Servicio `Trade Logger Beta` |
| Icono | Azul | Naranja, con insignia «Beta» en la cabecera |
| Se actualiza desde | Última release estable (`latest.yml`) | Release `beta`, prerelease que se reemplaza (`beta.yml`) |

- La edición se fija al compilar con `TRADE_LOGGER_BETA=1` (constante `__BETA__`, `src/shared/edition.ts`).
  La Beta usa `electron-builder.beta.cjs` y el proveedor genérico de electron-updater apuntando a
  `releases/download/beta`, con canal `beta` y `allowDowngrade`: instala siempre la última beta.
- La app normal nunca ve la Beta, porque solo consulta la última release estable.
- Las dos ediciones no comparten nada en el equipo: ni carpeta del programa, ni caché del
  actualizador, ni datos, ni clave. La carpeta del programa y la caché salen del `name` del paquete,
  así que la Beta lo cambia en `extraMetadata`. `build/beta-installer.nsh` mueve a su carpeta propia
  las Betas instaladas antes de la 0.1.24 en la carpeta compartida.

## Publicación

- Cada cambio en un PR hacia `main`; CI compila. Fusionar no publica la app normal.
- `beta.yml` compila la Beta en cada cambio que llega a `main`, y a mano desde cualquier rama para
  probar antes de fusionar. Versión `X.Y.Z-beta.<nº de ejecución>`.
- Cada cambio sube el patch. Una minor o major solo se decide al publicar («publica como X.Y.0»):
  se cambia la versión en un PR aparte y se publica el mismo código probado en la Beta.
- `release.yml` (lanzado a mano, solo cuando el propietario lo pide) publica la versión de
  `package.json` en GitHub Releases.
- Las apps instaladas se actualizan solas.
