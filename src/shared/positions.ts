// Modelo de datos. Lo comparten el proceso principal y la interfaz.
//
// - Posición: todo lo que se tiene de un valor (ticker + bolsa), en la divisa de su cotización.
// - Lote: cada compra. Solo acciones enteras. Un lote se vende siempre completo.
// - Venta: vende uno o varios lotes completos, siempre los más antiguos primero (FIFO),
//   como pide el criterio fiscal español.
// - Historial: registro de todo lo que ha pasado (compras, ventas, correcciones y borrados).

export interface Lot {
  id: string
  date: string // AAAA-MM-DD
  quantity: number // acciones enteras
  price: number // precio por acción, en la divisa de la posición
  fee: number // comisión pagada en la compra
  expectedSellFee: number // comisión que se prevé pagar al vender, para estimar el rendimiento
  eurRate: number | null // tipo de referencia del BCE del día: 1 EUR = eurRate unidades de la divisa (1 si es EUR)
  saleId?: string // si está vendido, la venta que lo cerró
}

export interface Sale {
  id: string
  date: string
  price: number // precio por acción
  fee: number // comisión real de la venta (de toda la orden)
  eurRate: number | null // tipo de referencia del BCE del día de la venta
  lotIds: string[] // lotes vendidos, del más antiguo al más nuevo
}

export interface Position {
  id: string
  ticker: string
  exchange: string
  name: string
  currency: string
  lots: Lot[]
  sales: Sale[]
  createdAt: string
}

export type HistoryKind = 'buy' | 'sell' | 'edit-lot' | 'delete-lot' | 'undo-sale'

export interface HistoryEntry {
  id: string
  at: string // fecha y hora ISO en que se registró
  kind: HistoryKind
  positionId: string
  ticker: string
  currency: string
  summary: string
}

export interface PositionsFile {
  schemaVersion: 1
  positions: Position[]
  history: HistoryEntry[]
}

export interface BuyInput {
  ticker: string
  exchange: string
  name: string
  currency: string
  date: string
  quantity: number
  price: number
  fee: number
  expectedSellFee: number
  eurRate: number | null
}

export interface SellInput {
  positionId: string
  lots: number // cuántos lotes (los más antiguos)
  date: string
  price: number
  fee: number
  eurRate: number | null
}

export interface LotPatch {
  date?: string
  quantity?: number
  price?: number
  fee?: number
  expectedSellFee?: number
  eurRate?: number | null
}

export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'JPY', 'CAD', 'AUD', 'HKD'] as const

// Orden FIFO: por fecha de compra; a igual fecha, por orden de registro (posición en el array).
export function lotsInFifoOrder(position: Position): Lot[] {
  return position.lots
    .map((lot, index) => ({ lot, index }))
    .sort((a, b) => a.lot.date.localeCompare(b.lot.date) || a.index - b.index)
    .map((x) => x.lot)
}

export function openLots(position: Position): Lot[] {
  return lotsInFifoOrder(position).filter((l) => !l.saleId)
}

export function lotCost(lot: Lot): number {
  return lot.quantity * lot.price + lot.fee
}

export interface SaleResult {
  shares: number
  proceeds: number // ingreso bruto
  cost: number // coste de compra de los lotes, con sus comisiones
  fee: number
  result: number // ingreso - coste - comisión de venta
}

export function saleResult(position: Position, sale: Sale): SaleResult {
  const lots = position.lots.filter((l) => sale.lotIds.includes(l.id))
  const shares = lots.reduce((s, l) => s + l.quantity, 0)
  const proceeds = shares * sale.price
  const cost = lots.reduce((s, l) => s + lotCost(l), 0)
  return { shares, proceeds, cost, fee: sale.fee, result: proceeds - cost - sale.fee }
}

export interface PositionSummary {
  openShares: number
  openLots: number
  averagePrice: number // precio medio por acción de lo abierto (sin comisiones)
  openCost: number // coste de lo abierto, comisiones de compra incluidas
  expectedSellFees: number // comisiones de venta previstas de lo abierto
  realized: number // resultado de todas las ventas
}

export function summarize(position: Position): PositionSummary {
  const open = openLots(position)
  const openShares = open.reduce((s, l) => s + l.quantity, 0)
  return {
    openShares,
    openLots: open.length,
    averagePrice: openShares ? open.reduce((s, l) => s + l.quantity * l.price, 0) / openShares : 0,
    openCost: open.reduce((s, l) => s + lotCost(l), 0),
    expectedSellFees: open.reduce((s, l) => s + l.expectedSellFee, 0),
    realized: position.sales.reduce((s, sale) => s + saleResult(position, sale).result, 0)
  }
}

export function isOpen(position: Position): boolean {
  return position.lots.some((l) => !l.saleId)
}

// La última venta (por fecha y orden de registro): es la única que se puede deshacer sin romper FIFO.
export function lastSale(position: Position): Sale | undefined {
  return position.sales.reduce<Sale | undefined>((last, s) => (!last || s.date >= last.date ? s : last), undefined)
}
