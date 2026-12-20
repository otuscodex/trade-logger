import type { SecurityKind } from './positions'

// Identificación de valores con OpenFIGI (Bloomberg) y paso de cada bolsa al símbolo de Yahoo
// Finance, que es de donde sale el precio.
//
// OpenFIGI organiza cada valor en tres niveles:
// - el FIGI de clase de acción (`shareClassFIGI`), único para el valor en todo el mundo;
// - el FIGI compuesto (`compositeFIGI`), que agrupa las cotizaciones de un país;
// - el FIGI de cada cotización (`figi`), con su ticker y su código de bolsa (`exchCode`: GY, LN…).
// OpenFIGI no da nombres de país ni de bolsa, ni precios: eso sale de la tabla de abajo y de Yahoo.

// Una fila de OpenFIGI (respuesta de /v3/mapping o /v3/search).
export interface FigiRow {
  figi: string
  name: string | null
  ticker: string | null
  exchCode: string | null
  compositeFIGI: string | null
  shareClassFIGI: string | null
  securityType: string | null
  securityType2: string | null
  marketSector: string | null
}

interface ExchangeInfo {
  country: string // código ISO del país
  market: string // nombre legible de la bolsa
  suffix: string // sufijo del símbolo de Yahoo
}

// Bolsas que la app ofrece, por código de bolsa de OpenFIGI. Dentro de cada país, la primera es la
// principal (la que se propone). Las que no están (plataformas paneuropeas como Cboe, Turquoise o
// Equiduct, y bolsas sin precio en Yahoo) no se muestran.
const EXCHANGES: [string, ExchangeInfo][] = [
  ['GY', { country: 'DE', market: 'Xetra', suffix: '.DE' }],
  ['GR', { country: 'DE', market: 'Xetra', suffix: '.DE' }], // compuesto de Alemania: Yahoo lo da en Xetra
  ['GF', { country: 'DE', market: 'Frankfurt', suffix: '.F' }],
  ['GS', { country: 'DE', market: 'Stuttgart', suffix: '.SG' }],
  ['GM', { country: 'DE', market: 'Múnich', suffix: '.MU' }],
  ['GD', { country: 'DE', market: 'Düsseldorf', suffix: '.DU' }],
  ['GH', { country: 'DE', market: 'Hamburgo', suffix: '.HM' }],
  ['SQ', { country: 'ES', market: 'Bolsa de Madrid', suffix: '.MC' }],
  ['SM', { country: 'ES', market: 'Bolsa de Madrid', suffix: '.MC' }],
  ['FP', { country: 'FR', market: 'Euronext París', suffix: '.PA' }],
  ['NA', { country: 'NL', market: 'Euronext Ámsterdam', suffix: '.AS' }],
  ['BB', { country: 'BE', market: 'Euronext Bruselas', suffix: '.BR' }],
  ['PL', { country: 'PT', market: 'Euronext Lisboa', suffix: '.LS' }],
  ['ID', { country: 'IE', market: 'Euronext Dublín', suffix: '.IR' }],
  ['IM', { country: 'IT', market: 'Borsa Italiana', suffix: '.MI' }],
  ['AV', { country: 'AT', market: 'Bolsa de Viena', suffix: '.VI' }],
  ['LN', { country: 'GB', market: 'Bolsa de Londres', suffix: '.L' }],
  ['SE', { country: 'CH', market: 'SIX Suiza', suffix: '.SW' }],
  ['SW', { country: 'CH', market: 'SIX Suiza', suffix: '.SW' }],
  ['VX', { country: 'CH', market: 'SIX Suiza', suffix: '.SW' }],
  ['SS', { country: 'SE', market: 'Nasdaq Estocolmo', suffix: '.ST' }],
  ['FH', { country: 'FI', market: 'Nasdaq Helsinki', suffix: '.HE' }],
  ['DC', { country: 'DK', market: 'Nasdaq Copenhague', suffix: '.CO' }],
  ['NO', { country: 'NO', market: 'Bolsa de Oslo', suffix: '.OL' }],
  ['UW', { country: 'US', market: 'Nasdaq', suffix: '' }],
  ['UQ', { country: 'US', market: 'Nasdaq', suffix: '' }],
  ['UR', { country: 'US', market: 'Nasdaq', suffix: '' }],
  ['UN', { country: 'US', market: 'NYSE', suffix: '' }],
  ['UA', { country: 'US', market: 'NYSE American', suffix: '' }],
  ['UP', { country: 'US', market: 'NYSE Arca', suffix: '' }],
  ['UF', { country: 'US', market: 'Cboe', suffix: '' }],
  ['US', { country: 'US', market: 'EE. UU.', suffix: '' }], // compuesto de EE. UU.
  ['UV', { country: 'US', market: 'OTC', suffix: '' }],
  ['CT', { country: 'CA', market: 'Bolsa de Toronto', suffix: '.TO' }],
  ['CN', { country: 'CA', market: 'Bolsa de Toronto', suffix: '.TO' }],
  ['JT', { country: 'JP', market: 'Bolsa de Tokio', suffix: '.T' }],
  ['JP', { country: 'JP', market: 'Bolsa de Tokio', suffix: '.T' }],
  ['HK', { country: 'HK', market: 'Bolsa de Hong Kong', suffix: '.HK' }],
  ['AT', { country: 'AU', market: 'Bolsa de Australia', suffix: '.AX' }],
  ['AU', { country: 'AU', market: 'Bolsa de Australia', suffix: '.AX' }]
]
const EXCHANGE = new Map(EXCHANGES)
const RANK = new Map(EXCHANGES.map(([code], i) => [code, i]))

export const COUNTRY_NAME: Record<string, string> = {
  DE: 'Alemania', ES: 'España', FR: 'Francia', NL: 'Países Bajos', BE: 'Bélgica', PT: 'Portugal',
  IE: 'Irlanda', IT: 'Italia', AT: 'Austria', GB: 'Reino Unido', CH: 'Suiza', SE: 'Suecia',
  FI: 'Finlandia', DK: 'Dinamarca', NO: 'Noruega', US: 'EE. UU.', CA: 'Canadá', JP: 'Japón',
  HK: 'Hong Kong', AU: 'Australia'
}

// País que se propone si el del ISIN no tiene bolsa (ETF y ETC irlandeses o luxemburgueses, por
// ejemplo): primero las bolsas en euros.
const FALLBACK_COUNTRIES = ['DE', 'NL', 'FR', 'IT', 'ES', 'GB', 'CH', 'US']

export function exchangeInfo(exchCode: string | null | undefined): ExchangeInfo | null {
  return EXCHANGE.get((exchCode ?? '').toUpperCase()) ?? null
}

// Símbolo de Yahoo de una cotización: ticker de OpenFIGI + sufijo de la bolsa. Las clases de
// acción («BRK/B») llevan guion en Yahoo («BRK-B»); en Hong Kong, el ticker va con 4 cifras.
export function yahooSymbol(exchCode: string, ticker: string): string | null {
  const info = exchangeInfo(exchCode)
  if (!info) return null
  let t = ticker.trim().toUpperCase().replace(/\/$/, '').replace(/[/ ]/g, '-')
  if (info.country === 'HK' && /^\d+$/.test(t)) t = t.padStart(4, '0')
  if (!/^[A-Z0-9.\-]{1,15}$/.test(t)) return null
  return `${t}${info.suffix}`
}

// Una cotización del valor que la app puede seguir.
export interface FigiListing {
  figi: string // FIGI de esa cotización
  exchCode: string // código de bolsa de OpenFIGI
  market: string // nombre legible de la bolsa
  ticker: string // ticker en esa bolsa, tal como lo da OpenFIGI
  symbol: string // símbolo de Yahoo Finance para el precio
}

export interface FigiCountry {
  country: string // código ISO
  name: string
  listings: FigiListing[] // la principal primero
}

// Un valor encontrado: identificado por su FIGI de clase de acción, con su ISIN comprobado.
export interface FigiSecurity {
  figi: string // FIGI de clase de acción
  isin: string
  name: string
  securityType: string // tal como lo da OpenFIGI: «Common Stock», «ADR», «ETP»…
  typeLabel: string // «Acción», «ADR», «ETF o ETC»…
  kind: SecurityKind | null
  countries: FigiCountry[] // el que se propone primero
}

export type FigiSearchResult =
  | { ok: true; options: FigiSecurity[] }
  | { ok: false; error: string }

// Solo acciones (también preferentes y certificados de depósito como los ADR) y productos cotizados
// (ETF y ETC). Fuera quedan futuros, opciones, warrants y fondos no cotizados.
export function isTradable(r: FigiRow): boolean {
  if (r.securityType === 'ETP') return true
  return ['Common Stock', 'Depositary Receipt', 'Preference'].includes(r.securityType2 ?? '')
}

export function typeLabel(securityType: string): string {
  if (securityType === 'ETP') return 'ETF o ETC'
  if (securityType === 'Common Stock') return 'Acción'
  if (securityType === 'Preference') return 'Acción preferente'
  return securityType // ADR, GDR, CEDEAR, BDR…
}

export function kindOf(securityType: string, name: string): SecurityKind | null {
  if (securityType === 'ETP') return /\b(ETC|ETN)\b/i.test(name) ? 'etc' : 'etf'
  return securityType ? 'stock' : null
}

// Las cotizaciones de un valor, por país y con la bolsa principal primero. Se quitan las que la
// app no sabe pasar a Yahoo y las repetidas (mismo símbolo de Yahoo). El país del ISIN va primero;
// si no tiene bolsa, el primero de `FALLBACK_COUNTRIES` que la tenga.
export function countriesOf(isin: string, rows: FigiRow[]): FigiCountry[] {
  const byCountry = new Map<string, FigiListing[]>()
  const sorted = rows
    .filter((r) => r.exchCode && r.ticker && EXCHANGE.has(r.exchCode))
    .sort((a, b) => RANK.get(a.exchCode!)! - RANK.get(b.exchCode!)!)
  for (const r of sorted) {
    const info = EXCHANGE.get(r.exchCode!)!
    const symbol = yahooSymbol(r.exchCode!, r.ticker!)
    if (!symbol) continue
    const list = byCountry.get(info.country) ?? []
    if (list.some((l) => l.symbol === symbol)) continue
    list.push({ figi: r.figi, exchCode: r.exchCode!, market: info.market, ticker: r.ticker!, symbol })
    byCountry.set(info.country, list)
  }
  const home = isin.slice(0, 2).toUpperCase()
  const order = [home, ...FALLBACK_COUNTRIES]
  const rank = (c: string): number => {
    const i = order.indexOf(c)
    return i === -1 ? order.length : i
  }
  return [...byCountry.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || (COUNTRY_NAME[a] ?? a).localeCompare(COUNTRY_NAME[b] ?? b, 'es'))
    .map(([country, listings]) => ({ country, name: COUNTRY_NAME[country] ?? country, listings }))
}

// Agrupa filas por valor (FIGI de clase de acción), de más a menos cotizaciones.
export function groupByShareClass(rows: FigiRow[]): { figi: string; rows: FigiRow[] }[] {
  const groups = new Map<string, FigiRow[]>()
  for (const r of rows) {
    if (!r.shareClassFIGI || !isTradable(r)) continue
    groups.set(r.shareClassFIGI, [...(groups.get(r.shareClassFIGI) ?? []), r])
  }
  return [...groups.entries()].map(([figi, rs]) => ({ figi, rows: rs })).sort((a, b) => b.rows.length - a.rows.length)
}

// Nombre de OpenFIGI («TESLA INC») un poco más legible: «Tesla Inc». Se usa solo si Yahoo no da otro.
export function prettyName(name: string): string {
  if (name !== name.toUpperCase()) return name
  return name.toLowerCase().replace(/(^|[\s\-/(&.])([a-zà-ÿ])/g, (_m, p: string, c: string) => p + c.toUpperCase())
    .replace(/\b(Etf|Etc|Etn|Msci|Ucits|Usd|Eur|Adr|Plc|Ag|Sa|Nv|Se)\b/g, (w) => w.toUpperCase())
}

// Proveedores de precio. Hoy solo Yahoo Finance; el símbolo es el `ticker` del valor.
export type PriceProvider = 'yahoo'
export const PRICE_PROVIDER_LABEL: Record<PriceProvider, string> = { yahoo: 'Yahoo Finance' }
