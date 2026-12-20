import { ipcMain } from 'electron'
import { quotes, search } from './prices'
import { isValidIsin, normalizeIsin } from '../shared/positions'
import { marketName, type PriceQuote } from '../shared/prices'
import {
  countryOfYahooSymbol, exchangeInfo,
  type PriceQuoteLite, type ResolvedListing, type ResolveResult
} from '../shared/markets'

// Fuente del precio de una cotización elegida en OpenFIGI: qué símbolo de Yahoo Finance le
// corresponde y con qué fiabilidad.
//
// Candidatos: los símbolos que da Yahoo al buscar el ISIN (son del mismo valor) y el de respaldo
// (ticker de OpenFIGI + sufijo de la bolsa). Se piden todos a Yahoo en una consulta y se comprueba
// cada uno: que sea de la misma bolsa (por su sufijo), que el nombre cuadre (si no viene de la
// búsqueda por ISIN) y que el precio sea reciente.
// - Exacta: un candidato de esa misma bolsa con precio reciente.
// - Aproximada: el de esa bolsa tiene un dato antiguo, o no existe pero hay otra bolsa del mismo
//   país con precio reciente (se usa esa y se dice).
// - Sin precio: nada de lo anterior; se ofrecen como alternativas las demás cotizaciones con precio.

const FRESH_DAYS = 7

const suffixOf = (symbol: string): string => /(\.[A-Z]{1,3})$/.exec(symbol.toUpperCase())?.[1] ?? ''

// Nombre de la bolsa de un símbolo de Yahoo: por su sufijo (tabla) o, en EE. UU., el que da Yahoo.
function marketOf(q: PriceQuote): string {
  const suffix = suffixOf(q.symbol)
  if (!suffix) return marketName(null, q.exchange) || 'EE. UU.'
  return EXCHANGE_BY_SUFFIX.get(suffix) || q.exchange
}

const EXCHANGE_BY_SUFFIX = new Map<string, string>()
for (const code of ['GY', 'GF', 'GS', 'GM', 'GD', 'GH', 'SQ', 'FP', 'NA', 'BB', 'PL', 'ID', 'IM', 'AV', 'LN', 'SE', 'SS', 'FH', 'DC', 'NO',
  'CT', 'JT', 'HK', 'AT', 'BS', 'MM', 'AR', 'CI', 'TT', 'KS', 'KQ', 'IS', 'IB', 'CG', 'CS', 'SP', 'SJ', 'IT', 'PW', 'NZ', 'GA', 'TI']) {
  const info = exchangeInfo(code)
  if (info && !EXCHANGE_BY_SUFFIX.has(info.suffix)) EXCHANGE_BY_SUFFIX.set(info.suffix, info.market)
}

const lite = (q: PriceQuote): PriceQuoteLite => ({
  symbol: q.symbol.toUpperCase(),
  name: q.name,
  market: marketOf(q),
  currency: q.currency,
  quoteCurrency: q.quoteCurrency ?? q.currency,
  price: q.price,
  eurPrice: q.currency === 'EUR' ? q.price : q.eurPrice ?? null,
  marketTime: q.marketTime
})

const isFresh = (q: PriceQuoteLite): boolean =>
  !!q.marketTime && Date.now() - new Date(q.marketTime).getTime() <= FRESH_DAYS * 86400000

const words = (name: string): string[] =>
  name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length >= 3)

// El nombre de Yahoo cuadra con el de OpenFIGI si comparten la primera palabra significativa
// (o sus cuatro primeras letras: «TAIWAN SEMICONDUCTOR MANUFAC» y «Taiwan Semiconductor…»).
function sameName(a: string, b: string): boolean {
  const x = words(a)[0]
  const y = words(b)[0]
  return !!x && !!y && x.slice(0, 4) === y.slice(0, 4)
}

const dateText = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'fecha desconocida'

// Símbolos de Yahoo de un ISIN, guardados 10 minutos en memoria.
const isinCache = new Map<string, { at: number; symbols: string[] }>()
async function yahooSymbolsOf(isin: string): Promise<string[]> {
  const hit = isinCache.get(isin)
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.symbols
  const r = await search(isin)
  const symbols = r.ok ? r.matches.map((m) => m.symbol.toUpperCase()) : []
  isinCache.set(isin, { at: Date.now(), symbols })
  return symbols
}

export interface ResolveInput {
  isin: string
  name: string // nombre del valor según OpenFIGI
  exchCode: string
  market: string
  fallbackSymbol: string | null
  siblings: string[] // símbolos de respaldo de las otras bolsas del mismo país
}

export async function resolveListing(raw: unknown): Promise<ResolveResult> {
  const input = raw as Partial<ResolveInput> | null
  const isin = normalizeIsin(String(input?.isin ?? ''))
  if (!isValidIsin(isin) || typeof input?.exchCode !== 'string') return { ok: false, error: 'Datos no válidos.' }
  const name = String(input.name ?? '')
  const market = String(input.market ?? input.exchCode)
  const info = exchangeInfo(input.exchCode)
  const fallback = typeof input.fallbackSymbol === 'string' ? input.fallbackSymbol.toUpperCase() : null
  const siblings = Array.isArray(input.siblings) ? input.siblings.filter((s): s is string => typeof s === 'string').map((s) => s.toUpperCase()) : []

  const fromIsin = await yahooSymbolsOf(isin)
  // De esa misma bolsa: mismo sufijo de Yahoo.
  const direct = info ? [...new Set([...(fallback ? [fallback] : []), ...fromIsin.filter((s) => suffixOf(s) === info.suffix)])] : []
  const sameCountry = info ? [...new Set([...fromIsin, ...siblings].filter((s) => countryOfYahooSymbol(s) === info.country && !direct.includes(s)))] : []
  const all = [...new Set([...direct, ...sameCountry, ...fromIsin])]
  if (all.length === 0) return { ok: true, resolved: { status: 'none', quote: null, note: null, alternatives: [] } }

  const r = await quotes(all)
  if (!r.ok) return { ok: false, error: r.error }
  const found = new Map(r.quotes.map((q) => [q.symbol.toUpperCase(), lite(q)]))
  // Un candidato que no viene de la búsqueda por ISIN tiene que tener un nombre que cuadre.
  const trusted = (q: PriceQuoteLite): boolean => fromIsin.includes(q.symbol) || sameName(q.name, name)
  const pick = (list: string[]): PriceQuoteLite[] => list.map((s) => found.get(s)).filter((q): q is PriceQuoteLite => !!q && trusted(q))

  const directQ = pick(direct)
  const countryQ = pick(sameCountry)
  const exact = directQ.find(isFresh)
  const alternatives = (exclude: string | null): PriceQuoteLite[] =>
    [...directQ, ...countryQ].filter((q) => q.symbol !== exclude && isFresh(q))

  let resolved: ResolvedListing
  if (exact) {
    resolved = { status: 'exact', quote: exact, note: null, alternatives: alternatives(exact.symbol) }
  } else {
    const fresh = countryQ.find(isFresh)
    const stale = directQ[0]
    if (fresh) {
      resolved = {
        status: 'approx',
        quote: fresh,
        note: stale
          ? `El último precio de ${market} en Yahoo es del ${dateText(stale.marketTime)}: se usa el de ${fresh.market}.`
          : `Yahoo no tiene precio de ${market}: se usa el de ${fresh.market}, del mismo país.`,
        alternatives: [...alternatives(fresh.symbol), ...(stale ? [stale] : [])]
      }
    } else if (stale) {
      resolved = { status: 'approx', quote: stale, note: `El último precio de ${market} en Yahoo es del ${dateText(stale.marketTime)}.`, alternatives: [] }
    } else {
      // Ninguna del país: se ofrecen las demás cotizaciones del ISIN con precio reciente.
      const others = pick(fromIsin).filter(isFresh)
      resolved = { status: 'none', quote: null, note: `Yahoo no tiene precio de ${market}.`, alternatives: others }
    }
  }
  return { ok: true, resolved }
}

export function registerPriceSourceIpc(): void {
  ipcMain.handle('securities:resolve-listing', (_e, input: unknown) => resolveListing(input))
}
