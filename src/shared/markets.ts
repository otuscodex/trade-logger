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

// Bolsas conocidas, por código de bolsa de OpenFIGI (Bloomberg): país, nombre y sufijo de Yahoo.
// Solo es ayuda: dice el país y el nombre de la bolsa, ordena (dentro de cada país, la primera es la
// principal, la que se propone) y da un símbolo de Yahoo de respaldo. Las bolsas que no están
// (plataformas paneuropeas como Cboe Europe, Turquoise o Equiduct, por ejemplo) se muestran igual,
// con su código, en «Otras bolsas».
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
  ['AU', { country: 'AU', market: 'Bolsa de Australia', suffix: '.AX' }],
  ['BS', { country: 'BR', market: 'B3 São Paulo', suffix: '.SA' }],
  ['BZ', { country: 'BR', market: 'B3 São Paulo', suffix: '.SA' }],
  ['BN', { country: 'BR', market: 'B3 São Paulo', suffix: '.SA' }],
  ['MM', { country: 'MX', market: 'Bolsa Mexicana', suffix: '.MX' }],
  ['MF', { country: 'MX', market: 'Bolsa Mexicana', suffix: '.MX' }],
  ['AR', { country: 'AR', market: 'BYMA Buenos Aires', suffix: '.BA' }],
  ['CI', { country: 'CL', market: 'Bolsa de Santiago', suffix: '.SN' }],
  ['TT', { country: 'TW', market: 'Bolsa de Taiwán', suffix: '.TW' }],
  ['KS', { country: 'KR', market: 'Bolsa de Corea', suffix: '.KS' }],
  ['KQ', { country: 'KR', market: 'KOSDAQ', suffix: '.KQ' }],
  ['IS', { country: 'IN', market: 'NSE India', suffix: '.NS' }],
  ['IN', { country: 'IN', market: 'NSE India', suffix: '.NS' }],
  ['IB', { country: 'IN', market: 'BSE India', suffix: '.BO' }],
  ['CG', { country: 'CN', market: 'Bolsa de Shanghái', suffix: '.SS' }],
  ['CS', { country: 'CN', market: 'Bolsa de Shenzhen', suffix: '.SZ' }],
  ['SP', { country: 'SG', market: 'Bolsa de Singapur', suffix: '.SI' }],
  ['SJ', { country: 'ZA', market: 'Bolsa de Johannesburgo', suffix: '.JO' }],
  ['IT', { country: 'IL', market: 'Bolsa de Tel Aviv', suffix: '.TA' }],
  ['PW', { country: 'PL', market: 'Bolsa de Varsovia', suffix: '.WA' }],
  ['NZ', { country: 'NZ', market: 'Bolsa de Nueva Zelanda', suffix: '.NZ' }],
  ['GA', { country: 'GR', market: 'Bolsa de Atenas', suffix: '.AT' }],
  ['TI', { country: 'TR', market: 'Borsa Istanbul', suffix: '.IS' }]
]
const EXCHANGE = new Map(EXCHANGES)
const RANK = new Map(EXCHANGES.map(([code], i) => [code, i]))

export const COUNTRY_NAME: Record<string, string> = {
  DE: 'Alemania', ES: 'España', FR: 'Francia', NL: 'Países Bajos', BE: 'Bélgica', PT: 'Portugal',
  IE: 'Irlanda', IT: 'Italia', AT: 'Austria', GB: 'Reino Unido', CH: 'Suiza', SE: 'Suecia',
  FI: 'Finlandia', DK: 'Dinamarca', NO: 'Noruega', US: 'EE. UU.', CA: 'Canadá', JP: 'Japón',
  HK: 'Hong Kong', AU: 'Australia', BR: 'Brasil', MX: 'México', AR: 'Argentina', CL: 'Chile',
  TW: 'Taiwán', KR: 'Corea del Sur', IN: 'India', CN: 'China', SG: 'Singapur', ZA: 'Sudáfrica',
  IL: 'Israel', PL: 'Polonia', NZ: 'Nueva Zelanda', GR: 'Grecia', TR: 'Turquía'
}

// País de las bolsas que no están en la tabla: se muestran igual, con su código.
export const UNKNOWN_COUNTRY = 'XX'

// País que se propone si el del ISIN no tiene bolsa (ETF y ETC irlandeses o luxemburgueses, por
// ejemplo): primero las bolsas en euros.
const FALLBACK_COUNTRIES = ['DE', 'NL', 'FR', 'IT', 'ES', 'GB', 'CH', 'US']

export function exchangeInfo(exchCode: string | null | undefined): ExchangeInfo | null {
  return EXCHANGE.get((exchCode ?? '').toUpperCase()) ?? null
}

// OpenFIGI a veces da el código con su descripción («TT (Taiwan Stock Exchange)»): se separan.
export function cleanExchCode(raw: string | null | undefined): { code: string; description: string | null } | null {
  const m = /^\s*([A-Za-z0-9]{1,4})\s*(?:\((.*)\))?\s*$/.exec(raw ?? '')
  return m ? { code: m[1].toUpperCase(), description: m[2]?.trim() || null } : null
}

// Países que tienen alguna bolsa en la tabla, por sufijo de Yahoo (para saber de qué país es un
// símbolo de Yahoo: «.DE» → Alemania; sin sufijo → EE. UU.).
export function countryOfYahooSymbol(symbol: string): string | null {
  const m = /(\.[A-Z]{1,3})$/.exec(symbol.toUpperCase())
  const suffix = m ? m[1] : ''
  if (suffix && !EXCHANGES.some(([, i]) => i.suffix === suffix)) return null
  return EXCHANGES.find(([, i]) => i.suffix === suffix)?.[1].country ?? null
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

// Una cotización del valor según OpenFIGI.
export interface FigiListing {
  figi: string // FIGI de esa cotización
  exchCode: string // código de bolsa de OpenFIGI (Bloomberg), ya limpio
  market: string // nombre de la bolsa: el de la tabla, la descripción de OpenFIGI o el código
  ticker: string // ticker en esa bolsa, tal como lo da OpenFIGI
  fallbackSymbol: string | null // símbolo de Yahoo de respaldo (ticker + sufijo de la tabla)
}

export interface FigiCountry {
  country: string // código ISO, o UNKNOWN_COUNTRY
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

// Las cotizaciones de un valor, por país y con la bolsa principal primero. Se muestran todas las
// que da OpenFIGI (sin repetir código de bolsa y ticker); las de bolsas que no están en la tabla van
// al final, en «Otras bolsas». Primero el país del ISIN; si no tiene bolsa, el primero de
// `FALLBACK_COUNTRIES` que la tenga.
export function countriesOf(isin: string, rows: FigiRow[]): FigiCountry[] {
  const byCountry = new Map<string, FigiListing[]>()
  const rank = (code: string): number => RANK.get(code) ?? EXCHANGES.length
  const listings = rows
    .map((r) => ({ r, ex: cleanExchCode(r.exchCode) }))
    .filter((x): x is { r: FigiRow; ex: { code: string; description: string | null } } => x.ex !== null && !!x.r.ticker)
    .sort((a, b) => rank(a.ex.code) - rank(b.ex.code) || a.ex.code.localeCompare(b.ex.code))
  for (const { r, ex } of listings) {
    const info = EXCHANGE.get(ex.code)
    const country = info?.country ?? UNKNOWN_COUNTRY
    const list = byCountry.get(country) ?? []
    if (list.some((l) => l.exchCode === ex.code && l.ticker === r.ticker)) continue
    list.push({
      figi: r.figi,
      exchCode: ex.code,
      market: info?.market ?? ex.description ?? ex.code,
      ticker: r.ticker!,
      fallbackSymbol: yahooSymbol(ex.code, r.ticker!)
    })
    byCountry.set(country, list)
  }
  const home = isin.slice(0, 2).toUpperCase()
  const order = [home, ...FALLBACK_COUNTRIES]
  const countryRank = (c: string): number => {
    if (c === UNKNOWN_COUNTRY) return order.length + 1
    const i = order.indexOf(c)
    return i === -1 ? order.length : i
  }
  return [...byCountry.entries()]
    .sort(([a], [b]) => countryRank(a) - countryRank(b) || (COUNTRY_NAME[a] ?? a).localeCompare(COUNTRY_NAME[b] ?? b, 'es'))
    .map(([country, list]) => ({ country, name: country === UNKNOWN_COUNTRY ? 'Otras bolsas' : COUNTRY_NAME[country] ?? country, listings: list }))
}

// Cómo de fiable es la fuente del precio de una cotización:
// - exact: Yahoo tiene esa misma cotización (misma bolsa) con precio reciente;
// - approx: el precio sale de otra cotización (otra bolsa del país, o con dato antiguo);
// - none: no hay precio;
// - manual: el usuario escribió el símbolo a mano.
export type PriceStatus = 'exact' | 'approx' | 'none' | 'manual'

export interface PriceQuoteLite {
  symbol: string
  name: string
  market: string // nombre legible de la bolsa según Yahoo
  currency: string // normalizada (GBP)
  quoteCurrency: string // tal como la da Yahoo (GBp)
  price: number
  eurPrice: number | null
  marketTime: string | null
}

export interface ResolvedListing {
  status: Exclude<PriceStatus, 'manual'>
  quote: PriceQuoteLite | null // la fuente propuesta
  note: string | null // por qué es aproximada
  alternatives: PriceQuoteLite[] // otras fuentes de precio del mismo país, con precio reciente
}

export type ResolveResult = { ok: true; resolved: ResolvedListing } | { ok: false; error: string }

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
