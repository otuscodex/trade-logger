export interface PriceQuote {
  symbol: string
  name: string
  exchange: string
  quoteType: string
  currency: string // ya normalizada (GBp → GBP, etc.)
  price: number
  eurPrice?: number | null // el precio pasado a euros con el cambio de Yahoo, si la cotización no es en euros
  changePct?: number | null // variación del día en %, desde la 0.1.36
  marketTime: string | null // hora de la cotización
  fetchedAt: string // cuándo la descargó la app
}

export interface PricesState {
  quotes: Record<string, PriceQuote> // por símbolo en mayúsculas
  error: string | null
}

export type RateResult = { ok: true; rate: number; date: string } | { ok: false; error: string }

export type LookupResult = { ok: true; quote: PriceQuote } | { ok: false; error: string }

// Un valor encontrado al buscar por ISIN o por nombre.
export interface SecurityMatch {
  symbol: string
  name: string
  exchange: string
  quoteType: string
}

export type SearchResult = { ok: true; matches: SecurityMatch[] } | { ok: false; error: string }

// Datos básicos de un valor para su ficha en la pantalla de Valores, tomados de su bolsa principal
// (la de origen: Nasdaq para Tesla), no de la que se usa para el precio de la posición. Importes en la
// divisa de la cotización (ya normalizada); `eurPrice` y `eurChange` pasados a euros.
export interface SecurityDetails {
  symbol: string // ticker en la bolsa principal
  name: string
  market: string // nombre legible de la bolsa principal: «Nasdaq», «NYSE», «Xetra»…
  quoteType: string
  currency: string
  price: number | null
  eurPrice: number | null
  change: number | null // variación del día, en la divisa
  eurChange: number | null // variación del día, en euros
  changePct: number | null // variación del día, en %
  marketTime: string | null
}

// Nombre legible de una bolsa a partir del código de Yahoo (`exchange`) o de su nombre largo:
// «NasdaqGS», «NasdaqGM» y «NasdaqCM» son todas «Nasdaq».
const MARKETS: Record<string, string> = {
  NMS: 'Nasdaq', NGM: 'Nasdaq', NCM: 'Nasdaq', NAS: 'Nasdaq',
  NYQ: 'NYSE', ASE: 'NYSE American', PCX: 'NYSE Arca', BTS: 'Cboe',
  GER: 'Xetra', FRA: 'Frankfurt', TLO: 'Tradegate', STU: 'Stuttgart', MUN: 'Múnich', BER: 'Berlín',
  DUS: 'Düsseldorf', HAM: 'Hamburgo', MCE: 'Bolsa de Madrid', PAR: 'Euronext París',
  AMS: 'Euronext Ámsterdam', BRU: 'Euronext Bruselas', LIS: 'Euronext Lisboa', MIL: 'Borsa Italiana',
  LSE: 'Bolsa de Londres', IOB: 'Bolsa de Londres', EBS: 'SIX Suiza', VTX: 'SIX Suiza',
  STO: 'Nasdaq Estocolmo', HEL: 'Nasdaq Helsinki', CPH: 'Nasdaq Copenhague', OSL: 'Bolsa de Oslo',
  VIE: 'Bolsa de Viena', ISE: 'Euronext Dublín', TOR: 'Bolsa de Toronto', JPX: 'Bolsa de Tokio',
  HKG: 'Bolsa de Hong Kong', ASX: 'Bolsa de Australia'
}

export function marketName(code: string | null | undefined, fullName?: string | null): string {
  const c = (code ?? '').toUpperCase()
  if (MARKETS[c]) return MARKETS[c]
  const f = (fullName ?? '').trim()
  if (/^nasdaq/i.test(f)) return 'Nasdaq'
  if (/^nyse/i.test(f)) return f.replace(/^nyse/i, 'NYSE')
  return f || c
}

export type DetailsResult = { ok: true; details: SecurityDetails } | { ok: false; error: string }

// Búsqueda de un valor por nombre: candidatos de Yahoo agrupados por ISIN. El ISIN lo propone Claude
// y la app lo da por bueno (verified) solo si al buscarlo en Yahoo vuelve al mismo valor.
export interface SecurityListing {
  symbol: string
  exchange: string
}

export interface SecurityOption {
  isin: string | null // null: sin ISIN (o sin comprobar), hay que escribirlo
  verified: boolean
  name: string
  quoteType: string
  listings: SecurityListing[] // la recomendada primero (bolsas en euros antes)
}

export type NameSearchResult =
  | { ok: true; options: SecurityOption[]; note: string | null }
  | { ok: false; error: string }
