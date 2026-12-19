import { ipcMain } from 'electron'
import { search } from './prices'
import { listPositions, moveSecurityToMarket, type PositionsResult } from './positions'
import { markPrimaryMarkets, readSettings } from './settings'
import { isValidIsin, positionOf } from '../shared/positions'

// Una sola vez (0.1.41): pasa cada valor con ISIN al ticker de su bolsa principal, la primera que da
// la búsqueda del ISIN (ver `primaryFirst`), para que posiciones y ficha usen la misma. Se salta las
// posiciones antiguas que no están en euros. Si Yahoo no responde, se vuelve a intentar en el
// siguiente arranque. Devuelve los datos si cambió algo.
export async function usePrimaryMarkets(): Promise<PositionsResult | null> {
  if (readSettings().primaryMarkets) return null
  const list = listPositions()
  if (!list.ok) return null
  let failed = false
  let changed = false
  for (const s of list.data.securities) {
    if (!s.isin || !isValidIsin(s.isin)) continue
    const position = positionOf(list.data, s.id)
    if (position && position.currency !== 'EUR') continue
    const r = await search(s.isin)
    if (!r.ok) {
      if (!r.error.startsWith('Yahoo no encuentra')) failed = true
      continue
    }
    const main = r.matches.find((m) => m.quoteType === 'EQUITY' || m.quoteType === 'ETF')
    if (main && main.symbol.toUpperCase() !== s.ticker) {
      if (moveSecurityToMarket(s.id, main.symbol.toUpperCase(), main.exchange)) changed = true
    }
  }
  if (!failed) markPrimaryMarkets()
  return changed ? listPositions() : null
}

export function registerMarketsIpc(): void {
  ipcMain.handle('securities:use-primary-markets', () => usePrimaryMarkets().catch((err) => {
    console.error('[markets]', err)
    return null
  }))
}
