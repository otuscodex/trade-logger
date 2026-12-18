import { ipcMain } from 'electron'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { getPaths } from './workspace'
import {
  isTouched,
  isValidQuantity,
  lastSale,
  migratePositionsV1,
  planSale,
  POSITIONS_SCHEMA_VERSION,
  roundQuantity,
  saleResult,
  type BuyInput,
  type HistoryKind,
  type Lot,
  type LotPatch,
  type Position,
  type PositionsFile,
  type PositionsFileV1,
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
  if (!existsSync(file)) return { schemaVersion: POSITIONS_SCHEMA_VERSION, positions: [], history: [] }
  const raw = JSON.parse(readFileSync(file, 'utf8')) as { schemaVersion?: unknown }
  if (raw.schemaVersion === 1) {
    // Formato antiguo: se guarda tal cual al lado y se convierte una sola vez.
    if (!isPositionsFileV1(raw)) throw new UserError('El fichero de posiciones está dañado.')
    copyFileSync(file, `${file}.v1-${new Date().toISOString().replace(/[:.]/g, '-')}`)
    const migrated = migratePositionsV1(raw)
    save(migrated)
    return migrated
  }
  const parsed = raw as PositionsFile
  if (parsed.schemaVersion !== POSITIONS_SCHEMA_VERSION || !Array.isArray(parsed.positions)) {
    throw new UserError('El fichero de posiciones tiene un formato que esta versión no entiende.')
  }
  parsed.history ??= []
  return parsed
}

// Escritura atómica: primero a un temporal y luego se renombra. Se guarda copia de la versión anterior.
function save(data: PositionsFile): void {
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
    ticker: position.ticker,
    currency: position.currency,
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

function currency(value: unknown): string {
  const v = text(value, 'la divisa', 3).toUpperCase()
  if (!/^[A-Z]{3}$/.test(v)) throw new UserError('Divisa no válida.')
  return v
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
  const ticker = text(input.ticker, 'el ticker', 20).toUpperCase()
  if (!ticker) throw new UserError('Falta el ticker.')
  const exchange = text(input.exchange ?? '', 'la bolsa', 40)
  const cur = currency(input.currency)
  const data = load()
  let position = data.positions.find(
    (p) => p.ticker === ticker && p.exchange.toLowerCase() === exchange.toLowerCase()
  )
  if (position && position.currency !== cur) {
    throw new UserError(`${ticker} ya está registrado en ${position.currency}. Usa la misma divisa o indica otra bolsa.`)
  }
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
  } else {
    position = {
      id: randomUUID(),
      ticker,
      exchange,
      name: text(input.name ?? '', 'el nombre', 80),
      currency: cur,
      lots: [],
      sales: [],
      createdAt: new Date().toISOString()
    }
    data.positions.push(position)
  }
  position.lots.push(lot)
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
  const changes: string[] = []
  if (patch.date !== undefined && patch.date !== lot.date) {
    const d = date(patch.date)
    assertFifoDate(position, d)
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

function deleteLot(positionId: string, lotId: string): PositionsFile {
  const data = load()
  const position = findPosition(data, positionId)
  const lot = position.lots.find((l) => l.id === lotId)
  if (!lot) throw new UserError('No encuentro ese lote.')
  if (isTouched(position, lot.id)) throw new UserError('Ya se han vendido acciones de este lote. Deshaz antes la venta.')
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

// Comprobación de forma de positions.json (para leerlo y para restaurar copias).
const str = (v: unknown): boolean => typeof v === 'string'
const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)
const rate = (v: unknown): boolean => v === null || num(v)

function baseShape(f: { positions?: unknown; history?: unknown }, lotOk: (l: any) => boolean, saleOk: (s: any) => boolean): boolean {
  return (
    Array.isArray(f.positions) && Array.isArray(f.history) &&
    (f.positions as any[]).every((p) =>
      !!p && str(p.id) && str(p.ticker) && str(p.currency) && Array.isArray(p.lots) && Array.isArray(p.sales) &&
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

function isPositionsFile(x: unknown): x is PositionsFile {
  const f = x as PositionsFile
  return !!f && f.schemaVersion === POSITIONS_SCHEMA_VERSION &&
    baseShape(f, () => true, (s) =>
      num(s.quantity) && s.quantity > 0 && Array.isArray(s.parts) &&
      s.parts.every((part: any) => !!part && str(part.lotId) && num(part.quantity) && part.quantity > 0))
}

// Valida una copia (formato actual o antiguo) y la devuelve en el formato actual, o null si no vale.
export function parsePositionsFile(x: unknown): PositionsFile | null {
  if (isPositionsFile(x)) return x
  if (isPositionsFileV1(x)) return migratePositionsV1(x)
  return null
}

// Sustituye positions.json por el de una copia, guardando antes el actual al lado.
export function replacePositions(data: PositionsFile): string | null {
  const file = dataFile()
  let previous: string | null = null
  if (existsSync(file)) {
    previous = `${file}.antes-de-restaurar-${new Date().toISOString().replace(/[:.]/g, '-')}`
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
  ipcMain.handle('positions:delete-lot', (_e, positionId: string, lotId: string) =>
    run(() => deleteLot(positionId, lotId))
  )
}

