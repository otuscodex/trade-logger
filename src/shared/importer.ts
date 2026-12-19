// Importación del historial desde un libro de Excel.
//
// Claude lee el libro y clasifica cada fila (compra, venta, dividendo…), copiando fecha, ISIN,
// acciones y efectivo tal como aparecen. No calcula nada. Todo lo demás lo hace este código, que
// usan tanto la interfaz (para mostrar la revisión) como el proceso principal (que lo repite antes de
// guardar): deducir precio y comisión, juntar los pagos de una OPV en un lote, comprobar que las
// correcciones del bróker se compensan, reconstruir las posiciones en orden FIFO y cuadrar las
// acciones con los saldos que da el libro.

import {
  allocateCapitalReturn,
  isValidIsin,
  lotWithNegativeCost,
  normalizeIsin,
  planSale,
  roundQuantity,
  type HistoryEntry,
  type Position
} from './positions'

// --- El libro, tal como lo lee el proceso principal ---

export type CellValue = string | number | boolean

export interface SheetCell {
  col: string // letra de la columna: A, B… AA
  value: CellValue // las fechas llegan como texto AAAA-MM-DD (o AAAA-MM-DD HH:MM si tienen hora)
}

export interface SheetRow {
  row: number // número de fila de Excel, desde 1
  cells: SheetCell[]
}

export interface Sheet {
  name: string
  rows: SheetRow[] // solo las filas con algún valor
}

export interface ImportWorkbook {
  fileName: string
  sheets: Sheet[]
}

// --- Lo que interpreta Claude ---

export const IMPORT_KINDS = [
  'buy', 'sell', 'dividend', 'capital_return', 'ipo_payment', 'ipo_refund', 'ipo_allotment', 'correction', 'ignore'
] as const
export type ImportKind = (typeof IMPORT_KINDS)[number]

export const KIND_TEXT: Record<ImportKind, string> = {
  buy: 'Compra',
  sell: 'Venta',
  dividend: 'Dividendo',
  capital_return: 'Devolución de prima',
  ipo_payment: 'Pago de OPV',
  ipo_refund: 'Reembolso de OPV',
  ipo_allotment: 'Adjudicación de OPV',
  correction: 'Corrección del bróker',
  ignore: 'No se importa'
}

export interface ImportMovement {
  id: string // hoja!fila#n, único en la interpretación
  sheet: string
  row: number
  kind: ImportKind
  date: string | null // AAAA-MM-DD
  isin: string | null
  name: string | null
  shares: number | null // cambio de acciones, con signo (+ entran, − salen)
  cash: number | null // efectivo en euros, con signo (+ entra en la cuenta, − sale)
  savingsPlan: boolean // compra de un plan de ahorro: sin comisión
  fee: number | null // comisión fijada por el usuario; null: la deduce la app
  note: string | null // explicación de Claude o del usuario
  doubt: boolean // Claude no está seguro
  discarded: boolean // el usuario lo descarta
  reviewed: boolean // el usuario lo ha punteado
  edited: boolean // el usuario lo ha corregido
}

export type SheetRole = 'movements' | 'holdings' | 'summary' | 'other'

export interface ImportSheetRole {
  name: string
  role: SheetRole
  headerRow: number | null
  note: string | null
}

// Saldo de acciones de un valor en una fecha, según el libro (extractos, aperturas, cierres).
export interface ImportHolding {
  isin: string
  shares: number
  date: string // contando todos los movimientos de ese día
  sheet: string
  row: number
}

export interface ImportInterpretation {
  sheets: ImportSheetRole[]
  movements: ImportMovement[]
  holdings: ImportHolding[]
  skipped: number // entradas de Claude que no se pudieron leer
  usage: { inputTokens: number; outputTokens: number; costUsd: number }
}

// --- Normalización (de Claude o de la interfaz) ---

const isDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const shortText = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)

export function normalizeMovement(x: unknown): ImportMovement | null {
  if (!x || typeof x !== 'object') return null
  const m = x as Record<string, unknown>
  const sheet = shortText(m['sheet'], 100)
  const row = m['row']
  const kind = m['kind']
  if (!sheet || typeof row !== 'number' || !Number.isInteger(row) || row < 1) return null
  if (typeof kind !== 'string' || !(IMPORT_KINDS as readonly string[]).includes(kind)) return null
  const isinRaw = shortText(m['isin'], 20)
  return {
    id: shortText(m['id'], 140) ?? `${sheet}!${row}`,
    sheet,
    row,
    kind: kind as ImportKind,
    date: isDate(m['date']) ? m['date'] : null,
    isin: isinRaw ? normalizeIsin(isinRaw) : null,
    name: shortText(m['name'], 80),
    shares: finite(m['shares']),
    cash: finite(m['cash']),
    savingsPlan: m['savingsPlan'] === true,
    fee: finite(m['fee']) !== null && (m['fee'] as number) >= 0 ? Math.round((m['fee'] as number) * 100) / 100 : null,
    note: shortText(m['note'], 300),
    doubt: m['doubt'] === true,
    discarded: m['discarded'] === true,
    reviewed: m['reviewed'] === true,
    edited: m['edited'] === true
  }
}

export function normalizeHolding(x: unknown): ImportHolding | null {
  if (!x || typeof x !== 'object') return null
  const h = x as Record<string, unknown>
  const isin = shortText(h['isin'], 20)
  const shares = finite(h['shares'])
  const sheet = shortText(h['sheet'], 100)
  if (!isin || !isValidIsin(isin) || shares === null || shares < 0 || !isDate(h['date']) || !sheet) return null
  if (typeof h['row'] !== 'number' || !Number.isInteger(h['row'])) return null
  return { isin: normalizeIsin(isin), shares, date: h['date'], sheet, row: h['row'] }
}

// --- Reconstrucción ---

export interface ImportSecurity {
  ticker: string // de Yahoo Finance; si no se elige, el ISIN
  exchange: string
  name: string
}

export interface ImportOptions {
  fee: number // comisión por orden del bróker
  securities: Record<string, ImportSecurity> // por ISIN
  today: string // AAAA-MM-DD
}

export interface ImportLine {
  price: number | null // precio por acción deducido
  fee: number | null // comisión deducida
  amount: number | null // lo que cuenta: coste del lote, ingreso de la venta, dividendo neto…
  errors: string[] // impiden importar
  warnings: string[] // a revisar
}

export interface ImportReconciliation {
  isin: string
  name: string
  date: string
  stated: number // según el libro
  computed: number // según lo importado
  difference: number
  sheet: string
  row: number
}

export interface ImportSecuritySummary {
  isin: string
  name: string
  movements: number
  openShares: number
}

export interface ImportBuild {
  positions: Position[]
  history: HistoryEntry[]
  lines: Record<string, ImportLine>
  reconciliation: ImportReconciliation[]
  securities: ImportSecuritySummary[]
  uncovered: { sheet: string; row: number }[] // filas de movimientos que Claude no ha interpretado
  errors: number
  warnings: number
}

const round2 = (n: number): number => Math.round(n * 100) / 100
const fmtQty = (n: number): string => n.toLocaleString('es-ES', { maximumFractionDigits: 6 })
const fmtEur = (n: number): string => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'

function cellText(v: CellValue): string {
  return typeof v === 'boolean' ? (v ? 'VERDADERO' : 'FALSO') : String(v)
}

// Texto de una fila del libro, para mostrarla junto a su interpretación.
export function rowText(row: SheetRow | undefined): string {
  return row ? row.cells.map((c) => cellText(c.value)).join(' · ') : ''
}

export function findRow(workbook: ImportWorkbook, sheet: string, row: number): SheetRow | undefined {
  return workbook.sheets.find((s) => s.name === sheet)?.rows.find((r) => r.row === row)
}

// Comprueba que lo que Claude ha copiado está de verdad en la fila: el efectivo, las acciones y la fecha.
function rowChecks(m: ImportMovement, row: SheetRow | undefined): string[] {
  if (!row) return ['La fila no existe en el libro.']
  if (m.edited) return []
  const out: string[] = []
  const nums = row.cells.map((c) => c.value).filter((v): v is number => typeof v === 'number')
  const texts = row.cells.map((c) => c.value).filter((v): v is string => typeof v === 'string')
  if (m.cash !== null && m.cash !== 0 && !nums.some((n) => Math.abs(Math.abs(n) - Math.abs(m.cash as number)) < 0.005)) {
    out.push('El importe no aparece tal cual en la fila.')
  }
  if (m.shares !== null && m.shares !== 0 && !nums.some((n) => Math.abs(Math.abs(n) - Math.abs(m.shares as number)) < 0.0000005)) {
    out.push('Las acciones no aparecen tal cual en la fila.')
  }
  if (m.date !== null && !texts.some((t) => t.startsWith(m.date as string))) out.push('La fecha no aparece tal cual en la fila.')
  if (m.isin !== null && !texts.some((t) => t.toUpperCase().includes(m.isin as string))) out.push('El ISIN no aparece en la fila.')
  return out
}

// Signo esperado del efectivo y las acciones de cada tipo.
const SIGNS: Partial<Record<ImportKind, { shares: '+' | '-' | null; cash: '+' | '-' | '0' }>> = {
  buy: { shares: '+', cash: '-' },
  sell: { shares: '-', cash: '+' },
  dividend: { shares: null, cash: '+' },
  capital_return: { shares: null, cash: '+' },
  ipo_payment: { shares: null, cash: '-' },
  ipo_refund: { shares: null, cash: '+' },
  ipo_allotment: { shares: '+', cash: '0' }
}

function signErrors(m: ImportMovement): string[] {
  const s = SIGNS[m.kind]
  if (!s) return []
  const out: string[] = []
  if (s.shares === '+' && !(m.shares !== null && m.shares > 0)) out.push('Faltan las acciones (deben sumar).')
  if (s.shares === '-' && !(m.shares !== null && m.shares < 0)) out.push('Faltan las acciones (deben restar).')
  if (s.cash === '+' && !(m.cash !== null && m.cash > 0)) out.push('Falta el importe cobrado.')
  if (s.cash === '-' && !(m.cash !== null && m.cash < 0)) out.push('Falta el importe pagado.')
  if (s.cash === '0' && m.cash !== null && m.cash !== 0) out.push('Una adjudicación no lleva efectivo: el coste sale de los pagos y reembolsos de la OPV.')
  return out
}

// Reconstruye las posiciones a partir de los movimientos, en orden de fecha (y, a igual fecha, en el
// orden del libro). `newId` da los identificadores: UUID al guardar, cualquiera para la vista previa.
export function buildImport(
  workbook: ImportWorkbook,
  interpretation: Pick<ImportInterpretation, 'sheets' | 'holdings'>,
  movements: ImportMovement[],
  options: ImportOptions,
  newId: () => string
): ImportBuild {
  const lines: Record<string, ImportLine> = {}
  const line = (m: ImportMovement): ImportLine => (lines[m.id] ??= { price: null, fee: null, amount: null, errors: [], warnings: [] })

  // 1. Comprobaciones de cada movimiento por separado.
  const usable: ImportMovement[] = []
  const seen = new Set<string>()
  for (const m of movements) {
    const l = line(m)
    if (seen.has(m.id)) l.errors.push('Movimiento repetido.')
    seen.add(m.id)
    if (m.discarded) continue
    l.warnings.push(...rowChecks(m, findRow(workbook, m.sheet, m.row)))
    if (m.doubt) l.warnings.push(m.note ? `Claude tiene dudas: ${m.note}` : 'Claude tiene dudas con esta fila.')
    if (m.kind === 'ignore') continue
    if (!m.date) l.errors.push('Falta la fecha.')
    else if (m.date > options.today) l.errors.push('La fecha es futura.')
    if (!m.isin) l.errors.push('Falta el ISIN.')
    else if (!isValidIsin(m.isin)) l.errors.push(`El ISIN ${m.isin} no es válido.`)
    if (m.kind !== 'correction') l.errors.push(...signErrors(m))
    if (m.savingsPlan && m.kind !== 'buy') l.warnings.push('Solo las compras pueden ser de un plan de ahorro.')
    if (l.errors.length === 0) usable.push(m)
  }

  // 2. Reconstrucción en orden cronológico.
  const order = movements.map((m, i) => [m.id, i] as const)
  const index = new Map(order)
  usable.sort((a, b) => (a.date as string).localeCompare(b.date as string) || (index.get(a.id) as number) - (index.get(b.id) as number))

  const positions = new Map<string, Position>()
  const names = new Map<string, string>()
  const counts = new Map<string, Record<string, number>>()
  const ipo = new Map<string, { cash: number; ids: string[] }>()
  const corrections = new Map<string, { shares: number; cash: number; ids: string[] }>()
  for (const m of movements) if (m.isin && m.name && !names.has(m.isin)) names.set(m.isin, m.name)

  const positionFor = (isin: string): Position => {
    let p = positions.get(isin)
    if (!p) {
      const sec = options.securities[isin]
      p = {
        id: newId(),
        securityId: '', // lo enlaza con su valor el proceso principal al guardar
        ticker: (sec?.ticker || isin).toUpperCase(),
        exchange: sec?.exchange ?? '',
        name: (sec?.name || names.get(isin) || isin).slice(0, 80),
        isin,
        currency: 'EUR',
        lots: [],
        sales: [],
        dividends: [],
        splits: [],
        capitalReturns: [],
        createdAt: new Date().toISOString()
      }
      positions.set(isin, p)
    }
    return p
  }
  const count = (isin: string, what: string): void => {
    const c = counts.get(isin) ?? {}
    c[what] = (c[what] ?? 0) + 1
    counts.set(isin, c)
  }
  // Comisión de una compra o venta: la que fije el usuario o, si no, la del bróker (0 en planes de
  // ahorro). Si el importe no llega a la comisión, la orden no pudo pagarla: se supone sin comisión.
  const feeFor = (m: ImportMovement, l: ImportLine): number => {
    if (m.fee !== null) return m.fee
    if (m.savingsPlan) return 0
    if (Math.abs(m.cash as number) <= options.fee) {
      if (options.fee > 0) l.warnings.push('El importe no llega a la comisión: se supone sin comisión. Corrígela si no es así.')
      return 0
    }
    return options.fee
  }
  const openShares = (p: Position): number =>
    roundQuantity(p.lots.reduce((t, l) => t + l.quantity, 0) - p.sales.reduce((t, s) => t + s.quantity, 0))

  for (const m of usable) {
    const l = line(m)
    const isin = m.isin as string
    const date = m.date as string
    switch (m.kind) {
      case 'buy': {
        const q = roundQuantity(m.shares as number)
        const paid = -(m.cash as number)
        const fee = feeFor(m, l)
        const price = (paid - fee) / q
        if (!(q > 0)) { l.errors.push('Las acciones deben ser al menos 0,000001.'); break }
        if (!(price > 0)) { l.errors.push(`El importe (${fmtEur(paid)}) no cubre la comisión.`); break }
        const p = positionFor(isin)
        p.lots.push({ id: newId(), date, quantity: q, price, fee, expectedSellFee: m.savingsPlan || fee === 0 ? 0 : options.fee, eurRate: 1 })
        Object.assign(l, { price, fee, amount: paid })
        count(isin, 'compras')
        break
      }
      case 'sell': {
        const p = positions.get(isin)
        const open = p ? openShares(p) : 0
        let q = roundQuantity(-(m.shares as number))
        // Diferencias de redondeo de una millonésima: se vende lo que queda.
        if (q > open && q - open <= 0.0000011 && open > 0) {
          l.warnings.push(`Vende ${fmtQty(q)} y quedaban ${fmtQty(open)}: se vende lo que queda.`)
          q = open
        }
        const parts = p ? planSale(p, q) : null
        if (!p || !parts) { l.errors.push(`Vende ${fmtQty(q)} acciones y solo hay ${fmtQty(open)} abiertas ese día.`); break }
        const fee = feeFor(m, l)
        const received = m.cash as number
        const price = (received + fee) / q
        p.sales.push({ id: newId(), date, price, fee, eurRate: 1, quantity: q, parts })
        Object.assign(l, { price, fee, amount: received })
        count(isin, 'ventas')
        break
      }
      case 'dividend': {
        const p = positions.get(isin)
        const first = p?.lots.map((x) => x.date).sort()[0]
        if (!p || !first || date < first) { l.errors.push('Dividendo de un valor que aún no se tenía.'); break }
        const net = round2(m.cash as number)
        p.dividends.push({ id: newId(), date, gross: null, withholdingOrigin: 0, withholdingSpain: 0, net })
        Object.assign(l, { amount: net })
        l.warnings.push('Se importa como neto, con el bruto pendiente: complétalo para el informe fiscal.')
        count(isin, 'dividendos')
        break
      }
      case 'capital_return': {
        const p = positions.get(isin)
        const value = round2(m.cash as number)
        const allocations = p ? allocateCapitalReturn(p, date, value) : []
        if (!p || allocations.length === 0) { l.errors.push('Devolución de prima de un valor que no se tenía ese día.'); break }
        const entry = { id: newId(), date, amount: value, allocations }
        if (lotWithNegativeCost({ ...p, capitalReturns: [...p.capitalReturns, entry] })) {
          l.errors.push('Deja negativo el coste de algún lote: lo que supere el coste sería un dividendo.')
          break
        }
        p.capitalReturns.push(entry)
        Object.assign(l, { amount: value })
        count(isin, 'devoluciones de prima')
        break
      }
      case 'ipo_payment':
      case 'ipo_refund': {
        const acc = ipo.get(isin) ?? { cash: 0, ids: [] }
        acc.cash = round2(acc.cash - (m.cash as number)) // pagado neto: + al pagar, − al devolver
        acc.ids.push(m.id)
        ipo.set(isin, acc)
        Object.assign(l, { amount: Math.abs(m.cash as number) })
        break
      }
      case 'ipo_allotment': {
        const acc = ipo.get(isin)
        const q = roundQuantity(m.shares as number)
        if (!acc || !(acc.cash > 0)) { l.errors.push('Adjudicación sin pagos de OPV anteriores: no se sabe el coste.'); break }
        const p = positionFor(isin)
        p.lots.push({ id: newId(), date, quantity: q, price: acc.cash / q, fee: 0, expectedSellFee: options.fee, eurRate: 1 })
        Object.assign(l, { price: acc.cash / q, fee: 0, amount: acc.cash })
        l.warnings.push(`Lote de la OPV al coste efectivo: ${fmtEur(acc.cash)} (pagos menos reembolsos).`)
        ipo.delete(isin)
        count(isin, 'compras')
        break
      }
      case 'correction': {
        const acc = corrections.get(isin) ?? { shares: 0, cash: 0, ids: [] }
        acc.shares = roundQuantity(acc.shares + (m.shares ?? 0))
        acc.cash = round2(acc.cash + (m.cash ?? 0))
        acc.ids.push(m.id)
        corrections.set(isin, acc)
        break
      }
    }
  }

  // 3. Lo que tiene que cuadrar al final.
  for (const [isin, acc] of corrections) {
    if (Math.abs(acc.shares) > 0.0000005 || Math.abs(acc.cash) > 0.005) {
      for (const id of acc.ids) {
        lines[id].errors.push(`Las correcciones de ${isin} no se compensan: quedan ${fmtQty(acc.shares)} acciones y ${fmtEur(acc.cash)}.`)
      }
    } else {
      for (const id of acc.ids) lines[id].warnings.push('Se compensa con las demás correcciones de este valor: no se importa.')
    }
  }
  for (const [isin, acc] of ipo) {
    if (Math.abs(acc.cash) > 0.005) {
      for (const id of acc.ids) lines[id].warnings.push(`Quedan ${fmtEur(acc.cash)} de la OPV de ${isin} sin adjudicación.`)
    }
  }

  // 4. Cuadre con los saldos del libro.
  const all = [...positions.values()]
  const sharesOn = (p: Position | undefined, date: string): number =>
    p ? roundQuantity(p.lots.filter((x) => x.date <= date).reduce((t, x) => t + x.quantity, 0) -
      p.sales.filter((x) => x.date <= date).reduce((t, x) => t + x.quantity, 0)) : 0
  const reconciliation: ImportReconciliation[] = interpretation.holdings.map((h) => {
    const p = positions.get(h.isin)
    const computed = sharesOn(p, h.date)
    return {
      isin: h.isin, name: p?.name ?? names.get(h.isin) ?? h.isin, date: h.date, stated: h.shares, computed,
      difference: roundQuantity(computed - h.shares), sheet: h.sheet, row: h.row
    }
  }).sort((a, b) => a.name.localeCompare(b.name) || a.date.localeCompare(b.date))

  // 5. Filas de las hojas de movimientos que no tienen interpretación.
  const covered = new Set(movements.map((m) => `${m.sheet}!${m.row}`))
  const uncovered: { sheet: string; row: number }[] = []
  for (const role of interpretation.sheets) {
    if (role.role !== 'movements') continue
    const sheet = workbook.sheets.find((s) => s.name === role.name)
    for (const r of sheet?.rows ?? []) {
      if (role.headerRow !== null && r.row <= role.headerRow) continue
      if (!covered.has(`${role.name}!${r.row}`)) uncovered.push({ sheet: role.name, row: r.row })
    }
  }

  const now = new Date().toISOString()
  const history: HistoryEntry[] = all.map((p) => {
    const c = counts.get(p.isin as string) ?? {}
    const parts = Object.entries(c).map(([k, n]) => `${n} ${k}`)
    return {
      id: newId(), at: now, kind: 'import', positionId: p.id, ticker: p.ticker, currency: p.currency,
      summary: `Importado de «${workbook.fileName}»: ${parts.join(', ') || 'sin operaciones'}.`
    }
  })

  const securities: ImportSecuritySummary[] = all
    .map((p) => ({
      isin: p.isin as string,
      name: p.name,
      movements: Object.values(counts.get(p.isin as string) ?? {}).reduce((t, n) => t + n, 0),
      openShares: openShares(p)
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  const values = Object.values(lines)
  return {
    positions: all,
    history,
    lines,
    reconciliation,
    securities,
    uncovered,
    errors: values.reduce((t, l) => t + l.errors.length, 0),
    warnings: values.reduce((t, l) => t + l.warnings.length, 0) + uncovered.length +
      reconciliation.filter((r) => Math.abs(r.difference) > 0.0000005).length
  }
}

