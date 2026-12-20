# Journal de desarrollo

Cronología de decisiones y cambios, de más antiguo a más reciente. Cada entrada dice qué se hizo,
por qué y cómo, con los detalles técnicos que importan. La foto actual está en
[especificacion.md](especificacion.md) y lo pendiente en [tareas.md](tareas.md).

---

## 2026-12-17 · Base de la app (0.1.0)

**Qué.** App de escritorio para Windows con la misma base que otra app previa del propietario:
asistente de bienvenida de 3 pasos (instalación, versión, carpeta de datos), carpeta de datos elegida
por el usuario y actualización automática.

**Por qué.** Reutilizar una base probada (publicación y autoactualización ya resueltas) y centrarse en
el producto.

**Cómo.**
- Electron 45 + React 19 + TypeScript 5, compilado con electron-vite; instalador NSIS de un clic con
  electron-builder.
- electron-updater descarga desde GitHub Releases e instala en silencio.
- Estilo propio en CSS plano (inspirado en shadcn), iconos Lucide, paleta azul marino (`#1e3a8a`).
- CI (`ci.yml`) compila en cada PR. La publicación (`release.yml`) solo se lanza a mano: compila en
  Windows, crea la etiqueta `vX.Y.Z` y sube el instalador, el `.blockmap` y `latest.yml`.
- Reglas: cada cambio en un PR hacia `main`; fusionar no publica; patch +1 en cada cambio.

## 2026-12-17 · Prueba de autoactualización (0.1.1)

**Qué.** Versión sin cambios funcionales. **Por qué.** Comprobar que una app instalada con 0.1.0 se
actualiza sola. **Resultado.** Funcionó.

## 2026-12-17 · Definición del MVP

Conclusiones de la conversación sobre el producto:
- La app gira en torno a **posiciones**: una por valor (ticker y bolsa), en la divisa de su cotización.
  Sin vista de cartera total ni conversión de divisas.
- Cada compra es un **lote** de acciones enteras. Los lotes se venden **completos y en orden FIFO**,
  que es el criterio fiscal en España. Nunca se parte un lote.
- Comisiones: la de compra, una comisión de venta prevista por lote (para estimar el resultado) y la
  real al vender. Una sola comisión por orden de venta.
- Se guarda el **tipo de cambio de referencia del BCE** del día de cada compra y venta, como dato
  para la fiscalidad. Es editable.
- Mercados globales (EE. UU., Europa, ETFs). Las criptomonedas entran solo porque la misma fuente de
  precios las cubre sin coste extra.
- Precios con retraso aceptables.
- Se quiere registrar hablando. La IA interna solo debe registrar operaciones, rechazar todo lo demás
  y aceptar correcciones.
- La clave de Claude se guarda en el Administrador de credenciales de Windows, nunca en ficheros.

## 2026-12-17 · Posiciones, lotes y ventas FIFO (0.1.2)

**Qué.** Formularios de compra, venta y corrección de lotes; lista de posiciones; detalle con lotes
y ventas; historial de todo lo registrado.

**Cómo.**
- Datos en `positions.json` en la carpeta del usuario, con escritura atómica y copia `.bak`.
- El proceso principal valida todo: acciones enteras, comisiones ≥ 0, fechas no futuras, y que el
  orden FIFO se mantenga (una compra no puede quedar antes de un lote ya vendido; una venta no puede
  ser anterior a la última).
- Solo se editan o borran lotes abiertos. Se puede deshacer la última venta.
- Cada operación deja una entrada en el historial.

## 2026-12-17 · Precios y tipo BCE (0.1.3)

**Qué.** Precio actual, valor y resultado latente por posición y por lote; tipo BCE rellenado solo
al comprar o vender.

**Cómo.**
- Precios de Yahoo Finance con la librería `yahoo-finance2` (no oficial, sin clave, unos 15 min de
  retraso). Se normalizan subunidades como peniques (GBp → GBP). Caché en `prices-cache.json`.
  Se refrescan al abrir y cada 5 minutos.
- Tipo BCE desde `data-api.ecb.europa.eu` (serie EXR diaria): la última observación en o antes de
  la fecha, buscando hasta 10 días atrás.
- Todas las llamadas de red van desde el proceso principal; la interfaz tiene una CSP estricta.
- Datos que salen del equipo: a Yahoo, los tickers (y una visita anónima para obtener su cookie);
  al BCE, la divisa y un rango de fechas. Ambos ven la IP y el User-Agent de la app.

## 2026-12-18 · Intérprete con Claude y Ajustes (0.1.4)

**Qué.** Una barra donde se escribe o dicta lo hecho («He comprado 5 ASML a 698,20 con 6 € de
comisión»). Claude propone la operación y abre el formulario ya relleno para revisarlo. Nueva pestaña
Ajustes para la clave.

**Por qué el dictado es de Windows.** Se decidió que la app no necesita voz propia: basta con poder
hablarle. Win+H transcribe en cualquier caja de texto, así que se descartó Whisper local.

**Cómo.**
- Modelo `claude-opus-5-5` con esfuerzo bajo y respaldo de servidor ante rechazos
  (`fallbacks: "default"`).
- El modelo solo tiene 6 herramientas: proponer compra, venta, corrección de lote, borrado de lote,
  deshacer última venta, y rechazar. Nada se guarda sin confirmación en el formulario.
- La respuesta se valida contra los datos reales antes de mostrarse.
- Se envía a Anthropic: la frase, la fecha de hoy, las posiciones abiertas (tickers, ids de lote,
  fechas, acciones, precios, comisiones) y las 5 últimas entradas del historial, que permiten las
  correcciones.
- La clave se valida contra la API antes de guardarse y se guarda con `@napi-rs/keyring` en el
  Administrador de credenciales. Solo la lee el proceso principal; la interfaz ve una versión
  enmascarada. Es la única dependencia de producción nativa.
- Probado con éxito por el propietario con la API real.

## 2026-12-18 · Documentación viva y directrices

**Qué.** Se sustituye el documento de plan por tres documentos en `docs/`: este journal, la
especificación (foto actual) y las tareas (pendientes e ideas). Las reglas del proyecto pasan a
`AGENTS.md`, y `CLAUDE.md` apunta a él.

**Por qué.** Tener la historia y el estado actual en el repo, listos para dar contexto a otro
proyecto, y trabajar las tareas de una en una, solo cuando el propietario las aprueba.

**Cómo.** Se retiraron del repo las menciones al nombre del propietario. Regla nueva: ningún dato
personal, clave ni identidad en estos documentos.

## 2026-12-18 · Edición Beta para probar antes de publicar (0.1.6)

**Qué.** Una segunda app, «Trade Logger Beta», que se instala junto a la normal y se actualiza
sola con cada cambio, antes de publicar la versión normal.

**Por qué.** Hasta ahora una novedad solo se podía probar después de publicarla. Se eligió un canal
beta frente a montar un entorno de desarrollo en el equipo del propietario (Node, Git, compilación):
es más sencillo y no pone en riesgo los datos reales.

**Cómo.**
- La edición se decide al compilar (`TRADE_LOGGER_BETA=1`). La Beta tiene otro appId, nombre,
  carpeta de `%APPDATA%`, carpeta de datos sugerida, entrada en el Administrador de credenciales,
  icono naranja e insignia «Beta».
- Workflow `beta.yml`: en cada push a `main` (y a mano desde cualquier rama) compila la Beta con
  versión `X.Y.Z-beta.N` y reemplaza la prerelease `beta` con el instalador, el `.blockmap` y
  `beta.yml`.
- La Beta se actualiza con el proveedor genérico de electron-updater desde
  `releases/download/beta` (canal `beta`, permite bajar de versión para seguir siempre la última
  compilación). La app normal solo mira la última release estable, así que no la ve.

## 2026-12-18 · Convención de versiones y nueva propuesta (0.1.7)

- Cada cambio sale como patch en la Beta. La subida a minor o major se decide al publicar: un PR
  que solo cambia la versión y se publica el mismo código probado.
- Se añade a tareas la propuesta de un aviso de actualización visible en la pantalla principal. La
  comprobación horaria y la descarga en segundo plano ya existían desde la base.

## 2026-12-18 · Flujo de trabajo de las tareas (0.1.8)

Se acuerda el orden: primero se discute una idea, después se anota en tareas con lo acordado, y
solo se implementa cuando el propietario lo indica, con las tareas y el orden que él elija.

## 2026-12-18 · Novedades y modo desarrollo, anotados como propuestas (0.1.9)

Se acuerda separar las novedades para usuarios (`CHANGELOG.md`, por versión publicada) del journal
técnico, y mostrar ambos en la app sin duplicar contenido: los `.md` se incluyen al compilar y se
renderizan. El journal y la especificación quedan tras un modo desarrollo activable en Ajustes.

## 2026-12-18 · Modelo de datos, anotado como propuesta (0.1.10)

Se acuerda documentar el modelo de datos en `docs/modelo-datos.md` y verlo en la pestaña «Dev».
El versionado del modelo queda como idea por definir.

## 2026-12-18 · Visor de datos crudos, anotado como propuesta (0.1.11)

Se acuerda un visor de solo lectura, en la pestaña «Dev», de los JSON que guarda la app,
mostrados como árbol navegable.

## 2026-12-18 · Sin dictado en la app (0.1.12)

El dictado con Win+H no funciona bien. Se decide que la app solo acepte texto en lenguaje natural
y que el usuario se encargue de cómo le llega. Se descarta Whisper local y se anota como propuesta
quitar de la app las menciones al dictado.

## 2026-12-18 · Tema oscuro, anotado como propuesta (0.1.13)

Se acuerda un tema oscuro con selector Claro / Oscuro / Sistema en la cabecera y en Ajustes.

## 2026-12-18 · Aviso de actualización con la app abierta (0.1.14)

**Qué.** Botón discreto «Actualizar a X.Y.Z» en la cabecera de la pantalla principal cuando la
nueva versión ya está descargada.

**Por qué.** La app ya buscaba actualizaciones cada hora y las descargaba, pero el botón para
aplicarlas solo estaba en la pantalla de bienvenida; quien la deja abierta no se enteraba.

**Cómo.** El componente escucha el estado del actualizador (`update:status`) y solo aparece en el
estado `ready`. Al pulsarlo llama a `quitAndInstall`. Sin pulsarlo, se instala al cerrar
(`autoInstallOnAppQuit`). Vale para las dos ediciones.

## 2026-12-18 · Sin referencias al dictado (0.1.15)

**Qué.** La barra del intérprete queda como una entrada de texto en lenguaje natural. Se quitan el
atajo Win+H, las menciones al dictado y al audio, y el estilo `kbd` que ya no se usaba.

**Por qué.** El dictado de Windows no funcionaba bien. Cada usuario hace llegar el texto como quiera.

## 2026-12-18 · Novedades (0.1.16)

**Qué.** `CHANGELOG.md` con las novedades de cada versión publicada, en lenguaje de usuario, y una
pestaña Novedades que lo muestra.

**Por qué.** El journal es la historia técnica; el usuario necesita saber qué cambia sin detalles
internos. Se mantienen separados.

**Cómo.**
- El `.md` se incluye al compilar con `?raw` de Vite, así cada versión enseña sus propias novedades
  y nada se escribe dos veces.
- Se renderiza con `react-markdown` 10 y `remark-gfm` 4 (tablas), empaquetados en la interfaz. No
  se interpreta HTML incrustado.
- Los enlaces `https` se abren en el navegador (IPC `app:open-external`, solo `https`). Además, la
  ventana ya no puede navegar ni abrir ventanas nuevas.
- Lo aún no publicado se agrupa en «Próxima versión»; al publicar se le pone versión y fecha.

## 2026-12-18 · Modo desarrollo (0.1.17)

**Qué.** Interruptor en Ajustes que muestra una pestaña «Dev» con el journal y la especificación.

**Cómo.**
- Primer uso real de `settings.json`: módulo `src/main/settings.ts` con IPC `settings:get` y
  `settings:set`. Solo acepta claves y tipos conocidos; cualquier valor ausente o inválido toma el
  valor por defecto. Escritura atómica.
- Los documentos se incluyen al compilar, igual que las Novedades, y se renderizan con el mismo
  componente. Los enlaces entre `.md` cambian de documento dentro de la pestaña.

## 2026-12-18 · Modelo de datos documentado (0.1.18)

**Qué.** `docs/modelo-datos.md` con todos los datos que guarda la app (ficheros, ubicación, campos,
tipos, reglas y versión de formato), visible en la pestaña «Dev».

**Por qué.** Tener una referencia única del formato antes de empezar a versionarlo.

**Cómo.** Se incluye al compilar como los demás documentos. AGENTS.md lo añade a los documentos
vivos: se actualiza en el mismo PR que cambie cualquier dato guardado.

## 2026-12-18 · Visor de datos crudos (0.1.19)

**Qué.** En «Dev», la sección «Datos guardados» muestra los JSON de la app como un árbol plegable:
número de elementos, fechas legibles y una etiqueta por elemento (ticker, fecha, tipo).

**Cómo.**
- IPC `dev:data-files`: el proceso principal lee solo los cuatro ficheros conocidos (nunca una ruta
  que venga de la interfaz) y responde vacío si el modo desarrollo está apagado.
- Solo lectura. La clave no puede aparecer porque no está en ningún fichero.

## 2026-12-18 · Tema oscuro (0.1.20)

**Qué.** Selector Claro / Oscuro / Sistema en la cabecera (iconos) y en Ajustes (con texto). Se
recuerda en `settings.json` (`theme`, por defecto `system`).

**Cómo.**
- El proceso principal fija `nativeTheme.themeSource` al arrancar y al cambiar el ajuste. Así la
  interfaz solo necesita `@media (prefers-color-scheme: dark)`, la barra de título de Windows cambia
  a la vez y «Sistema» sigue a Windows sin código extra.
- Paleta oscura en las mismas variables CSS; se quitaron los colores fijos que quedaban (insignia
  Beta, visor JSON, pestañas). El fondo inicial de la ventana también depende del tema.

## 2026-12-18 · Informe fiscal anual (0.1.21)

**Qué.** Pestaña «Informe fiscal»: por año, cada venta con sus lotes FIFO, valores de transmisión y
adquisición y resultado en euros, totales (ganancias, pérdidas, saldo neto) y exportación a CSV y PDF.

**Por qué.** Es el uso fiscal para el que se guardan los lotes FIFO, las comisiones y el tipo BCE.

**Cómo.**
- Cálculo único en `src/shared/tax.ts`. Cada lote se convierte con el tipo BCE de su compra y la
  venta con el de su día; comisiones dentro de los valores de adquisición y transmisión.
- Aviso (sin ajuste) por la regla de los dos meses del art. 33.5.f LIRPF.
- La exportación la hace el proceso principal recalculando desde `positions.json`, no con datos de
  la interfaz. CSV con `;`, coma decimal y BOM para Excel en español; PDF con `printToPDF` desde
  una ventana oculta sin JavaScript y con el HTML escapado.
- Probado con un caso inventado en USD: pérdida de 126,07 € con aviso de recompra, coincide con el
  cálculo a mano.

## 2026-12-18 · Gráfico de evolución (0.1.22)

**Qué.** En el detalle de cada posición, el cierre diario desde la primera compra, con el precio
medio de lo abierto como referencia y marcas de compras (▲) y ventas (▽).

**Por qué este gráfico.** Una sola serie (el precio) con su referencia natural (el precio medio) y
los momentos de compra y venta responde a «cómo va esta posición y dónde entré». Un solo eje; las
marcas se distinguen por forma, no solo por color.

**Cómo.**
- IPC `prices:history`: `yf.chart` diario desde 3 días antes de la primera compra, normalizando
  subunidades (peniques → libras). Caché en memoria por ticker, inicio y día.
- Nuevo dato que sale a Yahoo: la fecha de inicio del histórico, además del ticker.
- SVG propio que se adapta al ancho (ResizeObserver), con cruz y ficha al pasar el ratón; colores
  de las variables del tema, así funciona en claro y oscuro.
- No se pudo probar contra Yahoo real desde el entorno de desarrollo (sin acceso de red); se probó
  con datos inventados y se verá en la Beta.

## 2026-12-18 · Exportar datos y copia de seguridad (0.1.23)

**Qué.** Tarjeta «Tus datos» en Ajustes: exportar lotes y ventas a CSV, crear una copia de seguridad
y restaurarla.

**Por qué.** Los datos solo viven en la carpeta local; hacía falta una forma sencilla de llevarlos a
Excel y de no perderlos al cambiar de equipo o tras un error.

**Cómo.**
- CSV con una fila por lote y otra por venta (`;`, coma decimal, BOM UTF-8).
- Copia: un JSON `trade-logger-backup` versión 1 con `positions` y `settings`, sin la clave de
  Claude ni la caché de precios.
- Restaurar en dos pasos (IPC `backup:inspect` y `backup:restore`): el proceso principal valida el
  fichero y guarda el pendiente; la interfaz solo confirma, nunca envía rutas.
- Antes de reemplazar, copia de `positions.json` a `.antes-de-restaurar-<fecha>`.
- `.gitignore` ignora los nombres de fichero que genera la app (copias, CSV e informes fiscales).
- Ningún dato sale del equipo. La restauración real no se pudo probar aquí (sin Electron); se probó
  la interfaz con datos inventados.

## 2026-12-18 · La Beta borraba la app normal (0.1.24)

**Qué pasó.** El propietario no podía abrir la app normal: Windows ofrecía borrar el acceso directo
y la app seguía en «Aplicaciones instaladas».

**Causa.** En instalaciones por usuario, electron-builder (NSIS) toma la carpeta del programa del
`name` de package.json, no del `productName`. Las dos ediciones tenían `name: trade-logger` y se
instalaban en `%LOCALAPPDATA%\Programs\trade-logger`. La Beta sobrescribía los ficheros comunes
(`resources\app.asar`, DLL de Electron) y, en cada actualización, su instalador desinstalaba la
versión anterior con `RMDir /r` de esa carpeta, que borraba también `Trade Logger.exe` y su
desinstalador. La caché del actualizador (`%LOCALAPPDATA%\trade-logger-updater`) también era
común por el mismo motivo. Los datos no se vieron afectados: cada edición los guarda en su propia
carpeta de `%APPDATA%` y en la carpeta que elige el usuario.

**Arreglo.**
- `electron-builder.beta.cjs`: `extraMetadata.name = 'trade-logger-beta'`, así que la carpeta es
  `Programs\trade-logger-beta` y la caché `trade-logger-beta-updater`. El appId no cambia, para que
  las Betas instaladas se sigan actualizando.
- `build/beta-installer.nsh` (macro `preInit`): si la clave de registro de la Beta apunta a la
  carpeta compartida, la reescribe a la nueva antes de que el instalador la lea. Así la
  desinstalación de la Beta antigua se ejecuta sobre la carpeta nueva, vacía, y no toca la normal.
  Quedan ficheros sueltos de la Beta antigua en la carpeta compartida, que se limpian en la
  próxima actualización de la app normal.
- Se comprobó en Linux que `makensis` compila el script con `APP_FILENAME=trade-logger-beta`, y
  en Windows con el workflow de la Beta.

**Recuperación.** Primero desinstalar la Beta, luego reinstalar la versión normal (sus datos siguen
ahí) y después instalar la Beta nueva.

## 2026-12-18 · Fracciones de acción y ventas por acciones (0.1.25)

**Qué.** Las cantidades admiten decimales (hasta 6) y las ventas se hacen por número de acciones, no
por lotes. Una venta toma las acciones de los lotes más antiguos (FIFO): puede vaciar varios y dejar
el último a medias.

**Por qué.** El propietario necesita registrar fracciones de acción, y con fracciones una venta ya no
coincide con lotes completos: por ejemplo, 1,5 acciones de dos lotes de 1.

**Decisiones.**
- Venta por acciones también con cantidades enteras, para que no haya dos formas de vender.
- 6 decimales: lo habitual en brókers con fracciones. Redondeo a 6 decimales en cada suma o resta.
- Comisiones en proporción a las acciones. La parte vendida de un lote se lleva su parte de comisión
  de compra en el valor de adquisición, que es el criterio de Hacienda en ventas parciales. La comisión
  de venta prevista de lo abierto también se reparte, y es la propuesta de comisión al vender.
- Un lote del que se ha vendido algo no se corrige ni se borra: hay que deshacer antes la venta.

**Cómo.**
- `positions.json` pasa a `schemaVersion: 2`: el lote pierde `saleId` y la venta cambia `lotIds` por
  `quantity` y `parts` (`{ lotId, quantity }`). Lo que queda de cada lote se calcula, no se guarda.
- Primera migración de datos: al abrir un fichero en formato 1 se copia a `positions.json.v1-<fecha>`
  y se convierte. Las copias de seguridad en formato 1 se convierten al restaurarlas.
- `planSale` reparte la venta, y la usan el proceso principal y el formulario para la vista previa.
  `openLots` devuelve lo que queda de cada lote con sus comisiones en proporción.
- Formulario de venta: cantidad con botón «Todas» y vista previa de qué sale de cada lote. La tabla de
  lotes muestra lo que queda de los lotes a medias. El informe fiscal y su CSV/PDF muestran
  «fecha × acciones de total» por parte. El CSV de operaciones añade «Vendidas», «Quedan» y «Lotes de
  la venta».
- Intérprete: `propose_sell` pasa de `lots` a `shares`. Al contexto que se envía a Anthropic se
  añaden las acciones compradas y las que quedan de cada lote, y si se puede corregir. No sale ningún
  dato nuevo del equipo.
- Probado con datos inventados: el reparto FIFO, las comisiones en proporción, el informe fiscal y la
  migración con cálculos a mano; el proceso principal (compra con decimales, venta entre dos lotes,
  límites, deshacer, migración del fichero) con un `electron` simulado.

## 2026-12-19 · Histórico del bróker: propuestas anotadas (0.1.26)

Se analiza el Excel donde el propietario lleva sus operaciones desde 2025 (unos 210 movimientos de
35 valores por ISIN, solo con importe neto en euros) para ver qué le falta a la app para
reconstruirlo. Se acuerda:
- Todo en euros, como opera el bróker del propietario: la app deja de lado la divisa.
- La app da los datos para la declaración, pero no calcula impuestos. El rendimiento usa los
  dividendos brutos; las retenciones se anotan aparte.
- Comisión por defecto configurable, dividendos, retorno total por posición, dividendos en el
  informe fiscal, splits, devoluciones de prima (a mano o con el intérprete) e importación del Excel
  con Claude, como propuestas en ese orden.

## 2026-12-19 · Todo en euros e ISIN (0.1.27)

**Qué.** Las posiciones nuevas son siempre en euros y guardan el ISIN. El precio actual y el gráfico
de un valor que cotiza en otra divisa se pasan a euros. Se puede editar el ticker, la bolsa, el
nombre y el ISIN de una posición.

**Por qué.** El bróker del propietario cobra y muestra todo en euros, también los valores
americanos, e identifica los valores por ISIN. Con el ticker en dólares y el tipo BCE, el coste
calculado no coincidía con lo pagado.

**Decisiones.**
- Las posiciones antiguas en otra divisa no se convierten: siguen en su divisa con su tipo BCE, como
  hasta ahora. Convertirlas exigiría un tipo de cambio para cada lote y venta que puede faltar.
- Precio en euros con el cambio de Yahoo (`USDEUR=X`), que es lo que hace el bróker al mostrarlo;
  así sirve cualquier ticker (`AAPL` o `APC.DE`). El tipo BCE ya no se pide en las compras nuevas.
- Una compra con el ISIN de una posición existente va a esa posición aunque el ticker sea otro.
- Cambiar el ticker de una posición solo cambia de dónde sale el precio; queda en el historial
  (`edit-position`).

**Cómo.**
- `positions.json` pasa a `schemaVersion: 3` (`isin` en cada posición). Las conversiones de formato
  se encadenan (1 → 2 → 3) y cada paso se comprueba en la forma de su versión; el fichero antiguo se
  guarda como `positions.json.v<N>-<fecha>`.
- `prices-cache.json` añade `eurPrice`. El histórico se pide en la divisa de la posición y, si hace
  falta, se convierte con el histórico diario del par de divisas.
- Búsqueda por ISIN o nombre con `search` de `yahoo-finance2` (solo acciones, ETFs y fondos).
- Intérprete: `propose_buy` añade `isin`; el contexto incluye el ISIN de cada posición.
- Probado con datos inventados: validación de ISIN, compra en euros con ISIN, misma posición por
  ISIN, edición del valor y migraciones 1 → 3 y 2 → 3, con un `electron` simulado. No se ha podido
  probar contra Yahoo desde el entorno de desarrollo (sin acceso de red a Yahoo).

## 2026-12-19 · Comisión por defecto (0.1.28)

**Qué.** En Ajustes se indica la comisión por orden del bróker (en euros). Se propone en cada compra
(comisión de compra y de venta prevista) y en cada venta, y se puede cambiar en cada una.

**Por qué.** El bróker del propietario cobra una comisión fija por orden (salvo en los planes de
ahorro), y escribirla en cada operación es repetitivo.

**Decisiones.**
- Es por orden, no por lote: una venta que saca acciones de varios lotes propone una sola comisión.
- Sin comisión por defecto (`null`, el valor inicial) todo sigue como antes: la compra propone la del
  último lote y la venta, la prevista de los lotes en proporción.
- El intérprete deja la comisión vacía si el usuario no la dice, para que el formulario proponga la
  de Ajustes; «sin comisión» o «plan de ahorro» es 0.

**Cómo.** `settings.json` añade `defaultFee` (número entre 0 y 1000 o `null`); un valor no válido toma
el de por defecto. Tarjeta «Comisión por defecto» en Ajustes. Las copias de seguridad lo incluyen
porque guardan los ajustes enteros.

## 2026-12-19 · Dividendos (0.1.29)

**Qué.** Cada posición guarda sus dividendos: fecha, bruto, retención en origen, retención española y
neto. Se registran, corrigen y borran desde el detalle o con el intérprete.

**Por qué.** El histórico del propietario tiene una treintena de dividendos que la app no podía
guardar, y la declaración necesita el bruto y las retenciones.

**Decisiones.**
- El rendimiento usa el bruto: las retenciones se anotan, pero no restan. La retención española es
  un pago a cuenta del IRPF y la extranjera se recupera en buena parte con la deducción por doble
  imposición; el impuesto final depende del resto de ingresos y queda fuera de la app.
- Con bruto, el neto se calcula (a céntimos) y no se escribe. Sin bruto, solo se guarda el neto, que
  cuenta para el rendimiento hasta que se complete.
- Un dividendo puede ser posterior a vender todo (se cobra días después), pero no anterior a la
  primera compra. No se borra el último lote de una posición con dividendos, para no perderlos.
- El intérprete no calcula el bruto a partir del neto: si solo se dice lo cobrado, el bruto queda
  pendiente.

**Cómo.** `positions.json` pasa a `schemaVersion: 4` (`dividends` en cada posición; conversión
3 → 4 con lista vacía). Historial con `dividend`, `edit-dividend` y `delete-dividend`. El CSV de
operaciones añade una fila por dividendo y columnas de bruto, retenciones y neto. Intérprete con
`propose_dividend`. Probado con datos inventados y un `electron` simulado: validación, neto
calculado, dividendos tras vender, corrección, borrado y conversión 3 → 4.

## 2026-12-19 · Retorno total por posición (0.1.30)

**Qué.** La lista y el detalle muestran el retorno total de cada posición: realizado + dividendos +
latente, en euros y en porcentaje. La lista añade las columnas «Dividendos» y «Retorno total» (la
bolsa pasa a la celda del valor).

**Por qué.** El propietario quiere ver lo que le ha dado cada inversión, dividendos incluidos, sin una
vista de patrimonio de toda la cartera.

**Decisiones.**
- Porcentaje sobre lo invertido: el coste de todas las compras con sus comisiones, también las ya
  vendidas. En una posición que se ha cerrado y reabierto varias veces es una medida simple, no una
  rentabilidad anualizada.
- Los dividendos cuentan por el bruto (o el neto si falta), como se acordó.
- Sin precio, el retorno no incluye lo abierto y se marca «sin latente»; una posición cerrada no lo
  necesita.

**Cómo.** `totalReturn` y `latentResult` en `src/shared/positions.ts` (el cálculo del latente se
movió ahí desde la interfaz). Sin cambios en los datos guardados. Probado con datos inventados:
realizado, latente, dividendos, porcentaje y posición cerrada sin precio, calculados a mano.

## 2026-12-19 · Dividendos en el informe fiscal (0.1.31)

**Qué.** El informe fiscal de cada año añade los dividendos (rendimientos del capital mobiliario)
junto a las ventas (ganancias y pérdidas patrimoniales): cada cobro con país, bruto, retenciones y
neto, los totales y, por país, el bruto y la retención en origen. También en el CSV y el PDF.

**Por qué.** Para la declaración hacen falta los ingresos íntegros, las retenciones españolas (pagos
a cuenta) y las retenciones extranjeras por país (deducción por doble imposición internacional).

**Decisiones.**
- El país sale de las dos letras del ISIN. En ADR y similares (por ejemplo, un valor brasileño con
  ISIN de EE. UU.) puede no ser el que retuvo; el informe lo avisa.
- Un dividendo sin bruto, o de una posición antigua en otra divisa (los dividendos no tienen tipo
  BCE), se muestra con aviso y no suma.
- La app no calcula el impuesto ni el límite de la deducción: depende del resto de ingresos.

**Cómo.** `taxReport` añade `dividends` y `dividendTotals`; `taxYears` cuenta también los años con
dividendos. Sin cambios en los datos guardados. Probado con datos inventados: totales, pendientes y
reparto por país calculados a mano.

## 2026-12-19 · Splits y contrasplits (0.1.32)

**Qué.** En cada posición se puede registrar un split o contrasplit con su fecha y proporción (a
mano o con el intérprete: «NVIDIA hizo un split 10 por 1 el 10 de junio»), y deshacer el último.

**Por qué.** Sin él, tras un split las acciones del bróker no cuadran con las de la app y el precio
actual de Yahoo (ya ajustado) da un latente absurdo.

**Decisiones.**
- Se ajustan **todas** las compras y ventas anteriores a la fecha, no solo los lotes abiertos: así
  todo el historial está en las mismas unidades que los precios de Yahoo (actual y gráfico, que
  vienen ajustados) y el FIFO sigue cuadrando. Los importes no cambian (acciones × proporción,
  precio ÷ proporción), así que coste, resultados e informe fiscal quedan igual. Lo que cambia es
  cuántas acciones figuran en ventas pasadas: el informe muestra acciones nuevas.
- Cada split guarda las cantidades y precios de antes, para deshacerlo exacto. Solo se deshace el
  último, y no si hay ventas posteriores o sus lotes se han corregido.
- Redondeo a 6 decimales acumulado por lote, para que las partes de un lote vendido entero sigan
  sumando el lote. En un contrasplit con fracciones puede quedar una diferencia de coste de
  centésimas de céntimo.
- Tras un split no se registran compras ni ventas anteriores a él: estarían en acciones antiguas.

**Cómo.** `applySplit`, `lastSplit` y `splitLabel` en `src/shared/positions.ts`; `addSplit` y
`undoLastSplit` en `src/main/positions.ts` (IPC `positions:add-split` y `positions:undo-split`), que
prueba el cambio en una copia antes de guardarlo. `positions.json` pasa a la versión 5 (`splits` en
cada posición; conversión 4 → 5 con copia previa). Herramienta `propose_split` del intérprete. El CSV
añade una fila por split. Probado con datos inventados: 10 por 1 con fracciones y una venta que deja
un lote a medias, contrasplit 1 por 3 encima, deshacer ambos, informe fiscal igual, bloqueos
(ventas el mismo día o después, orden de splits, lote corregido, cantidades a cero) y conversión.

## 2026-12-19 · Devoluciones de prima (0.1.33)

**Qué.** En cada posición se puede registrar una devolución de prima de emisión o de capital (fecha
e importe), a mano o con el intérprete, y borrarla. Reduce el coste de adquisición de las acciones
que se tenían ese día.

**Por qué.** Algunas sociedades (por ejemplo, inmobiliarias cotizadas) pagan parte de su
remuneración como devolución de prima. Fiscalmente no es un dividendo: en valores cotizados reduce
el valor de adquisición y tributa al vender, como más ganancia o menos pérdida.

**Decisiones.**
- Reparto entre los lotes comprados antes de la fecha, en proporción a las acciones que tenía cada
  uno ese día; a céntimos, con la diferencia de redondeo en el último lote.
- Se guarda el importe de cada lote, no el importe por acción: lo que toca a cada acción se calcula
  con las acciones que el lote tenía ese día, así que un split posterior no cambia nada.
- Para que ese reparto no se descuadre, mientras exista la devolución no se puede registrar una
  compra o venta anterior, deshacer una venta anterior ni corregir o borrar un lote con parte. Si
  hace falta, se borra la devolución, se corrige y se vuelve a registrar.
- Se rechaza si deja negativo el coste de algún lote: lo que supere el coste es rendimiento del
  capital y se registra como dividendo. Solo en posiciones en euros.
- No suma en «Dividendos». Sí sube el retorno total, a través del realizado y del latente, y lo
  invertido no cambia: el dinero devuelto es parte de lo que la posición ha dado.

**Cómo.** `heldOn`, `capitalReturned`, `allocateCapitalReturn` y `openLotCost` en
`src/shared/positions.ts`; `saleResult`, `openLots`, `summarize`, `latentResult` y el informe fiscal
(`capitalReturned` en cada lote de la venta) restan la devolución. `addCapitalReturn` y
`deleteCapitalReturn` en el proceso principal (IPC `positions:add-capital-return` y
`positions:delete-capital-return`). `positions.json` pasa a la versión 6 (`capitalReturns` en cada
posición; conversión 5 → 6). Herramienta `propose_capital_return` del intérprete. CSV con una fila por
devolución. Probado con datos inventados: reparto, costes de ventas posteriores y del mismo día,
coste abierto, informe fiscal, retorno total, split posterior, todos los bloqueos, borrado y conversión.

## 2026-12-19 · Importar historial desde Excel con Claude (0.1.34)

**Qué.** Pantalla para reconstruir el historial desde un libro de Excel: Claude interpreta cada
fila, la app rehace las posiciones y el usuario revisa la relación completa (puntear, corregir o
descartar cada fila) antes de aceptar, como pidió el propietario.

**Por qué.** El propietario lleva su historial desde 2025 en un Excel, y pasarlo a mano operación
a operación sería largo y propenso a errores.

**Decisiones.**
- Claude clasifica y copia; no calcula. Precio, comisión, FIFO, OPV y cuadres son código
  determinista y probado, el mismo en la interfaz y en el proceso principal, que lo repite antes de
  guardar. Lo que copia Claude se contrasta con la fila (importe, acciones, fecha e ISIN).
- Lector de `.xlsx` propio y mínimo (ZIP con `zlib`, XML con expresiones regulares) en vez de una
  librería: solo hacen falta valores, y así no se añade una dependencia grande. Se comprobó celda a
  celda contra `openpyxl`: 3 887 de 3 887 iguales en un libro real, más pruebas de fechas (también
  del sistema 1904), textos enriquecidos, prefijos de espacio de nombres y celdas combinadas.
- Salida JSON con esquema estricto (`output_config.format`) en vez de herramientas: el modelo no
  admite forzar una herramienta y aquí solo hace falta extraer datos. En streaming y con esfuerzo
  `high`: es una tarea única y larga en la que importa más acertar que el coste (céntimos a pocos
  dólares según el tamaño).
- Comisión: la de la orden, salvo en planes de ahorro y cuando el importe no llega a ella (por
  ejemplo, fracciones regaladas); se puede fijar fila a fila.
- Dividendos por el neto, con el bruto pendiente: el libro solo da lo cobrado.
- OPV: un solo lote al coste efectivo (pagos menos reembolsos). Las correcciones del bróker que se
  compensan no se importan, pero se comprueba que suman cero.
- Aceptar **sustituye** los datos (con copia previa): el libro es el historial completo, y mezclar
  con lo ya registrado duplicaría operaciones.
- Privacidad: se envía a Anthropic el contenido de las hojas visibles, sin el nombre del fichero. La
  pantalla lo avisa antes de elegir el fichero.

**Cómo.** `src/main/xlsx.ts`, `src/main/importer.ts` (IPC `import:choose`, `import:interpret`,
`import:cancel`, `import:apply` e `import:discard`), `src/shared/importer.ts` y
`src/renderer/src/ImportView.tsx`. `replacePositions` admite el motivo de la copia. Sin cambios en el
formato de `positions.json`; el historial añade el tipo `import`. Probado con datos inventados: el
flujo completo en la interfaz y el proceso principal, la petición a la API contra un servidor local
que imita el streaming, y la reconstrucción con una interpretación simulada de un libro real del
propietario (fuera del repo): sin errores, todos los saldos cuadran y el realizado coincide con el de
su Excel salvo por una devolución de prima, que aquí reduce el coste como corresponde.

## 2026-12-19 · Valores en seguimiento: propuesta anotada (0.1.35)

Se acuerda con el propietario una pantalla de Valores, anotada como propuesta en tres pasos
(pantalla y migración, búsqueda por nombre, intérprete). Decisiones:
- Solo acciones, ETF y ETC. Las criptomonedas quedan fuera de la app; bonos y fondos, para más
  adelante.
- El ISIN identifica cada valor y pasa a ser obligatorio; las posiciones antiguas sin ISIN quedan
  como «ISIN pendiente».
- Toda posición cuelga de un valor. Sin operaciones, un valor se puede eliminar. Con operaciones
  pasadas y sin posición abierta, se puede ocultar, y reaparece solo si se vuelve a comprar.
- Buscar por nombre: Yahoo no da el ISIN, así que lo propone Claude y la app lo comprueba con una
  búsqueda del ISIN en Yahoo antes de darlo por bueno.
- El intérprete mantiene la regla de confirmar siempre: con una sola opción si está clarísimo.

## 2026-12-19 · Valores en seguimiento: pantalla y migración (0.1.36)

Primer paso de la propuesta de valores. Nueva pestaña **Valores** con los valores en seguimiento
(acciones, ETF y ETC), tengan posición o no.

**Decisiones.**
- Modelo: `positions.json` pasa a la versión 7 con una lista `securities`; cada posición apunta a su
  valor con `securityId`. La posición conserva una copia de ticker, bolsa, nombre e ISIN para no
  tocar el resto de la app (informe fiscal, exportaciones, intérprete, importación). El proceso
  principal la mantiene en cada escritura con `linkSecurities`, que también enlaza las posiciones
  nuevas (conversión e importación) con el valor de su ISIN y quita el «oculto» donde no cabe.
- Conversión 6 → 7: cada posición crea su valor. Las que no tenían ISIN quedan con «ISIN pendiente»,
  se ven marcadas y se completan editando el valor; no bloquean nada.
- ISIN obligatorio para todo valor nuevo, también el que crea una compra (que además pide el tipo).
- Eliminar solo sin operaciones; ocultar solo con operaciones pasadas y sin posición abierta;
  comprar un valor oculto lo vuelve a mostrar.
- La importación desde Excel sustituye las operaciones pero conserva los valores en seguimiento.
- Tipo de valor: Yahoo da `EQUITY` o `ETF`, que se proponen como acción o ETF; los ETC se eligen a
  mano. Los valores convertidos quedan sin tipo y se muestra el de Yahoo hasta que se indique.
- Datos básicos con `quote` (precio, variación del día, rango de 52 semanas, capitalización) y
  `quoteSummary` (`assetProfile` para sector e industria; `fundProfile` para la categoría de ETF y
  ETC), 5 minutos en memoria. Gráfica con periodos de 1 mes a máximo: cierres diarios hasta 1 año y
  semanales a partir de ahí (`chart` con `interval: 1wk`), en euros. A Yahoo solo se le envía el
  ticker y la fecha de inicio.
- La caché de precios guarda también la variación del día (`changePct`), y se actualizan los
  precios de los valores visibles además de las posiciones abiertas.

**Cómo.** `src/shared/positions.ts` (tipos `Security`, `linkSecurities`, reglas de ocultar y
eliminar, conversión), `src/main/positions.ts` (IPC `securities:add`, `securities:update`,
`securities:set-hidden` y `securities:delete`; editar valor desde la posición pasa por el valor),
`src/main/prices.ts` (IPC `prices:details`, intervalo semanal en `prices:history`) y
`src/renderer/src/Securities.tsx`. Probado con datos inventados: la conversión, las reglas de
ocultar, eliminar y comprar, la edición, el ISIN obligatorio y la importación con el proceso
principal y un `electron` simulado; la interfaz en el navegador con datos simulados.

## 2026-12-19 · Buscar valores por nombre (0.1.37)

Segundo paso de la propuesta de valores. «Añadir valor» busca por ISIN o por nombre.

**Decisiones.**
- Yahoo no da el ISIN al buscar por nombre: lo propone Claude (`claude-opus-5-5`, esfuerzo `low`,
  salida JSON con esquema estricto, `fallbacks: "default"`) para cada candidato de Yahoo, y la app
  lo comprueba buscando ese ISIN en Yahoo. Se da por bueno si vuelve alguno de sus tickers o un valor
  con el mismo nombre (normalizado, sin «Inc», «AG», «SE»…), porque Yahoo suele devolver solo la
  cotización principal de un ISIN. Lo no comprobado se muestra igual, pero con el ISIN por escribir.
- Candidatos: solo acciones y ETF de Yahoo (los ETC salen como uno u otro), como mucho 10.
- Bolsas ordenadas para el precio en euros: Xetra, Tradegate, Frankfurt, Madrid, otras europeas y el
  resto. La primera se marca como recomendada.
- Sin clave de Claude la búsqueda funciona igual, pero el ISIN se escribe a mano.
- Datos que salen del equipo: el texto buscado y los candidatos de Yahoo van a Anthropic; nada del
  usuario.

**Cómo.** `src/main/securitySearch.ts` (IPC `securities:search-name`), tipos `SecurityOption` y
`SecurityListing` en `src/shared/prices.ts` y el diálogo «Añadir valor» en
`src/renderer/src/Securities.tsx`. Probado con Yahoo y Claude simulados (agrupación, comprobación,
ISIN que no cuadra y sin clave) y la interfaz en el navegador con datos simulados.

## 2026-12-19 · Añadir valores con el intérprete (0.1.38)

Tercer y último paso de la propuesta de valores.

**Decisiones.**
- Herramienta nueva `propose_add_security` con un solo campo, `query`: el ISIN si el usuario lo da o
  el nombre del valor tal como se buscaría en Yahoo. La búsqueda y la comprobación del ISIN son las
  de «Añadir valor» (0.1.37), sin lógica aparte.
- Se confirma siempre, como acordó el propietario: si hay un único valor con el ISIN comprobado se
  ofrece solo ese, en su bolsa recomendada, para pulsarlo; si no, todas las opciones. Un enlace
  permite ver todas aunque esté claro.
- El contexto que recibe Claude añade los valores en seguimiento (ticker, nombre e ISIN), para
  rechazar los que ya se siguen. Criptomonedas, bonos y fondos se rechazan.

**Cómo.** `src/main/assistant.ts` (herramienta y reglas), propuesta `add-security` en
`src/shared/assistant.ts`, y el diálogo «Añadir valor» acepta una búsqueda inicial y el modo de
opción única. Probado en el navegador con el intérprete simulado.

## 2026-12-19 · Búsqueda de valores más sencilla (0.1.39)

Petición del propietario tras probar la búsqueda en la Beta.

**Decisiones.**
- Solo se muestran opciones completas, con el ISIN comprobado: el ISIN es obligatorio, así que un
  resultado sin él no sirve. Desaparece el grupo «ISIN por escribir».
- Si no aparece lo buscado, se sugiere localizar el ISIN y buscar por ISIN (texto fijo bajo los
  resultados y aviso cuando no hay ninguno).
- «Añadir valor» queda en un solo campo de búsqueda. ISIN, ticker, nombre y bolsa no se muestran:
  se rellenan al pulsar una opción. Solo queda a la vista el tipo, para revisarlo.
- La búsqueda por ISIN ya no llama a Claude. Sin clave de Claude, la búsqueda por nombre pide buscar
  por ISIN.

**Cómo.** `searchByName` en `src/main/securitySearch.ts` y el diálogo en
`src/renderer/src/Securities.tsx` (`SearchResults`). Probado en el navegador con Yahoo y Claude
simulados.

## 2026-12-19 · Ficha del valor más clara (0.1.40)

Petición del propietario tras probar la ficha en la Beta.

**Decisiones.**
- Fuera capitalización, sector, categoría, rango de 52 semanas y «bolsa y divisa». Quedan precio,
  variación del día y tu posición, en tres columnas, con más información en cada una: precio en la
  bolsa de origen, variación en euros por acción y en la posición, y valor y latente de lo abierto.
- El ISIN solo dice el país emisor, no la bolsa. La bolsa principal se elige entre los tickers que
  Yahoo da al buscar el ISIN: el de la bolsa de ese país (US: Nasdaq, NYSE…; ES: Madrid…) o, si no
  hay, el primero. Se recuerda durante la sesión.
- Precio, variación y gráfica de la ficha salen de esa bolsa, en euros, como pidió el propietario
  (Nasdaq para Tesla, no Xetra). Las posiciones siguen con el ticker guardado.
- La bolsa se muestra con nombre legible («Nasdaq» para NasdaqGS, GM y CM) en un chip junto al tipo.
- Ya no se pide `quoteSummary` a Yahoo al abrir la ficha.

**Cómo.** `details(symbol, isin)` y `pickPrimary` en `src/main/prices.ts`, `marketName` en
`src/shared/prices.ts` y `SecurityDetail` en `src/renderer/src/Securities.tsx`. Probado en el
navegador con datos simulados y la elección de bolsa con resultados de Yahoo inventados.

## 2026-12-19 · Posiciones con la bolsa principal del valor (0.1.41)

El propietario pidió que las posiciones usen la misma bolsa que su valor, la principal que se ve en
la ficha (0.1.40).

**Decisiones.**
- El ticker del valor pasa a ser el de su bolsa principal y la posición, como siempre, usa el de su
  valor. La ficha deja de buscar la bolsa principal por su cuenta: usa el ticker del valor. Así
  lista, ficha, posiciones y gráficas usan la misma cotización, pasada a euros (Yahoo da el
  cambio; ya se hacía para valores fuera del euro).
- La bolsa principal se elige igual en todas las búsquedas por ISIN (`primaryFirst` en
  `src/shared/prices.ts`): la del país emisor o, si no hay, la primera de Yahoo. Sustituye al orden
  anterior, que ponía Xetra y Tradegate primero. Las bolsas se guardan y muestran con nombre legible
  (`marketName`).
- Los valores existentes se pasan una vez a su bolsa principal al abrir la app (`src/main/markets.ts`),
  con «Editar valor» por debajo, así queda en el historial y la posición se actualiza. Se saltan las
  posiciones antiguas que no están en euros. Si Yahoo falla se reintenta; al terminar se anota
  `primaryMarkets: true` en `settings.json`.

**Cómo.** Probado con Yahoo simulado: Tesla pasa de TL0.DE a TSLA (Nasdaq) con su posición, un ETF
irlandés se queda en el primero de Yahoo, queda en el historial y no se repite; con un fallo de red no
se marca como hecho.

## 2026-12-20 · Valores identificados con OpenFIGI (0.1.42)

El propietario dudaba de Yahoo para localizar valores: tickers propios, bolsas poco claras. Se probó
OpenFIGI (Bloomberg) con Tesla, un ETF irlandés (IE00B4L5Y983) y dos ETC de oro, y el propietario
aprobó usarlo para identificar el valor y sus bolsas, con Yahoo solo para los precios.

**Decisiones.**
- OpenFIGI (`api.openfigi.com/v3`, gratis, sin clave): `/mapping` por ISIN (todas las cotizaciones
  de renta variable) y `/search` por texto (`marketSecDes: Equity`, primera página). Sin clave: 25
  consultas de ISIN por minuto (10 ISIN cada una) y 5 búsquedas por texto por minuto, suficiente
  porque se busca al pulsar Buscar. Una clave gratuita sube los límites; de momento no hace falta.
- El valor se identifica por su FIGI de clase de acción; los ADR tienen otro y salen aparte.
  OpenFIGI no da el ISIN: Claude lo propone para cada grupo y la app lo comprueba por `/mapping`, que
  tiene que llevar al mismo FIGI. Por ISIN no se usa Claude.
- Elección de la bolsa: se propone la principal del país del ISIN (o, si no hay, de Alemania, Países
  Bajos, Francia, Italia, España, Reino Unido, Suiza o EE. UU.), con «Cambiar» para elegir país y
  luego bolsa de ese país. Las bolsas salen de una tabla propia de códigos de Bloomberg con su país,
  nombre y sufijo de Yahoo (`src/shared/markets.ts`); las plataformas paneuropeas se ocultan. Solo se
  ofrecen las cotizaciones con precio en Yahoo (una consulta `quote` para todas) y se marca cuándo es
  el dato si tiene más de 4 días: Yahoo da algunas bolsas desfasadas (EUNL.F tenía datos de 2023).
  Berlín se quitó porque Yahoo no la da.
- Se guardan en el valor, como campos opcionales sin cambiar `schemaVersion`, `figi`, `listingFigi`,
  `exchCode`, `currency` (divisa de origen tal cual: `GBp` ≠ `GBP`) y `priceSource: 'yahoo'`. La
  fuente del precio sigue siendo `ticker`, ahora explícita en la ficha y editable; nunca identifica
  el valor.
- Todo se sigue pasando a euros por comodidad, ahora dicho en la interfaz: la ficha enseña el
  precio original y debajo los euros, con el par de Yahoo (`USDEUR=X`), el cambio y su hora.
- Sale de la app la búsqueda por nombre con candidatos de Yahoo. «Nueva compra» de un valor nuevo,
  editar valor e importar siguen buscando en Yahoo.

**Cómo.** `src/main/openfigi.ts` (cliente), `src/main/securitySearch.ts` (búsqueda y comprobación),
`prices:quotes` en `src/main/prices.ts`, `AddSecurityDialog` y `SecurityDetail` en
`src/renderer/src/Securities.tsx`. Probado en la app (Electron) contra OpenFIGI y Yahoo reales: por
ISIN con Tesla (Nasdaq, y cambio a Xetra) y el MSCI World (Xetra, con Frankfurt marcado como dato de
2023), comprobando lo guardado en `positions.json`. La búsqueda por nombre se probó solo en la parte
de OpenFIGI (agrupado por valor), sin clave de Claude en el entorno de pruebas.

## 2026-12-20 · Más valores y fuente de precio comprobada (0.1.43)

Al probar la 0.1.42, el propietario vio que «tsmc» no encontraba nada y que Suzano no ofrecía Brasil.

**Causas.** La búsqueda por texto de OpenFIGI solo encuentra el nombre como lo escribe Bloomberg
(«TAIWAN SEMICONDUCTOR MANUFAC») o el ticker: «tsmc» solo coincidía con futuros de Taiwán. Y la app
descartaba las bolsas que no estaban en su tabla (Brasil, Taiwán…); además, OpenFIGI da a veces el
código con su descripción («TT (Taiwan Stock Exchange)»), que no se reconocía.

**Decisiones (acordadas con el propietario).**
- Se muestran todas las bolsas que da OpenFIGI, con su código limpio; las que no están en la tabla
  van a «Otras bolsas» con su código y su ticker. La tabla queda como ayuda (país, nombre, orden y
  símbolo de respaldo) y se amplía a unas 60 bolsas (Brasil, México, Argentina, Chile, Taiwán, Corea,
  India, China, Singapur, Sudáfrica, Israel, Polonia, Nueva Zelanda, Grecia, Turquía). Berlín no
  está porque Yahoo no la da.
- En la búsqueda por nombre, Claude devuelve además hasta 4 ISIN de lo que el usuario probablemente
  busca (`direct`), que valen si OpenFIGI los encuentra. Los candidatos de OpenFIGI bajan de 8 a 6
  y `mapIsins` consulta de 10 en 10.
- Se sigue con Yahoo para los precios. El símbolo de Yahoo de la bolsa elegida se busca con el ISIN
  en Yahoo y con el ticker de OpenFIGI más el sufijo de la tabla, y se comprueba (bolsa por sufijo,
  nombre si no viene del ISIN y precio de 7 días como mucho): exacto, aproximado (otra bolsa del
  país o dato antiguo, con aviso y alternativas) o sin precio (el valor se añade igual con `ticker`
  vacío). También se puede escribir el símbolo a mano. Se guarda en `priceStatus`.
- La gráfica usa el par inverso (`EURTWD=X`) cuando Yahoo no tiene histórico del par directo
  (`TWDEUR=X`).

**Cómo.** `src/main/priceSource.ts` (nuevo, IPC `securities:resolve-listing`), `countriesOf` y
`cleanExchCode` en `src/shared/markets.ts`, `src/main/securitySearch.ts` y `AddSecurityDialog` y
`SecurityDetail` en `src/renderer/src/Securities.tsx`. Probado en la app (Electron) contra OpenFIGI y
Yahoo reales: Suzano por ISIN propone B3 São Paulo (SUZB3.SA, exacto); TSMC por ISIN propone la Bolsa
de Taiwán (2330.TW, exacto, con gráfica en euros); MSCI World en Frankfurt queda aproximado con el
precio de Xetra; Tesla en una plataforma sin precio (`EO`) se añade sin fuente de precio, con Nasdaq
como alternativa. La parte de Claude de la búsqueda por nombre no se pudo probar (sin clave en el
entorno de pruebas).

