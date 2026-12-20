import { ipcMain } from 'electron'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { getPaths } from './workspace'
import {
  isTouched,
  isValidIsin,
  isValidQuantity,
  lastSale,
  migratePositionsV1,
  migratePositionsV2,
  migratePositionsV3,
  migratePositionsV4,
  migratePositionsV5,
  migratePositionsV6,
  linkSecurities,
  canDeleteSecurity,
  canHideSecurity,
  positionOf,
  SECURITY_KIND_LABEL,
  allocateCapitalReturn,
  heldOn,
  lotWithNegativeCost,
  applySplit,
  lastSplit,
  splitLabel,
  normalizeIsin,
  planSale,
  POSITIONS_SCHEMA_VERSION,
  roundQuantity,
  saleResult,
  type BuyInput,
  type Dividend,
  type DividendInput,
  type HistoryKind,
  type Lot,
  type LotPatch,
  type Position,
  type PositionsFile,
  type PositionPatch,
  type PositionsFileV1,
  type PositionsFileV2,
  type PositionsFileV3,
  type PositionsFileV4,
  type PositionsFileV5,
  type PositionsFileV6,
  type Security,
  type SecurityInput,
  type SecurityKind,
  type SecurityPatch,
  type CapitalReturnInput,
  type SplitInput,
  type Sale,
  type SellInput
} from '../shared/positions'

export const POSITIONS_FILE = 'positions.json'

// Error con un mensaje pensado para el usuario.
class UserError extends Error {}

function dataFile(): string {
  const dir = getPaths().dataDir
  if (!dir) throw new UserError('Primero elige la carpeta de datos.')
  return join(dir, POSITIONS_FILE)
}

function load(): PositionsFile {
  const file = dataFile()
  if (!existsSync(file)) return { schemaVersion: POSITIONS_SCHEMA_VERSION, securities: [], positions: [], history: [] }
  const raw = JSON.parse(readFileSync(file, 'utf8')) as { schemaVersion?: unknown }
  if (typeof raw.schemaVersion === 'number' && raw.schemaVersion < POSITIONS_SCHEMA_VERSION) {
    // Formato antiguo: se guarda tal cual al lado y se convierte una sola vez.
    const migrated = parsePositionsFile(raw)
    if (!migrated) throw new UserError('El fichero de posiciones está dañado.')
    copyFileSync(file, `${file}.v${raw.schemaVersion}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
    save(migrated)
    return migrated
  }
  const parsed = raw as PositionsFile
  if (parsed.schemaVersion !== POSITIONS_SCHEMA_VERSION || !Array.isArray(parsed.positions) || !Array.isArray(parsed.securities)) {
    throw new UserError('El fichero de posiciones tiene un formato que esta versión no entiende.')
  }
  parsed.history ??= []
  return parsed
}

// Escritura atómica: primero a un temporal y luego se renombra. Se guarda copia de la versión anterior.
function save(data: PositionsFile): void {
  linkSecurities(data, randomUUID)
  const file = dataFile()
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
  if (existsSync(file)) copyFileSync(file, `${file}.bak`)
  renameSync(tmp, file)
}

function log(data: PositionsFile, position: Position, kind: HistoryKind, summary: string): void {
  data.history.push({
    id: randomUUID(),
    at: new Date().toISOString(),
    kind,
    positionId: position.id,
    securityId: position.securityId || undefined,
    ticker: position.ticker,
    currency: position.currency,
    summary
  })
}

function logSecurity(data: PositionsFile, security: Security, kind: HistoryKind, summary: string): void {
  const position = positionOf(data, security.id)
  data.history.push({
    id: randomUUID(),
    at: new Date().toISOString(),
    kind,
    positionId: position?.id ?? '',
    securityId: security.id,
    ticker: security.ticker,
    currency: position?.currency ?? 'EUR',
    summary
  })
}

// --- Validación (nunca se confía en lo que llega de la interfaz) ---

function text(value: unknown, field: string, max = 80): string {
  if (typeof value !== 'string') throw new UserError(`Falta ${field}.`)
  const v = value.trim()
  if (v.length > max) throw new UserError(`${field} es demasiado largo.`)
  return v
}

function shares(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new UserError('La cantidad de acciones debe ser mayor que cero.')
  }
  if (!isValidQuantity(value)) throw new UserError('La cantidad de acciones admite como máximo 6 decimales.')
  return value
}

function positiveNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new UserError(`${field} debe ser un número mayor que cero.`)
  }
  return value
}

function fee(value: unknown, field: string): number {
  if (value === undefined) return 0
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new UserError(`${field} no puede ser negativa.`)
  }
  return value
}

// Tipo de cambio BCE (1 EUR = x divisa). En EUR siempre es 1. Puede faltar de momento (null).
function eurRate(value: unknown, cur: string): number | null {
  if (cur === 'EUR') return 1
  if (value === null || value === undefined) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new UserError('El tipo de cambio debe ser un número mayor que cero.')
  }
  return value
}

function date(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new UserError('La fecha no es válida.')
  }
  if (value > new Date().toISOString().slice(0, 10)) throw new UserError('La fecha no puede ser futura.')
  return value
}

// ISIN opcional: vacío es null; si se escribe, tiene que ser válido.
function isin(value: unknown): string | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new UserError('El ISIN no es válido.')
  const v = normalizeIsin(value)
  if (!v) return null
  if (!isValidIsin(v)) throw new UserError(`«${v}» no es un ISIN válido (2 letras, 9 caracteres y un dígito de control).`)
  return v
}

// Símbolo de Yahoo vacío: valor sin fuente de precio (desde la 0.1.43).
function optionalTicker(value: unknown): string {
  return value === '' || value === null || value === undefined ? '' : tickerText(value)
}

function tickerText(value: unknown): string {
  const t = text(value, 'el ticker', 20).toUpperCase()
  if (!/^[A-Z0-9.\-=^]{1,20}$/.test(t)) throw new UserError('Ticker no válido.')
  return t
}

function requiredIsin(value: unknown): string {
  const code = isin(value)
  if (!code) throw new UserError('Falta el ISIN del valor.')
  return code
}

const KINDS: SecurityKind[] = ['stock', 'etf', 'etc']
function kind(value: unknown): SecurityKind {
  if (typeof value === 'string' && (KINDS as string[]).includes(value)) return value as SecurityKind
  throw new UserError('Elige el tipo de valor: acción, ETF o ETC.')
}

function findSecurity(data: PositionsFile, id: unknown): Security {
  const s = data.securities.find((x) => x.id === id)
  if (!s) throw new UserError('No encuentro ese valor.')
  return s
}

function findPosition(data: PositionsFile, id: unknown): Position {
  const p = data.positions.find((x) => x.id === id)
  if (!p) throw new UserError('No encuentro esa posición.')
  return p
}

// FIFO: un lote nuevo o corregido no puede tener fecha anterior a un lote del que ya se ha vendido algo.
function lastSoldLotDate(position: Position): string | null {
  const sold = position.lots.filter((l) => isTouched(position, l.id)).map((l) => l.date).sort()
  return sold.length ? sold[sold.length - 1] : null
}

// Tras registrar un split, todo está en acciones nuevas: no se puede añadir una operación anterior.
function assertAfterSplits(position: Position, d: string, what: string): void {
  const last = lastSplit(position)
  if (last && d < last.date) {
    throw new UserError(`${what} no puede ser anterior al split del ${fmt(last.date)}. Deshaz antes el split.`)
  }
}

// Una devolución de prima se reparte entre las acciones que había ese día: después no se puede
// añadir una compra o venta anterior, porque cambiaría el reparto.
function assertAfterCapitalReturns(position: Position, d: string, what: string): void {
  const last = position.capitalReturns.map((c) => c.date).sort().pop()
  if (last && d < last) {
    throw new UserError(`${what} no puede ser anterior a la devolución de prima del ${fmt(last)}. Bórrala antes y vuelve a registrarla después.`)
  }
}

// Un lote con parte de una devolución de prima no se corrige ni se borra: cambiaría el reparto.
function assertNoCapitalReturn(position: Position, lotId: string): void {
  const cr = position.capitalReturns.find((c) => c.allocations.some((a) => a.lotId === lotId))
  if (cr) throw new UserError(`Este lote tiene parte de la devolución de prima del ${fmt(cr.date)}. Bórrala antes para corregirlo.`)
}

function assertFifoDate(position: Position, d: string): void {
  const limit = lastSoldLotDate(position)
  if (limit && d < limit) {
    throw new UserError(
      `Ya se han vendido acciones de un lote comprado el ${fmt(limit)}. Por FIFO, un lote abierto no puede ser anterior.`
    )
  }
}

const fmt = (iso: string): string => iso.split('-').reverse().join('/')
const qty = (n: number): string => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 }).format(n)
const sharesText = (n: number): string => `${qty(n)} ${n === 1 ? 'acción' : 'acciones'}`
const money = (n: number, c: string): string =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: c, maximumFractionDigits: 4 }).format(n)

// --- Operaciones ---

function buy(input: BuyInput): PositionsFile {
  // Un valor ya en seguimiento puede no tener fuente de precio (ticker vacío).
  const ticker = input.securityId ? optionalTicker(input.ticker) : tickerText(input.ticker)
  const exchange = text(input.exchange ?? '', 'la bolsa', 40)
  const code = isin(input.isin)
  const data = load()
  // El valor: el elegido, o el de ese ISIN o, si no hay ISIN, el de ese ticker y bolsa.
  let security: Security | undefined =
    (input.securityId ? findSecurity(data, input.securityId) : undefined) ??
    (code ? data.securities.find((s) => s.isin === code) : undefined) ??
    data.securities.find((s) => s.ticker === ticker && s.exchange.toLowerCase() === exchange.toLowerCase())
  if (security && code && security.isin && security.isin !== code) {
    throw new UserError(`${security.ticker} ya está registrado con el ISIN ${security.isin}.`)
  }
  if (!security) {
    // Un valor nuevo se añade a la lista de valores, y para eso necesita su ISIN.
    security = {
      id: randomUUID(),
      isin: requiredIsin(input.isin),
      ticker,
      exchange,
      name: text(input.name ?? '', 'el nombre', 80),
      kind: input.kind && KINDS.includes(input.kind) ? input.kind : null,
      hidden: false,
      createdAt: new Date().toISOString()
    }
    data.securities.push(security)
  } else if (code && !security.isin) {
    security.isin = code
  }
  let position = positionOf(data, security.id)
  // Todo va en euros. Solo una posición antigua en otra divisa sigue en la suya.
  const cur = position?.currency ?? 'EUR'
  const lot: Lot = {
    id: randomUUID(),
    date: date(input.date),
    quantity: shares(input.quantity),
    price: positiveNumber(input.price, 'El precio'),
    fee: fee(input.fee, 'La comisión de compra'),
    expectedSellFee: fee(input.expectedSellFee, 'La comisión de venta prevista'),
    eurRate: eurRate(input.eurRate, cur)
  }
  if (position) {
    assertFifoDate(position, lot.date)
    assertAfterSplits(position, lot.date, 'Una compra')
    assertAfterCapitalReturns(position, lot.date, 'Una compra')
  } else {
    position = {
      id: randomUUID(),
      securityId: security.id,
      ticker: security.ticker,
      exchange: security.exchange,
      name: security.name,
      isin: security.isin,
      currency: cur,
      lots: [],
      sales: [],
      dividends: [],
      splits: [],
      capitalReturns: [],
      createdAt: new Date().toISOString()
    }
    data.positions.push(position)
  }
  position.lots.push(lot)
  linkSecurities(data, randomUUID) // copia los datos del valor y lo vuelve a mostrar si estaba oculto
  log(data, position, 'buy',
    `Compra de ${sharesText(lot.quantity)} a ${money(lot.price, cur)} el ${fmt(lot.date)} (comisión ${money(lot.fee, cur)}).`)
  save(data)
  return data
}

function sell(input: SellInput): PositionsFile {
  const data = load()
  const position = findPosition(data, input.positionId)
  const quantity = shares(input.quantity)
  const parts = planSale(position, quantity) // FIFO: siempre de los lotes más antiguos
  if (!parts) {
    const open = roundQuantity(position.lots.reduce((t, l) => t + l.quantity, 0) - position.sales.reduce((t, s) => t + s.quantity, 0))
    throw new UserError(`Solo tienes ${sharesText(open)} abiertas.`)
  }
  const d = date(input.date)
  const newest = parts
    .map((part) => position.lots.find((l) => l.id === part.lotId)!.date)
    .sort()
    .pop()!
  if (d < newest) throw new UserError(`La venta no puede ser anterior a la compra del ${fmt(newest)}.`)
  const prev = lastSale(position)
  if (prev && d < prev.date) throw new UserError(`La venta no puede ser anterior a la última venta (${fmt(prev.date)}).`)
  assertAfterSplits(position, d, 'Una venta')
  assertAfterCapitalReturns(position, d, 'Una venta')
  const sale: Sale = {
    id: randomUUID(),
    date: d,
    price: positiveNumber(input.price, 'El precio'),
    fee: fee(input.fee, 'La comisión de venta'),
    eurRate: eurRate(input.eurRate, position.currency),
    quantity,
    parts
  }
  position.sales.push(sale)
  const r = saleResult(position, sale)
  const from = parts.length === 1 ? '1 lote' : `${parts.length} lotes`
  log(data, position, 'sell',
    `Venta de ${sharesText(quantity)} (de ${from}) a ${money(sale.price, position.currency)} ` +
      `el ${fmt(d)} (comisión ${money(sale.fee, position.currency)}). Resultado: ${money(r.result, position.currency)}.`)
  save(data)
  return data
}

// Solo se puede deshacer la última venta, para no romper el orden FIFO.
function undoLastSale(positionId: string): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  const sale = lastSale(position)
  if (!sale) throw new UserError('Esta posición no tiene ventas.')
  const cr = position.capitalReturns.find((c) => c.date > sale.date)
  if (cr) throw new UserError(`Hay una devolución de prima el ${fmt(cr.date)}, posterior a esta venta. Bórrala antes de deshacer la venta.`)
  position.sales = position.sales.filter((s) => s.id !== sale.id)
  log(data, position, 'undo-sale', `Se deshizo la venta del ${fmt(sale.date)} de ${sharesText(sale.quantity)}.`)
  save(data)
  return data
}

function updateLot(positionId: string, lotId: string, patch: LotPatch): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  const lot = position.lots.find((l) => l.id === lotId)
  if (!lot) throw new UserError('No encuentro ese lote.')
  if (isTouched(position, lot.id)) {
    throw new UserError('Ya se han vendido acciones de este lote. Deshaz antes la venta para corregirlo.')
  }
  assertNoCapitalReturn(position, lot.id)
  const changes: string[] = []
  if (patch.date !== undefined && patch.date !== lot.date) {
    const d = date(patch.date)
    assertFifoDate(position, d)
    // Un lote no puede cruzar la fecha de un split: sus acciones están en antiguas o en nuevas.
    const crosses = position.splits.find((s) => (lot.date < s.date) !== (d < s.date))
    if (crosses) throw new UserError(`Hay un split el ${fmt(crosses.date)}: el lote no puede pasar al otro lado de esa fecha.`)
    assertAfterCapitalReturns(position, d, 'La fecha de compra')
    changes.push(`fecha ${fmt(lot.date)} → ${fmt(d)}`)
    lot.date = d
  }
  if (patch.quantity !== undefined && patch.quantity !== lot.quantity) {
    const q = shares(patch.quantity)
    changes.push(`cantidad ${qty(lot.quantity)} → ${qty(q)}`)
    lot.quantity = q
  }
  if (patch.price !== undefined && patch.price !== lot.price) {
    const p = positiveNumber(patch.price, 'El precio')
    changes.push(`precio ${money(lot.price, position.currency)} → ${money(p, position.currency)}`)
    lot.price = p
  }
  if (patch.fee !== undefined && patch.fee !== lot.fee) {
    const f = fee(patch.fee, 'La comisión de compra')
    changes.push(`comisión ${money(lot.fee, position.currency)} → ${money(f, position.currency)}`)
    lot.fee = f
  }
  if (patch.expectedSellFee !== undefined && patch.expectedSellFee !== lot.expectedSellFee) {
    const f = fee(patch.expectedSellFee, 'La comisión de venta prevista')
    changes.push(`comisión de venta prevista ${money(lot.expectedSellFee, position.currency)} → ${money(f, position.currency)}`)
    lot.expectedSellFee = f
  }
  if (patch.eurRate !== undefined && patch.eurRate !== lot.eurRate) {
    const r = eurRate(patch.eurRate, position.currency)
    changes.push(`tipo BCE ${lot.eurRate ?? 'sin dato'} → ${r ?? 'sin dato'}`)
    lot.eurRate = r
  }
  if (changes.length === 0) return data
  log(data, position, 'edit-lot', `Corrección del lote: ${changes.join(', ')}.`)
  save(data)
  return data
}

// --- Dividendos ---

const round2 = (n: number): number => Math.round(n * 100) / 100

function amount(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new UserError(`${field} no puede ser negativa.`)
  return round2(value)
}

// Con bruto, el neto es bruto − retenciones. Sin bruto, solo se conoce el neto y las retenciones son 0.
function dividendFields(position: Position, input: DividendInput): Omit<Dividend, 'id'> {
  const d = date(input.date)
  const first = position.lots.map((l) => l.date).sort()[0]
  if (!first || d < first) throw new UserError(`El dividendo no puede ser anterior a la primera compra (${fmt(first ?? d)}).`)
  if (input.gross === null || input.gross === undefined) {
    const net = round2(positiveNumber(input.net, 'El neto'))
    return { date: d, gross: null, withholdingOrigin: 0, withholdingSpain: 0, net }
  }
  const gross = round2(positiveNumber(input.gross, 'El bruto'))
  const origin = amount(input.withholdingOrigin ?? 0, 'La retención en origen')
  const spain = amount(input.withholdingSpain ?? 0, 'La retención española')
  const net = round2(gross - origin - spain)
  if (net < 0) throw new UserError('Las retenciones no pueden superar el bruto.')
  return { date: d, gross, withholdingOrigin: origin, withholdingSpain: spain, net }
}

function dividendText(d: Omit<Dividend, 'id'>, cur: string): string {
  return d.gross === null
    ? `${money(d.net, cur)} netos (bruto pendiente) el ${fmt(d.date)}`
    : `${money(d.gross, cur)} brutos (retención en origen ${money(d.withholdingOrigin, cur)}, española ` +
        `${money(d.withholdingSpain, cur)}, neto ${money(d.net, cur)}) el ${fmt(d.date)}`
}

function addDividend(input: DividendInput): PositionsFile {
  const data = load()
  const position = findPosition(data, input?.positionId)
  const fields = dividendFields(position, input)
  position.dividends.push({ id: randomUUID(), ...fields })
  position.dividends.sort((a, b) => a.date.localeCompare(b.date))
  log(data, position, 'dividend', `Dividendo de ${dividendText(fields, position.currency)}.`)
  save(data)
  return data
}

function updateDividend(dividendId: string, input: DividendInput): PositionsFile {
  const data = load()
  const position = findPosition(data, input?.positionId)
  const dividend = position.dividends.find((d) => d.id === dividendId)
  if (!dividend) throw new UserError('No encuentro ese dividendo.')
  const fields = dividendFields(position, input)
  Object.assign(dividend, fields)
  position.dividends.sort((a, b) => a.date.localeCompare(b.date))
  log(data, position, 'edit-dividend', `Corrección del dividendo: ${dividendText(fields, position.currency)}.`)
  save(data)
  return data
}

function deleteDividend(positionId: string, dividendId: string): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  const dividend = position.dividends.find((d) => d.id === dividendId)
  if (!dividend) throw new UserError('No encuentro ese dividendo.')
  position.dividends = position.dividends.filter((d) => d.id !== dividendId)
  log(data, position, 'delete-dividend', `Se borró el dividendo de ${dividendText(dividend, position.currency)}.`)
  save(data)
  return data
}

// --- Devoluciones de prima ---

function addCapitalReturn(input: CapitalReturnInput): PositionsFile {
  const data = load()
  const position = findPosition(data, input?.positionId)
  if (position.currency !== 'EUR') throw new UserError('Las devoluciones de prima solo se registran en posiciones en euros.')
  const d = date(input.date)
  const value = round2(positiveNumber(input.amount, 'El importe'))
  if (!(value > 0)) throw new UserError('El importe debe ser de al menos 0,01 €.')
  const allocations = allocateCapitalReturn(position, d, value)
  if (allocations.length === 0) throw new UserError(`El ${fmt(d)} no tenías acciones de ${position.ticker}.`)
  // El coste de adquisición no puede quedar negativo: lo que lo supere sería rendimiento, no devolución.
  const trial = { ...position, capitalReturns: [...position.capitalReturns, { id: 'nuevo', date: d, amount: value, allocations }] }
  const negative = lotWithNegativeCost(trial)
  if (negative) {
    throw new UserError(`La devolución deja negativo el coste del lote del ${fmt(negative.date)}. Lo que supere el coste no es devolución de prima: regístralo como dividendo.`)
  }
  position.capitalReturns.push({ id: randomUUID(), date: d, amount: value, allocations })
  position.capitalReturns.sort((a, b) => a.date.localeCompare(b.date))
  const shares = roundQuantity(allocations.reduce((t, a) => t + heldOn(position, a.lotId, d), 0))
  log(data, position, 'capital-return',
    `Devolución de prima de ${money(value, position.currency)} el ${fmt(d)}, repartida entre ${sharesText(shares)} ` +
      `de ${allocations.length} ${allocations.length === 1 ? 'lote' : 'lotes'}: reduce su coste de adquisición.`)
  save(data)
  return data
}

function deleteCapitalReturn(positionId: string, capitalReturnId: string): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  const cr = position.capitalReturns.find((c) => c.id === capitalReturnId)
  if (!cr) throw new UserError('No encuentro esa devolución de prima.')
  position.capitalReturns = position.capitalReturns.filter((c) => c.id !== cr.id)
  log(data, position, 'delete-capital-return', `Se borró la devolución de prima de ${money(cr.amount, position.currency)} del ${fmt(cr.date)}.`)
  save(data)
  return data
}

// --- Splits ---

function ratio(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1_000_000) {
    throw new UserError(`${field} debe ser un número mayor que cero.`)
  }
  if (roundQuantity(value) !== value) throw new UserError(`${field} admite como máximo 6 decimales.`)
  return value
}

function addSplit(input: SplitInput): PositionsFile {
  const data = load()
  const position = findPosition(data, input?.positionId)
  const d = date(input.date)
  const from = ratio(input.from, 'Las acciones antiguas')
  const to = ratio(input.to, 'Las acciones nuevas')
  if (from === to) throw new UserError('Las acciones antiguas y las nuevas no pueden ser iguales.')
  if (!position.lots.some((l) => l.date < d)) throw new UserError('No hay compras anteriores a esa fecha.')
  const later = position.sales.filter((s) => s.date >= d).map((s) => s.date).sort()
  if (later.length) throw new UserError(`Hay una venta el ${fmt(later[0])}, en o después del split. Deshaz antes esa venta.`)
  const prev = lastSplit(position)
  if (prev && d <= prev.date) throw new UserError(`Ya hay un split el ${fmt(prev.date)}: registra los splits en orden.`)
  // Se prueba en una copia y solo se guarda si todas las cantidades siguen siendo válidas.
  const copy = structuredClone(position)
  const changes = applySplit(copy, d, from, to)
  const bad =
    copy.lots.some((l) => !(l.quantity > 0) || !Number.isFinite(l.price)) ||
    copy.sales.some((s) => !(s.quantity > 0) || !Number.isFinite(s.price) || s.parts.some((p) => !(p.quantity > 0)))
  if (bad) throw new UserError('El contrasplit deja alguna cantidad por debajo de 0,000001 acciones; no se puede registrar.')
  position.lots = copy.lots
  position.sales = copy.sales
  position.splits.push({ id: randomUUID(), date: d, from, to, lots: changes.lots, sales: changes.sales })
  const open = roundQuantity(position.lots.reduce((t, l) => t + l.quantity, 0) - position.sales.reduce((t, s) => t + s.quantity, 0))
  log(data, position, 'split',
    `Split ${splitLabel({ from, to })} el ${fmt(d)}: ${changes.lots.length} ${changes.lots.length === 1 ? 'lote ajustado' : 'lotes ajustados'}; quedan ${sharesText(open)} abiertas.`)
  save(data)
  return data
}

// Deshace el último split, si no hay ventas después y los lotes ajustados no se han corregido.
function undoLastSplit(positionId: string): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  const split = lastSplit(position)
  if (!split) throw new UserError('Esta posición no tiene splits.')
  const later = position.sales.filter((s) => s.date >= split.date).map((s) => s.date).sort()
  if (later.length) throw new UserError(`Hay una venta el ${fmt(later[0])}, después del split. Deshaz antes esa venta.`)
  for (const snap of split.lots) {
    const lot = position.lots.find((l) => l.id === snap.id)
    if (lot && (lot.quantity !== snap.newQuantity || lot.price !== snap.newPrice)) {
      throw new UserError(`El lote del ${fmt(lot.date)} se corrigió después del split. Corrígelo a mano o bórralo y vuelve a registrarlo.`)
    }
  }
  for (const snap of split.lots) {
    const lot = position.lots.find((l) => l.id === snap.id)
    if (lot) {
      lot.quantity = snap.quantity
      lot.price = snap.price
    }
  }
  for (const snap of split.sales) {
    const sale = position.sales.find((s) => s.id === snap.id)
    if (sale) {
      sale.quantity = snap.quantity
      sale.price = snap.price
      sale.parts = snap.parts.map((p) => ({ ...p }))
    }
  }
  position.splits = position.splits.filter((s) => s.id !== split.id)
  log(data, position, 'undo-split', `Se deshizo el split ${splitLabel(split)} del ${fmt(split.date)}.`)
  save(data)
  return data
}

// Corrige los datos del valor desde su posición.
function updatePosition(positionId: string, patch: PositionPatch): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  return updateSecurity(position.securityId, patch, data)
}

// --- Valores ---

const figiText = (v: unknown): string | null => (typeof v === 'string' && /^BBG[A-Z0-9]{9}$/.test(v) ? v : null)
// Divisa de origen tal como la da la fuente: 3 letras, con mayúsculas y minúsculas (GBp, ZAc).
const currencyText = (v: unknown): string | null => (typeof v === 'string' && /^[A-Za-z]{3}$/.test(v) ? v : null)

// Añade un valor a la lista de valores en seguimiento, sin operaciones.
function addSecurity(input: SecurityInput): PositionsFile {
  const data = load()
  const code = requiredIsin(input?.isin)
  const ticker = optionalTicker(input.ticker)
  const exchange = text(input.exchange ?? '', 'la bolsa', 40)
  const existing = data.securities.find((s) => s.isin === code)
  if (existing) throw new UserError(`${existing.name || existing.ticker} ya está en tus valores.`)
  if (ticker && data.securities.some((s) => s.ticker === ticker && s.exchange.toLowerCase() === exchange.toLowerCase())) {
    throw new UserError(`Ya hay otro valor con el ticker ${ticker}.`)
  }
  const security: Security = {
    id: randomUUID(),
    isin: code,
    ticker,
    exchange,
    name: text(input.name ?? '', 'el nombre', 80),
    kind: kind(input.kind),
    hidden: false,
    createdAt: new Date().toISOString(),
    figi: figiText(input.figi),
    listingFigi: figiText(input.listingFigi),
    exchCode: typeof input.exchCode === 'string' && /^[A-Z0-9]{2,4}$/.test(input.exchCode) ? input.exchCode : null,
    currency: currencyText(input.currency),
    priceSource: 'yahoo',
    priceStatus: !ticker ? 'none' : (['exact', 'approx', 'manual'] as const).find((x) => x === input.priceStatus) ?? 'approx'
  }
  if (security.figi && data.securities.some((s) => s.figi === security.figi)) {
    throw new UserError(`${security.name || security.ticker} ya está en tus valores.`)
  }
  data.securities.push(security)
  logSecurity(data, security, 'add-security',
    `Se añadió ${security.name || security.ticker} (${code}) a los valores, como ${SECURITY_KIND_LABEL[security.kind!]}.`)
  save(data)
  return data
}

// Corrige los datos del valor: ticker de donde sale el precio, bolsa, nombre, ISIN y tipo.
function updateSecurity(securityId: string, patch: SecurityPatch, data = load()): PositionsFile {
  const security = findSecurity(data, securityId)
  const position = positionOf(data, security.id)
  const changes: string[] = []
  const nextTicker = patch.ticker !== undefined ? optionalTicker(patch.ticker) : security.ticker
  const nextExchange = patch.exchange !== undefined ? text(patch.exchange, 'la bolsa', 40) : security.exchange
  if (nextTicker !== security.ticker || nextExchange !== security.exchange) {
    const clash = nextTicker && data.securities.find(
      (s) => s.id !== security.id && s.ticker === nextTicker && s.exchange.toLowerCase() === nextExchange.toLowerCase()
    )
    if (clash) throw new UserError(`Ya hay otro valor con ${nextTicker}.`)
    if (nextTicker !== security.ticker) changes.push(`fuente del precio ${security.ticker || 'ninguna'} → ${nextTicker || 'ninguna'}`)
    if (nextExchange !== security.exchange) changes.push(`bolsa ${security.exchange || '—'} → ${nextExchange || '—'}`)
    if (nextTicker !== security.ticker) {
      // Cambiada a mano, la fuente del precio ya no es la cotización elegida en OpenFIGI.
      security.listingFigi = null
      security.exchCode = null
      security.currency = currencyText(patch.currency)
      security.priceSource = 'yahoo'
      security.priceStatus = nextTicker ? 'manual' : 'none'
    }
    security.ticker = nextTicker
    security.exchange = nextExchange
  }
  if (patch.name !== undefined) {
    const n = text(patch.name, 'el nombre', 80)
    if (n !== security.name) {
      changes.push(`nombre «${security.name}» → «${n}»`)
      security.name = n
    }
  }
  if (patch.isin !== undefined) {
    // Un valor con ISIN no puede quedarse sin él; solo los antiguos lo tienen pendiente.
    const code = security.isin ? requiredIsin(patch.isin) : isin(patch.isin)
    if (code !== security.isin) {
      if (code && data.securities.some((s) => s.id !== security.id && s.isin === code)) {
        throw new UserError(`Ya hay otro valor con el ISIN ${code}.`)
      }
      changes.push(`ISIN ${security.isin ?? '—'} → ${code ?? '—'}`)
      security.isin = code
      // Los FIGI eran los de otro ISIN.
      security.figi = null
      security.listingFigi = null
      security.exchCode = null
    }
  }
  if (patch.kind !== undefined) {
    const k = patch.kind === null ? null : kind(patch.kind)
    if (k !== security.kind) {
      changes.push(`tipo ${security.kind ? SECURITY_KIND_LABEL[security.kind] : '—'} → ${k ? SECURITY_KIND_LABEL[k] : '—'}`)
      security.kind = k
    }
  }
  if (changes.length === 0) return data
  linkSecurities(data, randomUUID)
  if (position) log(data, position, 'edit-position', `Corrección del valor: ${changes.join(', ')}.`)
  else logSecurity(data, security, 'edit-security', `Corrección del valor: ${changes.join(', ')}.`)
  save(data)
  return data
}

function setSecurityHidden(securityId: string, hidden: boolean): PositionsFile {
  const data = load()
  const security = findSecurity(data, securityId)
  if (hidden === security.hidden) return data
  if (hidden && !canHideSecurity(data, security.id)) {
    throw new UserError(positionOf(data, security.id)
      ? 'Tienes una posición abierta en este valor: no se puede ocultar.'
      : 'Este valor no tiene operaciones: en lugar de ocultarlo, puedes eliminarlo.')
  }
  security.hidden = hidden
  logSecurity(data, security, hidden ? 'hide-security' : 'show-security',
    hidden ? `Se ocultó ${security.name || security.ticker} de la lista de valores.` : `${security.name || security.ticker} vuelve a la lista de valores.`)
  save(data)
  return data
}

function deleteSecurity(securityId: string): PositionsFile {
  const data = load()
  const security = findSecurity(data, securityId)
  if (!canDeleteSecurity(data, security.id)) {
    throw new UserError('Este valor tiene operaciones: no se puede eliminar. Si ya no tienes posición abierta, puedes ocultarlo.')
  }
  data.securities = data.securities.filter((s) => s.id !== security.id)
  logSecurity(data, security, 'delete-security', `Se eliminó ${security.name || security.ticker} (${security.isin ?? 'sin ISIN'}) de los valores.`)
  save(data)
  return data
}

function deleteLot(positionId: string, lotId: string): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  const lot = position.lots.find((l) => l.id === lotId)
  if (!lot) throw new UserError('No encuentro ese lote.')
  if (isTouched(position, lot.id)) throw new UserError('Ya se han vendido acciones de este lote. Deshaz antes la venta.')
  assertNoCapitalReturn(position, lot.id)
  if (position.lots.length === 1 && position.dividends.length > 0) {
    throw new UserError('Es el único lote y la posición tiene dividendos. Borra antes los dividendos.')
  }
  position.lots = position.lots.filter((l) => l.id !== lotId)
  log(data, position, 'delete-lot',
    `Se borró el lote del ${fmt(lot.date)} de ${sharesText(lot.quantity)} a ${money(lot.price, position.currency)}.`)
  if (position.lots.length === 0) data.positions = data.positions.filter((p) => p.id !== position.id)
  save(data)
  return data
}

export type PositionsResult = { ok: true; data: PositionsFile } | { ok: false; error: string }

function run(fn: () => PositionsFile): PositionsResult {
  try {
    return { ok: true, data: fn() }
  } catch (err) {
    if (err instanceof UserError) return { ok: false, error: err.message }
    console.error('[positions]', err)
    return { ok: false, error: 'No se pudo leer o guardar el fichero de posiciones.' }
  }
}

export function listPositions(): PositionsResult {
  return run(load)
}

// Pasa un valor (y su posición) a otro ticker y bolsa, como «Editar valor». Devuelve si cambió algo;
// un choque con otro valor se deja como está.
export function moveSecurityToMarket(securityId: string, ticker: string, exchange: string): boolean {
  try {
    const data = load()
    const before = data.history.length
    return updateSecurity(securityId, { ticker, exchange }, data).history.length !== before
  } catch (err) {
    if (!(err instanceof UserError)) console.error('[positions:market]', err)
    return false
  }
}

// Comprobación de forma de positions.json (para leerlo y para restaurar copias).
const str = (v: unknown): boolean => typeof v === 'string'
const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)
const rate = (v: unknown): boolean => v === null || num(v)

function baseShape(
  f: { positions?: unknown; history?: unknown },
  lotOk: (l: any) => boolean,
  saleOk: (s: any) => boolean,
  positionOk: (p: any) => boolean = () => true
): boolean {
  return (
    Array.isArray(f.positions) && Array.isArray(f.history) &&
    (f.positions as any[]).every((p) =>
      !!p && str(p.id) && str(p.ticker) && str(p.currency) && Array.isArray(p.lots) && Array.isArray(p.sales) && positionOk(p) &&
      p.lots.every((l: any) => !!l && str(l.id) && str(l.date) && num(l.quantity) && l.quantity > 0 && num(l.price) && num(l.fee) && num(l.expectedSellFee) && rate(l.eurRate) && lotOk(l)) &&
      p.sales.every((s: any) => !!s && str(s.id) && str(s.date) && num(s.price) && num(s.fee) && rate(s.eurRate) && saleOk(s))
    ) &&
    (f.history as any[]).every((h) => !!h && str(h.id) && str(h.at) && str(h.kind) && str(h.summary))
  )
}

function isPositionsFileV1(x: unknown): x is PositionsFileV1 {
  const f = x as PositionsFileV1
  return !!f && f.schemaVersion === 1 &&
    baseShape(f, (l) => Number.isInteger(l.quantity), (s) => Array.isArray(s.lotIds) && s.lotIds.every(str))
}

const saleV2 = (s: any): boolean =>
  num(s.quantity) && s.quantity > 0 && Array.isArray(s.parts) &&
  s.parts.every((part: any) => !!part && str(part.lotId) && num(part.quantity) && part.quantity > 0)

function isPositionsFileV2(x: unknown): x is PositionsFileV2 {
  const f = x as PositionsFileV2
  return !!f && f.schemaVersion === 2 && baseShape(f, () => true, saleV2)
}

const isinV3 = (p: any): boolean => p.isin === null || str(p.isin)

function isPositionsFileV3(x: unknown): x is PositionsFileV3 {
  const f = x as PositionsFileV3
  return !!f && f.schemaVersion === 3 && baseShape(f, () => true, saleV2, isinV3)
}

const dividendV4 = (d: any): boolean =>
  !!d && str(d.id) && str(d.date) && (d.gross === null || num(d.gross)) &&
  num(d.withholdingOrigin) && num(d.withholdingSpain) && num(d.net)

const dividendsV4 = (p: any): boolean => isinV3(p) && Array.isArray(p.dividends) && p.dividends.every(dividendV4)

function isPositionsFileV4(x: unknown): x is PositionsFileV4 {
  const f = x as PositionsFileV4
  return !!f && f.schemaVersion === 4 && baseShape(f, () => true, saleV2, dividendsV4)
}

const splitV5 = (s: any): boolean =>
  !!s && str(s.id) && str(s.date) && num(s.from) && s.from > 0 && num(s.to) && s.to > 0 &&
  Array.isArray(s.lots) && s.lots.every((l: any) => !!l && str(l.id) && num(l.quantity) && num(l.price) && num(l.newQuantity) && num(l.newPrice)) &&
  Array.isArray(s.sales) && s.sales.every((x: any) => !!x && str(x.id) && num(x.quantity) && num(x.price) && Array.isArray(x.parts))

const splitsV5 = (p: any): boolean => dividendsV4(p) && Array.isArray(p.splits) && p.splits.every(splitV5)

function isPositionsFileV5(x: unknown): x is PositionsFileV5 {
  const f = x as PositionsFileV5
  return !!f && f.schemaVersion === 5 && baseShape(f, () => true, saleV2, splitsV5)
}

const capitalReturnV6 = (c: any): boolean =>
  !!c && str(c.id) && str(c.date) && num(c.amount) && c.amount > 0 &&
  Array.isArray(c.allocations) && c.allocations.every((a: any) => !!a && str(a.lotId) && num(a.amount))

const capitalReturnsV6 = (p: any): boolean => splitsV5(p) && Array.isArray(p.capitalReturns) && p.capitalReturns.every(capitalReturnV6)

function isPositionsFileV6(x: unknown): x is PositionsFileV6 {
  const f = x as PositionsFileV6
  return !!f && f.schemaVersion === 6 && baseShape(f, () => true, saleV2, capitalReturnsV6)
}

const securityV7 = (s: any): boolean =>
  !!s && str(s.id) && (s.isin === null || str(s.isin)) && str(s.ticker) && str(s.exchange) && str(s.name) &&
  (s.kind === null || ['stock', 'etf', 'etc'].includes(s.kind)) && typeof s.hidden === 'boolean' && str(s.createdAt) &&
  // Campos opcionales desde la 0.1.42.
  ['figi', 'listingFigi', 'exchCode', 'currency'].every((k) => s[k] === undefined || s[k] === null || str(s[k])) &&
  (s.priceSource === undefined || s.priceSource === 'yahoo') &&
  (s.priceStatus === undefined || ['exact', 'approx', 'none', 'manual'].includes(s.priceStatus))

function isPositionsFile(x: unknown): x is PositionsFile {
  const f = x as PositionsFile
  return !!f && f.schemaVersion === POSITIONS_SCHEMA_VERSION &&
    Array.isArray(f.securities) && f.securities.every(securityV7) &&
    baseShape(f, () => true, saleV2, (p) => capitalReturnsV6(p) && str(p.securityId))
}

// Valida un fichero (formato actual o antiguo) y lo devuelve en el formato actual, o null si no vale.
// Cada formato antiguo se comprueba en su forma y se convierte al siguiente.
export function parsePositionsFile(x: unknown): PositionsFile | null {
  let f: unknown = x
  if (isPositionsFileV1(f)) f = migratePositionsV1(f)
  if (isPositionsFileV2(f)) f = migratePositionsV2(f)
  if (isPositionsFileV3(f)) f = migratePositionsV3(f)
  if (isPositionsFileV4(f)) f = migratePositionsV4(f)
  if (isPositionsFileV5(f)) f = migratePositionsV5(f)
  if (isPositionsFileV6(f)) f = migratePositionsV6(f, randomUUID)
  return isPositionsFile(f) ? linkSecurities(f, randomUUID) : null
}

// Sustituye positions.json (por una copia restaurada o una importación), guardando antes el actual al lado.
export function replacePositions(data: PositionsFile, reason: 'restaurar' | 'importar' = 'restaurar'): string | null {
  const file = dataFile()
  let previous: string | null = null
  if (existsSync(file)) {
    previous = `${file}.antes-de-${reason}-${new Date().toISOString().replace(/[:.]/g, '-')}`
    copyFileSync(file, previous)
  }
  save(data)
  return previous
}

export function registerPositionsIpc(): void {
  ipcMain.handle('positions:list', () => run(load))
  ipcMain.handle('positions:buy', (_e, input: BuyInput) => run(() => buy(input)))
  ipcMain.handle('positions:sell', (_e, input: SellInput) => run(() => sell(input)))
  ipcMain.handle('positions:undo-sale', (_e, positionId: string) => run(() => undoLastSale(positionId)))
  ipcMain.handle('positions:update-lot', (_e, positionId: string, lotId: string, patch: LotPatch) =>
    run(() => updateLot(positionId, lotId, patch ?? {}))
  )
  ipcMain.handle('positions:update-position', (_e, positionId: string, patch: PositionPatch) =>
    run(() => updatePosition(positionId, patch ?? {}))
  )
  ipcMain.handle('positions:add-dividend', (_e, input: DividendInput) => run(() => addDividend(input)))
  ipcMain.handle('positions:update-dividend', (_e, dividendId: string, input: DividendInput) =>
    run(() => updateDividend(dividendId, input))
  )
  ipcMain.handle('positions:delete-dividend', (_e, positionId: string, dividendId: string) =>
    run(() => deleteDividend(positionId, dividendId))
  )
  ipcMain.handle('positions:add-capital-return', (_e, input: CapitalReturnInput) => run(() => addCapitalReturn(input)))
  ipcMain.handle('positions:delete-capital-return', (_e, positionId: string, id: string) =>
    run(() => deleteCapitalReturn(positionId, id))
  )
  ipcMain.handle('positions:add-split', (_e, input: SplitInput) => run(() => addSplit(input)))
  ipcMain.handle('positions:undo-split', (_e, positionId: string) => run(() => undoLastSplit(positionId)))
  ipcMain.handle('securities:add', (_e, input: SecurityInput) => run(() => addSecurity(input)))
  ipcMain.handle('securities:update', (_e, securityId: string, patch: SecurityPatch) => run(() => updateSecurity(securityId, patch ?? {})))
  ipcMain.handle('securities:set-hidden', (_e, securityId: string, hidden: boolean) => run(() => setSecurityHidden(securityId, hidden === true)))
  ipcMain.handle('securities:delete', (_e, securityId: string) => run(() => deleteSecurity(securityId)))
  ipcMain.handle('positions:delete-lot', (_e, positionId: string, lotId: string) =>
    run(() => deleteLot(positionId, lotId))
  )
}

