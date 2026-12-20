# Novedades

Qué cambia en cada versión publicada de Trade Logger.

## Próxima versión

Ya disponible en Trade Logger Beta.

- **Encuentra más valores.** Ya puedes buscar por abreviaturas y marcas, como «TSMC», «LVMH» o
  «Google». Además se muestran todas las bolsas en las que cotiza un valor, también las de Brasil,
  Taiwán, México, Corea, India o China, y las que la app no conoce aparecen con su código.

- **Precio más fiable.** Al elegir la bolsa, la app te dice si el precio es exacto (de esa misma
  bolsa) o aproximado (por ejemplo, «se usa el de Xetra» si Yahoo no tiene Frankfurt al día), y te
  deja elegir otra fuente o escribir el símbolo. Si no hay precio, el valor se añade igual y se lo
  puedes poner después.

- **Valores mejor identificados.** «Añadir valor» busca ahora en OpenFIGI, el catálogo gratuito de
  Bloomberg. Escribe el ISIN y sale el valor directamente; escribe el nombre y verás cada valor una
  sola vez (los ADR, aparte). Al elegirlo, la app propone la bolsa principal de su país con su
  precio; con «Cambiar» puedes escoger otro país y otra bolsa, y ver el precio en cada una.

- **Precio en su divisa y en euros.** La ficha del valor muestra el precio en la divisa en que
  cotiza y, debajo, su equivalente en euros, con el cambio usado y su hora. También indica de dónde
  sale el precio (por ejemplo, Yahoo Finance · TL0.DE), y lo puedes cambiar en «Editar valor».

- **Una sola bolsa por valor.** Tus posiciones toman ahora el precio de la misma bolsa que su
  valor: la principal (por ejemplo, Nasdaq para Tesla), pasado a euros. Al abrir esta versión, tus
  valores se pasan solos a su bolsa principal y queda anotado en el historial. Al añadir un valor,
  la bolsa principal es la que se propone.

- **Ficha del valor más clara.** Muestra solo lo útil: precio, variación del día (también lo que
  supone en tu posición) y tu posición con su valor y resultado. Los precios y la gráfica salen de
  la bolsa principal del valor, que aparece arriba junto al tipo (por ejemplo, Nasdaq para Tesla).

- **Añadir valores, más fácil.** Escribe el nombre o el ISIN y pulsa Buscar. Solo verás valores
  completos, listos para añadir: pulsa el tuyo y la app rellena todos los datos. Si no aparece,
  localiza su ISIN y búscalo por ISIN.

- **Añadir valores con el intérprete.** Escribe «añade Tesla como valor» y la app te lleva a Valores
  con la búsqueda hecha. Si está claro cuál es, solo tienes que pulsarlo; si no, eliges entre los que
  más se parecen.

- **Buscar valores por nombre.** Al añadir un valor ya no hace falta saber el ISIN: escribe
  «Tesla» y te muestro los que más se parecen, con su ISIN comprobado y su bolsa principal. Si tienes el ISIN, sigue siendo la forma más precisa. Necesita la clave de Claude
  para proponer el ISIN; sin ella, lo escribes tú.

- **Valores en seguimiento.** Nueva pestaña Valores con las acciones, ETF y ETC que sigues, los
  tengas o no. Añade un valor por su ISIN y elige la bolsa de la que sale el precio. Cada valor
  muestra su precio, la variación del día y una gráfica de 1 mes a máximo. Tus posiciones cuelgan ahora de su valor. Un valor sin operaciones se
  puede eliminar, y uno que ya vendiste, ocultar (vuelve a aparecer si lo compras). Si alguna
  posición antigua no tenía ISIN, la verás marcada como «ISIN pendiente» para completarlo.

- **Importar tu historial desde Excel.** Elige el Excel donde llevas tus operaciones y Claude lo
  interpreta fila a fila. Antes de guardar nada ves la relación completa: cada fila del Excel con lo
  que se ha entendido, el precio y la comisión deducidos y los avisos, para revisarla, corregirla o
  descartarla. La app comprueba además que tus acciones cuadran con los saldos del Excel. Está en
  Ajustes, «Tus datos».
- **Devoluciones de prima.** Si una empresa te devuelve prima de emisión o capital, regístralo en
  su posición con la fecha y el importe. No cuenta como dividendo: reduce lo que te costaron las
  acciones que tenías ese día, y el informe fiscal lo tiene en cuenta cuando las vendes. Antes de
  guardar ves cómo se reparte entre tus lotes. También con el intérprete.
- **Splits.** Si un valor hace un split (por ejemplo, 10 por 1) o un contrasplit, regístralo en su
  posición con la fecha y la proporción: las acciones y los precios se ajustan sin cambiar lo
  invertido ni los resultados. También con el intérprete, y se puede deshacer.
- **Todo en euros.** Las compras se anotan en euros, como te las cobra el bróker, aunque el valor
  cotice en dólares. El precio actual y el gráfico se pasan a euros solos. Tus posiciones antiguas
  en otra divisa siguen igual.
- **Dividendos en el informe fiscal.** El informe de cada año incluye los dividendos cobrados, con
  el bruto, las retenciones y el neto, y los totales por país para la deducción por doble
  imposición. También en el CSV y el PDF.
- **Retorno total.** Cada posición muestra lo que te ha dado en total: lo ganado al vender, los
  dividendos y lo que va ganando lo que te queda, con el porcentaje sobre lo invertido. También en
  las posiciones ya cerradas.
- **Dividendos.** Registra cada cobro con su bruto y sus retenciones (en origen y española); el
  neto se calcula solo. Si solo sabes lo que cobraste, apúntalo y completa el bruto más adelante.
  Funciona también en posiciones ya vendidas y con el intérprete («NVIDIA me ha pagado 1,18 €»).
- **Comisión por defecto.** En Ajustes indicas la comisión por orden de tu bróker y se propone en
  cada compra y venta. Puedes cambiarla en cada una, por ejemplo a 0 € en un plan de ahorro.
- **ISIN.** Puedes indicar el ISIN de cada valor y buscar con él su ticker. También puedes editar el
  ticker, el nombre y el ISIN de una posición, por ejemplo para tomar el precio de otra bolsa.
- **Aviso de actualización.** Si dejas la app abierta y hay una versión nueva descargada, aparece
  un botón «Actualizar» en la cabecera. Tú decides cuándo reiniciar.
- **Pantalla de Novedades**, esta misma, con lo que cambia en cada versión.
- **Fracciones de acción.** Puedes comprar y vender cantidades con decimales (hasta 6). Al vender
  indicas cuántas acciones, no cuántos lotes: salen de los lotes más antiguos, aunque eso deje un
  lote a medias. El informe fiscal muestra cada trozo de lote con su parte de comisión. Tus datos
  se convierten solos al nuevo formato y se guarda una copia del fichero anterior.
- **La Beta ya no puede estropear la app normal.** Se instala en su propia carpeta. Antes compartían
  carpeta y, al actualizarse, la Beta borraba la app normal.
- **Exportar y copia de seguridad.** En Ajustes puedes exportar tus lotes y ventas a CSV, guardar
  una copia completa de tus datos y restaurarla. Antes de restaurar se guardan tus datos actuales.
- **Gráfico de evolución** en el detalle de cada posición: el precio desde tu primera compra, tu
  precio medio y dónde compraste y vendiste.
- **Informe fiscal anual.** Cada venta del año con sus lotes FIFO, valor de transmisión, de
  adquisición y resultado en euros, con los totales para la declaración de la renta. Exportable a
  CSV y PDF. Avisa si una pérdida podría no computar por la regla de los dos meses.
- **Tema oscuro.** Elige Claro, Oscuro o el mismo que Windows desde la cabecera o desde Ajustes.
- **Modo desarrollo.** En Ajustes puedes activar una pestaña «Dev» con la documentación técnica
  de la app y un visor de los datos que guarda, en forma de árbol.
- **El intérprete es solo texto.** Escribe en lenguaje natural lo que has hecho; la app ya no habla
  de dictado.
- **Trade Logger Beta.** Una segunda app opcional, con icono naranja y sus propios datos, para
  probar las novedades antes de que se publiquen.

## 0.1.4 · 18 de diciembre de 2026

- **Intérprete con Claude.** Escribe lo que has hecho («He comprado 5 ASML a 698,20 con 6 € de
  comisión») y la app te propone la compra, venta o corrección ya rellena para que la revises.
  Rechaza cualquier petición que no sea registrar operaciones.
- **Pestaña Ajustes** para guardar tu clave de Claude en el Administrador de credenciales de
  Windows.

## 0.1.3 · 17 de diciembre de 2026

- **Precios actuales** de Yahoo Finance (con unos 15 minutos de retraso), con el valor y el
  resultado latente de cada posición y de cada lote.
- **Tipo de cambio del BCE** rellenado solo al comprar o vender en otra divisa.

## 0.1.2 · 17 de diciembre de 2026

- **Posiciones por lotes.** Cada compra es un lote de acciones enteras; las ventas son de lotes
  completos y siempre los más antiguos primero (FIFO).
- Comisiones de compra, de venta prevista y de venta real.
- **Historial** de todo lo que registras, corriges o borras.

## 0.1.1 · 17 de diciembre de 2026

- Versión de prueba de la actualización automática.

## 0.1.0 · 17 de diciembre de 2026

- Primera versión: asistente de bienvenida, carpeta de datos a tu elección y actualizaciones
  automáticas.
