// Configuración de electron-builder para la edición Beta. Parte de la normal (package.json)
// y cambia lo necesario para instalarse junto a ella sin tocar nada suyo.
const base = require('./package.json').build

module.exports = {
  ...base,
  appId: 'com.otuscodex.tradelogger.beta',
  productName: 'Trade Logger Beta',
  extraMetadata: { productName: 'Trade Logger Beta' },
  win: { ...base.win, artifactName: 'TradeLoggerBeta-Setup-${version}.${ext}', icon: 'build/icon-beta.png' },
  nsis: { ...base.nsis, shortcutName: 'Trade Logger Beta' },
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
