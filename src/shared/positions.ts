// Modelo de datos. Lo comparten el proceso principal y la interfaz.
//
// - Posición: todo lo que se tiene de un valor (ticker + bolsa), en la divisa de su cotización.
// - Lote: cada compra. Admite fracciones de acción (hasta 6 decimales).
// - Venta: vende un número de acciones, que se sacan de los lotes más antiguos primero (FIFO),
//   como pide el criterio fiscal español. Puede vaciar varios lotes y dejar el último a medias:
//   cada trozo de lote vendido es una «parte» de la venta.
// - Historial: registro de todo lo que ha pasado (compras, ventas, correcciones y borrados).

export interface Lot {
  id: string
  date: string // AAAA-MM-DD
  quantity: number // acciones compradas (admite decimales)
  price: number // precio por acción, en la divisa de la posición
  fee: number // comisión pagada en la compra
  expectedSellFee: number // comisión que se prevé pagar al vender, para estimar el rendimiento
  eurRate: number | null // tipo de referencia del BCE del día: 1 EUR = eurRate unidades de la divisa (1 si es EUR)
}

export interface SalePart {
  lotId: string
  quantity: number // acciones de ese lote que salen en esta venta
}

export interface Sale {
  id: string
  date: string
  price: number // precio por acción
  fee: number // comisión real de la venta (de toda la orden)
  eurRate: number | null // tipo de referencia del BCE del día de la venta
  quantity: number // acciones vendidas
  parts: SalePart[] // de qué lotes salen, del más antiguo al más nuevo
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

export const POSITIONS_SCHEMA_VERSION = 2

export interface PositionsFile {
  schemaVersion: typeof POSITIONS_SCHEMA_VERSION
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
  quantity: number // acciones a vender (salen de los lotes más antiguos)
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

// Cantidades: hasta 6 decimales. Se redondea tras cada suma o resta para no arrastrar errores de coma flotante.
export const QUANTITY_DECIMALS = 6
export function roundQuantity(n: number): number {
  return Math.round(n * 10 ** QUANTITY_DECIMALS) / 10 ** QUANTITY_DECIMALS
}
export function isValidQuantity(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 && roundQuantity(n) === n
}

// Orden FIFO: por fecha de compra; a igual fecha, por orden de registro (posición en el array).
export function lotsInFifoOrder(position: Position): Lot[] {
  return position.lots
    .map((lot, index) => ({ lot, index }))
    .sort((a, b) => a.lot.date.localeCompare(b.lot.date) || a.index - b.index)
    .map((x) => x.lot)
}

// Acciones de un lote que ya se han vendido, sumando todas las ventas.
export function soldQuantity(position: Position, lotId: string): number {
  let sold = 0
  for (const sale of position.sales) for (const part of sale.parts) if (part.lotId === lotId) sold += part.quantity
  return roundQuantity(sold)
}

// Un lote del que se ha vendido algo ya no se puede corregir ni borrar.
export function isTouched(position: Position, lotId: string): boolean {
  return position.sales.some((s) => s.parts.some((p) => p.lotId === lotId))
}

// Lo que queda abierto de un lote. Las comisiones se reparten en proporción a las acciones.
export interface OpenLot extends Lot {
  originalQuantity: number // acciones compradas; quantity es lo que queda
}

export function openLots(position: Position): OpenLot[] {
  const out: OpenLot[] = []
  for (const lot of lotsInFifoOrder(position)) {
    const remaining = roundQuantity(lot.quantity - soldQuantity(position, lot.id))
    if (remaining <= 0) continue
    const share = remaining / lot.quantity
    out.push({
      ...lot,
      quantity: remaining,
      fee: lot.fee * share,
      expectedSellFee: lot.expectedSellFee * share,
      originalQuantity: lot.quantity
    })
  }
  return out
}

export function lotCost(lot: Lot): number {
  return lot.quantity * lot.price + lot.fee
}

// Coste de adquisición de una parte de un lote: su precio más la parte proporcional de la comisión de compra.
export function partCost(lot: Lot, quantity: number): number {
  return quantity * lot.price + lot.fee * (quantity / lot.quantity)
}

// Reparte una venta de `quantity` acciones entre los lotes abiertos, del más antiguo al más nuevo.
// Devuelve null si no hay acciones suficientes.
export function planSale(position: Position, quantity: number): SalePart[] | null {
  let left = roundQuantity(quantity)
  const parts: SalePart[] = []
  for (const lot of openLots(position)) {
    if (left <= 0) break
    const take = roundQuantity(Math.min(lot.quantity, left))
    parts.push({ lotId: lot.id, quantity: take })
    left = roundQuantity(left - take)
  }
  return left > 0 ? null : parts
}

export interface SaleResult {
  shares: number
  proceeds: number // ingreso bruto
  cost: number // coste de compra de las acciones vendidas, con su parte de comisiones
  fee: number
  result: number // ingreso - coste - comisión de venta
}

export function saleResult(position: Position, sale: Sale): SaleResult {
  const shares = sale.quantity
  const proceeds = shares * sale.price
  const cost = sale.parts.reduce((s, part) => {
    const lot = position.lots.find((l) => l.id === part.lotId)
    return lot ? s + partCost(lot, part.quantity) : s
  }, 0)
  return { shares, proceeds, cost, fee: sale.fee, result: proceeds - cost - sale.fee }
}

export interface PositionSummary {
  openShares: number
  openLots: number // lotes con acciones abiertas (enteros o a medias)
  averagePrice: number // precio medio por acción de lo abierto (sin comisiones)
  openCost: number // coste de lo abierto, con su parte de comisiones de compra
  expectedSellFees: number // comisiones de venta previstas de lo abierto, en proporción
  realized: number // resultado de todas las ventas
}

export function summarize(position: Position): PositionSummary {
  const open = openLots(position)
  const openShares = roundQuantity(open.reduce((s, l) => s + l.quantity, 0))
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
  return openLots(position).length > 0
}

// La última venta (por fecha y orden de registro): es la única que se puede deshacer sin romper FIFO.
export function lastSale(position: Position): Sale | undefined {
  return position.sales.reduce<Sale | undefined>((last, s) => (!last || s.date >= last.date ? s : last), undefined)
}

// --- Formato antiguo (schemaVersion 1) ---
// Hasta la 0.1.24 solo había acciones enteras y cada venta cerraba lotes completos:
// el lote llevaba `saleId` y la venta `lotIds`. Se convierte a partes de lote completo.
interface LotV1 extends Lot { saleId?: string }
interface SaleV1 extends Omit<Sale, 'quantity' | 'parts'> { lotIds: string[] }
interface PositionV1 extends Omit<Position, 'lots' | 'sales'> { lots: LotV1[]; sales: SaleV1[] }
export interface PositionsFileV1 { schemaVersion: 1; positions: PositionV1[]; history: HistoryEntry[] }

export function migratePositionsV1(old: PositionsFileV1): PositionsFile {
  return {
    schemaVersion: POSITIONS_SCHEMA_VERSION,
    history: old.history ?? [],
    positions: old.positions.map((p) => {
      const lots: Lot[] = p.lots.map(({ saleId: _sold, ...lot }) => lot)
      const sales: Sale[] = p.sales.map(({ lotIds, ...sale }) => {
        const parts = lotIds
          .map((id) => lots.find((l) => l.id === id))
          .filter((l): l is Lot => !!l)
          .map((l) => ({ lotId: l.id, quantity: l.quantity }))
        return { ...sale, quantity: roundQuantity(parts.reduce((t, x) => t + x.quantity, 0)), parts }
      })
      return { ...p, lots, sales }
    })
  }
}
