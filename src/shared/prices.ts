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

// Datos básicos de un valor para su ficha en la pantalla de Valores. Importes en la divisa de la
// cotización (ya normalizada); `eurPrice` es el precio pasado a euros si cotiza en otra.
export interface SecurityDetails {
  symbol: string
  name: string
  exchange: string
  quoteType: string
  currency: string
  price: number | null
  eurPrice: number | null
  change: number | null // variación del día, en la divisa
  changePct: number | null // variación del día, en %
  high52: number | null
  low52: number | null
  marketCap: number | null // en la divisa de la cotización
  sector: string | null // acciones
  industry: string | null // acciones
  category: string | null // ETF y ETC: categoría de Yahoo
  marketTime: string | null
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
