import { app, ipcMain } from 'electron'
import { join } from 'node:path'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import YahooFinance from 'yahoo-finance2'
import { getPaths } from './workspace'
import type { PriceQuote, PricesState, RateResult, SearchResult, SecurityMatch } from '../shared/prices'
import type { HistoryPoint, HistoryResult } from '../shared/history'

// Precios aproximados (con unos 15 minutos de retraso) desde Yahoo Finance, y tipos de
// referencia del BCE. Todas las llamadas de red se hacen aquí, nunca desde la interfaz.

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] })
export const CACHE_FILE = 'prices-cache.json'

// Yahoo da algunas bolsas en subunidades (peniques en Londres, por ejemplo).
const SUBUNITS: Record<string, { currency: string; factor: number }> = {
  GBp: { currency: 'GBP', factor: 100 },
  GBX: { currency: 'GBP', factor: 100 },
  ZAc: { currency: 'ZAR', factor: 100 },
  ILA: { currency: 'ILS', factor: 100 }
}

function normalize(price: number, currency: string): { price: number; currency: string } {
  const sub = SUBUNITS[currency]
  return sub ? { price: price / sub.factor, currency: sub.currency } : { price, currency: currency.toUpperCase() }
}

function cacheFile(): string | null {
  const dir = getPaths().dataDir
  return dir ? join(dir, CACHE_FILE) : null
}

function readCache(): Record<string, PriceQuote> {
  const file = cacheFile()
  if (!file || !existsSync(file)) return {}
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Record<string, PriceQuote>
  } catch {
    return {}
  }
}

function writeCache(cache: Record<string, PriceQuote>): void {
  const file = cacheFile()
  if (!file) return
  writeFileSync(`${file}.tmp`, JSON.stringify(cache, null, 2), 'utf8')
  renameSync(`${file}.tmp`, file)
}

function toQuote(q: Record<string, unknown>): PriceQuote | null {
  const symbol = q['symbol']
  const raw = q['regularMarketPrice']
  const cur = q['currency']
  if (typeof symbol !== 'string' || typeof raw !== 'number' || typeof cur !== 'string') return null
  const { price, currency } = normalize(raw, cur)
  const time = q['regularMarketTime']
  return {
    symbol,
    name: String(q['longName'] ?? q['shortName'] ?? ''),
    exchange: String(q['fullExchangeName'] ?? q['exchange'] ?? ''),
    quoteType: String(q['quoteType'] ?? ''),
    currency,
    price,
    marketTime: time instanceof Date ? time.toISOString() : null,
    fetchedAt: new Date().toISOString()
  }
}

let lastError: string | null = null

// Cambio a euros de Yahoo (par «USDEUR=X»: euros por cada unidad de la divisa). Como el bróker
// muestra los valores ya convertidos, la app hace lo mismo con los que no cotizan en euros.
async function eurRates(currencies: string[]): Promise<Record<string, number>> {
  const wanted = [...new Set(currencies.filter((c) => /^[A-Z]{3}$/.test(c) && c !== 'EUR'))]
  const out: Record<string, number> = {}
  if (wanted.length === 0) return out
  try {
    const results = await yf.quote(wanted.map((c) => `${c}EUR=X`), { return: 'array' }, { validateResult: false })
    for (const r of results as unknown as Record<string, unknown>[]) {
      const symbol = String(r['symbol'] ?? '')
      const rate = r['regularMarketPrice']
      if (/^[A-Z]{3}EUR=X$/.test(symbol) && typeof rate === 'number' && rate > 0) out[symbol.slice(0, 3)] = rate
    }
  } catch (err) {
    console.error('[fx]', err)
  }
  return out
}

async function withEurPrices(quotes: PriceQuote[]): Promise<void> {
  const rates = await eurRates(quotes.map((q) => q.currency))
  for (const q of quotes) q.eurPrice = q.currency === 'EUR' ? q.price : rates[q.currency] ? q.price * rates[q.currency] : null
}

async function refresh(symbols: string[]): Promise<PricesState> {
  const cache = readCache()
  const wanted = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].slice(0, 200)
  if (wanted.length > 0) {
    try {
      const results = await yf.quote(wanted, { return: 'array' }, { validateResult: false })
      const fresh = (results as unknown as Record<string, unknown>[]).map(toQuote).filter((q): q is PriceQuote => q !== null)
      await withEurPrices(fresh)
      for (const q of fresh) cache[q.symbol.toUpperCase()] = q
      writeCache(cache)
      lastError = null
    } catch (err) {
      console.error('[prices]', err)
      lastError = 'No se pudieron actualizar los precios. Se muestran los últimos guardados.'
    }
  }
  return { quotes: cache, error: lastError }
}

// Comprueba un ticker antes de registrarlo: devuelve nombre, bolsa y divisa.
async function lookup(symbol: string): Promise<{ ok: true; quote: PriceQuote } | { ok: false; error: string }> {
  const s = typeof symbol === 'string' ? symbol.trim().toUpperCase() : ''
  if (!/^[A-Z0-9.\-=^]{1,20}$/.test(s)) return { ok: false, error: 'Ticker no válido.' }
  try {
    const result = (await yf.quote(s, {}, { validateResult: false })) as unknown as Record<string, unknown> | undefined
    const q = result ? toQuote(result) : null
    if (!q) return { ok: false, error: `No encuentro «${s}». Para bolsas fuera de EE. UU. usa el sufijo de Yahoo (por ejemplo, SAN.MC para Madrid), o busca por ISIN.` }
    await withEurPrices([q])
    const cache = readCache()
    cache[q.symbol.toUpperCase()] = q
    writeCache(cache)
    return { ok: true, quote: q }
  } catch (err) {
    console.error('[prices]', err)
    return { ok: false, error: 'No se pudo consultar el ticker. Revisa la conexión.' }
  }
}

// Busca valores por ISIN o por nombre. Devuelve acciones, ETFs y fondos, sin noticias.
async function search(query: string): Promise<SearchResult> {
  const q = typeof query === 'string' ? query.trim() : ''
  if (q.length < 2 || q.length > 40) return { ok: false, error: 'Escribe un ISIN o un nombre.' }
  try {
    const r = (await yf.search(q, { quotesCount: 12, newsCount: 0 }, { validateResult: false })) as unknown as {
      quotes?: Record<string, unknown>[]
    }
    const matches: SecurityMatch[] = (r?.quotes ?? [])
      .filter((x) => x['isYahooFinance'] !== false && typeof x['symbol'] === 'string')
      .filter((x) => ['EQUITY', 'ETF', 'MUTUALFUND'].includes(String(x['quoteType'] ?? '')))
      .map((x) => ({
        symbol: String(x['symbol']),
        name: String(x['longname'] ?? x['shortname'] ?? ''),
        exchange: String(x['exchDisp'] ?? x['exchange'] ?? ''),
        quoteType: String(x['quoteType'] ?? '')
      }))
    if (matches.length === 0) return { ok: false, error: `Yahoo no encuentra «${q}». Prueba con el nombre o escribe el ticker.` }
    return { ok: true, matches }
  } catch (err) {
    console.error('[search]', err)
    return { ok: false, error: 'No se pudo buscar. Revisa la conexión.' }
  }
}

// --- Histórico para el gráfico de evolución ---

// En memoria durante la sesión: se pide como mucho una vez por ticker, fecha de inicio y día.
const historyCache = new Map<string, HistoryResult>()

type ChartResult = { meta?: { currency?: string }; quotes?: { date: Date | string; close: number | null }[] }

async function chart(symbol: string, start: Date): Promise<ChartResult> {
  return (await yf.chart(symbol, { period1: start, interval: '1d', return: 'array' }, { validateResult: false })) as unknown as ChartResult
}

const closes = (r: ChartResult, factor = 1): HistoryPoint[] =>
  (r?.quotes ?? [])
    .filter((q) => typeof q.close === 'number' && Number.isFinite(q.close))
    .map((q) => ({ date: new Date(q.date).toISOString().slice(0, 10), close: (q.close as number) / factor }))

// Cierres diarios en la divisa pedida. Si el valor cotiza en otra y se piden euros, cada cierre se
// pasa a euros con el cambio de Yahoo de ese día (o del último día anterior con dato).
async function history(symbol: string, from: string, target = 'EUR'): Promise<HistoryResult> {
  const s = typeof symbol === 'string' ? symbol.trim().toUpperCase() : ''
  const want = typeof target === 'string' && /^[A-Z]{3}$/.test(target) ? target : 'EUR'
  if (!/^[A-Z0-9.\-=^]{1,20}$/.test(s) || typeof from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(from)) {
    return { ok: false, error: 'Datos no válidos.' }
  }
  const key = `${s}:${from}:${want}:${new Date().toISOString().slice(0, 10)}`
  const cached = historyCache.get(key)
  if (cached) return cached
  try {
    // Un par de días antes de la primera compra, para que la línea empiece en ella.
    const start = new Date(`${from}T00:00:00Z`)
    start.setUTCDate(start.getUTCDate() - 3)
    const r = await chart(s, start)
    const raw = r?.meta?.currency ?? ''
    const sub = SUBUNITS[raw]
    const currency = sub ? sub.currency : raw.toUpperCase()
    let points = closes(r, sub ? sub.factor : 1)
    if (points.length === 0) return { ok: false, error: 'Yahoo no tiene histórico para este valor.' }
    if (currency !== want) {
      if (want !== 'EUR' || !/^[A-Z]{3}$/.test(currency)) return { ok: true, currency, points }
      // El cambio se pide unos días antes, para tener dato también el primer día.
      const fxStart = new Date(start)
      fxStart.setUTCDate(fxStart.getUTCDate() - 7)
      const fx = closes(await chart(`${currency}EUR=X`, fxStart))
      if (fx.length === 0) return { ok: true, currency, points }
      let i = 0
      let rate: number | null = null
      points = points.flatMap((p) => {
        while (i < fx.length && fx[i].date <= p.date) rate = fx[i++].close
        return rate ? [{ date: p.date, close: p.close * rate }] : []
      })
    }
    const result: HistoryResult = { ok: true, currency: want, points }
    historyCache.set(key, result)
    return result
  } catch (err) {
    console.error('[history]', err)
    return { ok: false, error: 'No se pudo descargar el histórico. Revisa la conexión.' }
  }
}

// --- Tipos de referencia del BCE ---

const rateCache = new Map<string, RateResult>()

function shiftDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// Tipo de referencia del BCE (1 EUR = x divisa) del día indicado o, si ese día no hubo
// (fin de semana o festivo), del último publicado antes.
async function ecbRate(currency: string, date: string): Promise<RateResult> {
  const cur = typeof currency === 'string' ? currency.toUpperCase() : ''
  if (cur === 'EUR') return { ok: true, rate: 1, date }
  if (!/^[A-Z]{3}$/.test(cur) || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: 'Datos no válidos.' }
  }
  const key = `${cur}:${date}`
  const cached = rateCache.get(key)
  if (cached) return cached
  const url =
    `https://data-api.ecb.europa.eu/service/data/EXR/D.${cur}.EUR.SP00.A` +
    `?startPeriod=${shiftDays(date, -10)}&endPeriod=${date}&format=csvdata`
  try {
    const res = await fetch(url, { headers: { Accept: 'text/csv', 'User-Agent': `TradeLogger/${app.getVersion()}` } })
    if (res.status === 404) return { ok: false, error: `El BCE no publica tipo para ${cur}.` }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const lines = (await res.text()).trim().split(/\r?\n/)
    const header = lines[0].split(',')
    const iDate = header.indexOf('TIME_PERIOD')
    const iValue = header.indexOf('OBS_VALUE')
    const rows = lines
      .slice(1)
      .map((l) => l.split(','))
      .map((c) => ({ date: c[iDate], rate: Number(c[iValue]) }))
      .filter((r) => r.date <= date && Number.isFinite(r.rate) && r.rate > 0)
      .sort((a, b) => a.date.localeCompare(b.date))
    const last = rows.at(-1)
    if (!last) return { ok: false, error: 'El BCE aún no ha publicado el tipo para esa fecha.' }
    const result: RateResult = { ok: true, rate: last.rate, date: last.date }
    rateCache.set(key, result)
    return result
  } catch (err) {
    console.error('[ecb]', err)
    return { ok: false, error: 'No se pudo consultar el tipo del BCE. Puedes escribirlo a mano.' }
  }
}

export function registerPricesIpc(): void {
  ipcMain.handle('prices:get', () => ({ quotes: readCache(), error: lastError }) satisfies PricesState)
  ipcMain.handle('prices:refresh', (_e, symbols: unknown) => refresh(Array.isArray(symbols) ? symbols.filter((s): s is string => typeof s === 'string') : []))
  ipcMain.handle('prices:lookup', (_e, symbol: string) => lookup(symbol))
  ipcMain.handle('prices:history', (_e, symbol: string, from: string, target: string) => history(symbol, from, target))
  ipcMain.handle('prices:search', (_e, query: string) => search(query))
  ipcMain.handle('fx:ecb', (_e, currency: string, date: string) => ecbRate(currency, date))
}
