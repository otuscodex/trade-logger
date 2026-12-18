# Trade Logger

Aplicación de escritorio para Windows para registrar tus operaciones de bolsa y ver tu cartera.

Registra compras y ventas por posiciones y lotes (venta FIFO), con precios aproximados, tipo de cambio del BCE
y un intérprete con Claude al que le escribes en lenguaje natural.

Documentación: [novedades](CHANGELOG.md) · [especificación](docs/especificacion.md) · [journal](docs/journal.md) · [tareas](docs/tareas.md).

## Instalar
Descarga `TradeLogger-Setup-x.y.z.exe` desde [Releases](https://github.com/otuscodex/trade-logger/releases/latest) y ejecútalo.
El instalador aún no está firmado, así que Windows SmartScreen puede avisar: pulsa **Más información → Ejecutar de todas formas**.

La app comprueba sola si hay versiones nuevas, las descarga y te ofrece reiniciar para aplicarlas.

### Versión de prueba (Beta)
«Trade Logger Beta» se instala junto a la normal, con sus propios datos, y recibe cada cambio antes
de que se publique. Descarga `TradeLoggerBeta-Setup-….exe` desde la
[release beta](https://github.com/otuscodex/trade-logger/releases/tag/beta).

## Desarrollo
    npm install
    npm run dev

## Privacidad
Este repositorio es público. Ningún dato personal se guarda aquí: todo vive en la carpeta local del usuario.
