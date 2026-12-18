// Configuración de electron-builder para la edición Beta. Parte de la normal (package.json)
// y cambia lo necesario para instalarse junto a ella sin tocar nada suyo.
const base = require('./package.json').build

module.exports = {
  ...base,
  appId: 'com.otuscodex.tradelogger.beta',
  productName: 'Trade Logger Beta',
  // «name» decide la carpeta de instalación (%LOCALAPPDATA%\Programs\<name>) y la caché del
  // actualizador. Tiene que ser distinto del de la app normal, o la Beta se instala encima de ella.
  extraMetadata: { name: 'trade-logger-beta', productName: 'Trade Logger Beta' },
  win: { ...base.win, artifactName: 'TradeLoggerBeta-Setup-${version}.${ext}', icon: 'build/icon-beta.png' },
  // beta-installer.nsh mueve a su carpeta propia las Betas instaladas antes en la carpeta compartida.
  nsis: { ...base.nsis, shortcutName: 'Trade Logger Beta', include: 'build/beta-installer.nsh' },
  // La Beta se actualiza desde una única release «beta» (prerelease) que se reemplaza en cada
  // compilación. La app normal no la ve: solo mira la última release estable.
  publish: [
    {
      provider: 'generic',
      url: 'https://github.com/otuscodex/trade-logger/releases/download/beta',
      channel: 'beta'
    }
  ]
}
