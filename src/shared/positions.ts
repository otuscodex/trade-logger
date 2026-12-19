// Modelo de datos. Lo comparten el proceso principal y la interfaz.
//
// - Posición: todo lo que se tiene de un valor (ticker + bolsa, y su ISIN si se conoce). Todo va en
//   euros, como lo cobra y muestra el bróker; las posiciones anteriores a la 0.1.27 pueden estar en
//   otra divisa y siguen funcionando igual.
// - Lote: cada compra. Admite fracciones de acción (hasta 6 decimales).
// - Venta: vende un número de acciones, que se sacan de los lotes más antiguos primero (FIFO),
//   como pide el criterio fiscal español. Puede vaciar varios lotes y dejar el último a medias:
//   cada trozo de lote vendido es una «parte» de la venta.
// - Dividendo: cada cobro, con el bruto, las retenciones y el neto. El rendimiento usa el bruto: las
//   retenciones se anotan para la declaración, pero no restan. Si solo se conoce el neto, el bruto
//   queda pendiente y mientras tanto el rendimiento usa el neto.
// - Split: cambia el número de acciones sin cambiar lo invertido («10 por 1»: cada acción pasa a ser
//   10). Al registrarlo, los lotes anteriores y sus ventas pasan a las acciones nuevas, con el precio
//   ajustado para que el coste y los ingresos no cambien, como hacen Yahoo y los brókers con el
//   histórico. Guarda cómo estaban para poder deshacerlo.
// - Devolución de prima (o de capital): un cobro que no es dividendo. Reduce el coste de adquisición
//   de las acciones que se tenían ese día, repartido entre sus lotes en proporción a las acciones,
//   y así aumenta el resultado cuando se venden. Cada lote guarda su parte del importe.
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

export interface Dividend {
  id: string
  date: string // AAAA-MM-DD, día del cobro
  gross: number | null // bruto; null si solo se conoce el neto
  withholdingOrigin: number // retención en el país del valor
  withholdingSpain: number // retención española
  net: number // lo cobrado
}

// Cómo estaban un lote o una venta antes de un split, y cómo quedaron, para poder deshacerlo.
export interface SplitLotSnapshot { id: string; quantity: number; price: number; newQuantity: number; newPrice: number }
export interface SplitSaleSnapshot { id: string; quantity: number; price: number; parts: SalePart[] }

export interface Split {
  id: string
  date: string // primer día con las acciones nuevas
  from: number // acciones antiguas…
  to: number // …que pasan a ser estas (10 por 1: from 1, to 10; contrasplit 1 por 10: from 10, to 1)
  lots: SplitLotSnapshot[]
  sales: SplitSaleSnapshot[]
}

// Parte de una devolución que corresponde a un lote: el importe se reparte entre las acciones que el
// lote tenía ese día (lo comprado menos lo vendido antes de la fecha).
export interface CapitalReturnAllocation {
  lotId: string
  amount: number
}

export interface CapitalReturn {
  id: string
  date: string // AAAA-MM-DD, día del cobro
  amount: number // importe cobrado, en euros
  allocations: CapitalReturnAllocation[]
}

export interface Position {
  id: string
  ticker: string // símbolo de Yahoo Finance del que se toma el precio
  exchange: string
  name: string
  isin: string | null // código ISIN, como identifica el valor el bróker
  currency: string // 'EUR' en las posiciones nuevas
  lots: Lot[]
  sales: Sale[]
  dividends: Dividend[]
  splits: Split[]
  capitalReturns: CapitalReturn[]
  createdAt: string
}

export type HistoryKind =
  | 'buy' | 'sell' | 'edit-lot' | 'delete-lot' | 'undo-sale' | 'edit-position'
  | 'dividend' | 'edit-dividend' | 'delete-dividend'
  | 'split' | 'undo-split'
  | 'capital-return' | 'delete-capital-return'
  | 'import'

export interface HistoryEntry {
  id: string
  at: string // fecha y hora ISO en que se registró
  kind: HistoryKind
  positionId: string
  ticker: string
  currency: string
  summary: string
}

export const POSITIONS_SCHEMA_VERSION = 6

export interface PositionsFile {
  schemaVersion: typeof POSITIONS_SCHEMA_VERSION
  positions: Position[]
  history: HistoryEntry[]
}

export interface BuyInput {
  ticker: string
  exchange: string
  name: string
  isin?: string | null
  currency?: string // se ignora: las posiciones nuevas son siempre en euros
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

export interface DividendInput {
  positionId: string
  date: string
  gross: number | null
  withholdingOrigin: number
  withholdingSpain: number
  net: number // con bruto se recalcula: bruto − retenciones
}

export interface SplitInput {
  positionId: string
  date: string
  from: number
  to: number
}

export interface CapitalReturnInput {
  positionId: string
  date: string
  amount: number
}

export interface PositionPatch {
  ticker?: string
  exchange?: string
  name?: string
  isin?: string | null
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

// ISIN: 2 letras de país, 9 caracteres y un dígito de control (Luhn sobre las letras convertidas en números).
export function normalizeIsin(raw: string): string {
  return raw.replace(/\s/g, '').toUpperCase()
}
export function isValidIsin(raw: string): boolean {
  const isin = normalizeIsin(raw)
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false
  const digits = isin.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55))
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
  }
  return sum % 10 === 0
}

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
  capitalReturned: number // devoluciones de prima que corresponden a lo que queda; restan del coste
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
      originalQuantity: lot.quantity,
      capitalReturned: capitalReturned(position, lot.id, remaining, null)
    })
  }
  return out
}

export function lotCost(lot: Lot): number {
  return lot.quantity * lot.price + lot.fee
}

// Coste de lo que queda abierto de un lote: con su parte de comisión y menos las devoluciones de prima.
export function openLotCost(lot: OpenLot): number {
  return lotCost(lot) - lot.capitalReturned
}

// --- Devoluciones de prima ---

// Acciones que un lote tenía un día: lo comprado menos lo vendido en ventas anteriores a esa fecha.
export function heldOn(position: Position, lotId: string, date: string): number {
  const lot = position.lots.find((l) => l.id === lotId)
  if (!lot) return 0
  let sold = 0
  for (const sale of position.sales) {
    if (sale.date >= date) continue
    for (const part of sale.parts) if (part.lotId === lotId) sold += part.quantity
  }
  return roundQuantity(lot.quantity - sold)
}

// Lo que restan del coste las devoluciones de prima para `quantity` acciones de un lote que salen en
// una venta del día `saleDate` (null: las que siguen abiertas). Cada devolución reparte su importe
// entre las acciones que el lote tenía ese día, y solo cuenta para las que se venden ese día o después.
export function capitalReturned(position: Position, lotId: string, quantity: number, saleDate: string | null): number {
  let total = 0
  for (const cr of position.capitalReturns) {
    if (saleDate !== null && cr.date > saleDate) continue
    const alloc = cr.allocations.find((a) => a.lotId === lotId)
    if (!alloc) continue
    const held = heldOn(position, lotId, cr.date)
    if (held > 0) total += (alloc.amount * quantity) / held
  }
  return total
}

// Reparte una devolución entre los lotes que tenían acciones ese día, en proporción a las acciones.
// Los importes se redondean a céntimos y el último lote se lleva la diferencia.
export function allocateCapitalReturn(position: Position, date: string, amount: number): CapitalReturnAllocation[] {
  const held = lotsInFifoOrder(position)
    .filter((l) => l.date < date)
    .map((l) => ({ lotId: l.id, shares: heldOn(position, l.id, date) }))
    .filter((x) => x.shares > 0)
  const total = held.reduce((t, x) => t + x.shares, 0)
  if (total <= 0) return []
  let left = Math.round(amount * 100)
  return held.map((x, i) => {
    const cents = i === held.length - 1 ? left : Math.round((amount * 100 * x.shares) / total)
    left -= cents
    return { lotId: x.lotId, amount: cents / 100 }
  })
}

// El primer lote cuyo coste por acción quedaría negativo con las devoluciones de la posición: lo que
// supere el coste no es devolución de prima, sino rendimiento.
export function lotWithNegativeCost(position: Position): Lot | undefined {
  return position.lots.find((lot) => {
    let perShare = lot.price + lot.fee / lot.quantity
    for (const cr of position.capitalReturns) {
      const a = cr.allocations.find((x) => x.lotId === lot.id)
      const held = a ? heldOn(position, lot.id, cr.date) : 0
      if (a && held > 0) perShare -= a.amount / held
    }
    return perShare < -1e-9
  })
}

export function capitalReturnsTotal(position: Position): number {
  return position.capitalReturns.reduce((t, c) => t + c.amount, 0)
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
  cost: number // coste de compra de las acciones vendidas, con su parte de comisiones y menos devoluciones de prima
  fee: number
  result: number // ingreso - coste - comisión de venta
}

export function saleResult(position: Position, sale: Sale): SaleResult {
  const shares = sale.quantity
  const proceeds = shares * sale.price
  const cost = sale.parts.reduce((s, part) => {
    const lot = position.lots.find((l) => l.id === part.lotId)
    return lot ? s + partCost(lot, part.quantity) - capitalReturned(position, lot.id, part.quantity, sale.date) : s
  }, 0)
  return { shares, proceeds, cost, fee: sale.fee, result: proceeds - cost - sale.fee }
}

export interface PositionSummary {
  openShares: number
  openLots: number // lotes con acciones abiertas (enteros o a medias)
  averagePrice: number // precio medio por acción de lo abierto (sin comisiones)
  openCost: number // coste de lo abierto, con su parte de comisiones de compra y menos devoluciones de prima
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
    openCost: open.reduce((s, l) => s + openLotCost(l), 0),
    expectedSellFees: open.reduce((s, l) => s + l.expectedSellFee, 0),
    realized: position.sales.reduce((s, sale) => s + saleResult(position, sale).result, 0)
  }
}

// --- Splits ---

// El último split por fecha: separa las operaciones en acciones antiguas y nuevas.
export function lastSplit(position: Position): Split | undefined {
  return position.splits.reduce<Split | undefined>((last, s) => (!last || s.date >= last.date ? s : last), undefined)
}

export function splitLabel(s: { from: number; to: number }): string {
  const n = (x: number): string => x.toLocaleString('es-ES', { maximumFractionDigits: 6 })
  return s.to >= s.from ? `${n(s.to)} por ${n(s.from)}` : `contrasplit ${n(s.to)} por ${n(s.from)}`
}

// Aplica un split a una copia de la posición: los lotes anteriores a la fecha y sus ventas pasan a
// las acciones nuevas. Las cantidades se redondean a 6 decimales de forma acumulada dentro de cada
// lote, para que lo vendido y lo que queda sigan sumando exactamente el lote. El precio se ajusta
// para que acciones × precio (coste o ingreso) no cambie. Devuelve los cambios hechos.
export function applySplit(position: Position, date: string, from: number, to: number): { lots: SplitLotSnapshot[]; sales: SplitSaleSnapshot[] } {
  const r = to / from
  const scale = (q: number): number => roundQuantity(q * r)
  const before = position.lots.filter((l) => l.date < date)
  const affectedSales = position.sales.filter((s) => s.date < date)
  const saleSnaps: SplitSaleSnapshot[] = affectedSales.map((s) => ({ id: s.id, quantity: s.quantity, price: s.price, parts: s.parts.map((p) => ({ ...p })) }))
  const lotSnaps: SplitLotSnapshot[] = []
  for (const lot of before) {
    // Partes de este lote en orden de venta, con su acumulado.
    let cum = 0
    let cumNew = 0
    for (const sale of [...affectedSales].sort((a, b) => a.date.localeCompare(b.date))) {
      for (const part of sale.parts) {
        if (part.lotId !== lot.id) continue
        cum = roundQuantity(cum + part.quantity)
        const next = scale(cum)
        part.quantity = roundQuantity(next - cumNew)
        cumNew = next
      }
    }
    const newQuantity = cum === lot.quantity ? cumNew : Math.max(scale(lot.quantity), cumNew)
    const newPrice = (lot.quantity * lot.price) / newQuantity
    lotSnaps.push({ id: lot.id, quantity: lot.quantity, price: lot.price, newQuantity, newPrice })
    lot.quantity = newQuantity
    lot.price = newPrice
  }
  for (const sale of affectedSales) {
    const q = roundQuantity(sale.parts.reduce((t, p) => t + p.quantity, 0))
    sale.price = (sale.quantity * sale.price) / q
    sale.quantity = q
  }
  return { lots: lotSnaps, sales: saleSnaps }
}

// Lo que cuenta un dividendo para el rendimiento: el bruto o, si falta, el neto.
export function dividendIncome(d: Dividend): number {
  return d.gross ?? d.net
}

export function dividendsTotal(position: Position): number {
  return position.dividends.reduce((s, d) => s + dividendIncome(d), 0)
}

// Resultado latente de unos lotes abiertos a un precio: valor actual − coste con comisiones de
// compra − comisiones de venta previstas (todo en proporción a lo que queda).
export function latentResult(lots: OpenLot[], price: number): { value: number; cost: number; result: number; pct: number } {
  const shares = lots.reduce((s, l) => s + l.quantity, 0)
  const cost = lots.reduce((s, l) => s + openLotCost(l), 0)
  const fees = lots.reduce((s, l) => s + l.expectedSellFee, 0)
  const value = shares * price
  const result = value - cost - fees
  return { value, cost, result, pct: cost > 0 ? (result / cost) * 100 : 0 }
}

// Retorno total de una posición: realizado + dividendos + latente. El porcentaje es sobre lo
// invertido, que es el coste de todas las compras con sus comisiones (también las ya vendidas).
// Sin precio, lo abierto no suma y el retorno queda incompleto.
export interface TotalReturn {
  realized: number
  dividends: number
  latent: number | null // null si hay acciones abiertas y no hay precio
  total: number
  invested: number
  pct: number | null
  complete: boolean
}

export function totalReturn(position: Position, price: number | null): TotalReturn {
  const open = openLots(position)
  const s = summarize(position)
  const dividends = dividendsTotal(position)
  const latent = open.length === 0 ? 0 : price !== null ? latentResult(open, price).result : null
  const total = s.realized + dividends + (latent ?? 0)
  const invested = position.lots.reduce((t, l) => t + lotCost(l), 0)
  return { realized: s.realized, dividends, latent, total, invested, pct: invested > 0 ? (total / invested) * 100 : null, complete: latent !== null }
}

export function isOpen(position: Position): boolean {
  return openLots(position).length > 0
}

// La última venta (por fecha y orden de registro): es la única que se puede deshacer sin romper FIFO.
export function lastSale(position: Position): Sale | undefined {
  return position.sales.reduce<Sale | undefined>((last, s) => (!last || s.date >= last.date ? s : last), undefined)
}

// --- Formatos antiguos ---
// Cada versión se convierte a la siguiente hasta llegar a la actual. Las conversiones solo añaden
// datos; la forma final se comprueba después, en el proceso principal.

// Formato 2 (0.1.25-0.1.26): las posiciones no tenían ISIN.
// Formato 5 (0.1.32): sin devoluciones de prima.
type PositionV5 = Omit<Position, 'capitalReturns'>
export interface PositionsFileV5 { schemaVersion: 5; positions: PositionV5[]; history: HistoryEntry[] }

export function migratePositionsV5(old: PositionsFileV5): PositionsFile {
  return {
    schemaVersion: POSITIONS_SCHEMA_VERSION,
    history: old.history ?? [],
    positions: old.positions.map((p) => ({ ...p, capitalReturns: [] }))
  }
}

// Formato 4 (0.1.29-0.1.31): sin splits.
type PositionV4 = Omit<PositionV5, 'splits'>
export interface PositionsFileV4 { schemaVersion: 4; positions: PositionV4[]; history: HistoryEntry[] }

export function migratePositionsV4(old: PositionsFileV4): PositionsFileV5 {
  return {
    schemaVersion: 5,
    history: old.history ?? [],
    positions: old.positions.map((p) => ({ ...p, splits: [] }))
  }
}

// Formato 3 (0.1.27-0.1.28): sin dividendos.
type PositionV3 = Omit<PositionV4, 'dividends'>
export interface PositionsFileV3 { schemaVersion: 3; positions: PositionV3[]; history: HistoryEntry[] }

export function migratePositionsV3(old: PositionsFileV3): PositionsFileV4 {
  return {
    schemaVersion: 4,
    history: old.history ?? [],
    positions: old.positions.map((p) => ({ ...p, dividends: [] }))
  }
}

type PositionV2 = Omit<PositionV3, 'isin'>
export interface PositionsFileV2 { schemaVersion: 2; positions: PositionV2[]; history: HistoryEntry[] }

export function migratePositionsV2(old: PositionsFileV2): PositionsFileV3 {
  return {
    schemaVersion: 3,
    history: old.history ?? [],
    positions: old.positions.map((p) => ({ ...p, isin: null }))
  }
}

// --- Formato 1 ---
// Hasta la 0.1.24 solo había acciones enteras y cada venta cerraba lotes completos:
// el lote llevaba `saleId` y la venta `lotIds`. Se convierte a partes de lote completo.
interface LotV1 extends Lot { saleId?: string }
interface SaleV1 extends Omit<Sale, 'quantity' | 'parts'> { lotIds: string[] }
interface PositionV1 extends Omit<PositionV2, 'lots' | 'sales'> { lots: LotV1[]; sales: SaleV1[] }
export interface PositionsFileV1 { schemaVersion: 1; positions: PositionV1[]; history: HistoryEntry[] }

export function migratePositionsV1(old: PositionsFileV1): PositionsFileV2 {
  return {
    schemaVersion: 2,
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
