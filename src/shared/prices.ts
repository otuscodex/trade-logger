export interface PriceQuote {
  symbol: string
  name: string
  exchange: string
  quoteType: string
  currency: string // ya normalizada (GBp → GBP, etc.)
  price: number
  eurPrice?: number | null // el precio pasado a euros con el cambio de Yahoo, si la cotización no es en euros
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
