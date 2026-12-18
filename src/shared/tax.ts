// Informe fiscal anual: ganancias y pérdidas patrimoniales por transmisión de acciones (IRPF).
// Lo calculan igual la interfaz y el proceso principal (exportación), a partir de positions.json.
//
// Criterio:
// - Valor de transmisión = acciones × precio de venta − comisión de venta, en euros al tipo BCE
//   del día de la venta.
// - Valor de adquisición = Σ (acciones × precio de compra + parte de la comisión de compra) de cada
//   trozo de lote vendido (FIFO), cada uno en euros al tipo BCE de su propia fecha de compra. Si
//   solo se vende parte de un lote, su comisión de compra se reparte en proporción a las acciones.
// - Resultado = transmisión − adquisición.
// - Tipo BCE: 1 EUR = eurRate unidades de la divisa, así que euros = importe / eurRate.
// - Regla de los dos meses (art. 33.5.f LIRPF): si hay pérdida y se compraron acciones del mismo
//   valor en los dos meses anteriores o posteriores a la venta (sin contar los lotes de la venta), se
//   avisa de que la pérdida podría no ser computable todavía. Solo avisa; no ajusta importes.

import { type Position, type Sale } from './positions'

export interface TaxLotLine {
  date: string
  quantity: number // acciones de este lote que salen en la venta
  lotQuantity: number // acciones que se compraron en el lote
  price: number
  fee: number // parte de la comisión de compra que corresponde a esas acciones
  eurRate: number | null
  acquisitionEur: number | null
}

export interface TaxSaleLine {
  saleId: string
  date: string
  ticker: string
  name: string
  currency: string
  shares: number
  price: number
  fee: number
  eurRate: number | null
  transmissionEur: number | null
  acquisitionEur: number | null
  resultEur: number | null
  lots: TaxLotLine[]
  warnings: string[]
}

export interface TaxReport {
  year: number
  sales: TaxSaleLine[]
  totals: {
    transmissionEur: number
    acquisitionEur: number
    gainsEur: number // suma de resultados positivos
    lossesEur: number // suma de resultados negativos (en negativo)
    netEur: number
  }
  incomplete: number // ventas sin tipo BCE, que no suman en los totales
}

const round2 = (n: number): number => Math.round(n * 100) / 100

function toEur(amount: number, currency: string, rate: number | null): number | null {
  if (currency === 'EUR') return amount
  return rate && rate > 0 ? amount / rate : null
}

function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 + months, d))
  // Si el día no existe en ese mes (31 → 30), se queda en el último día del mes.
  if (date.getUTCDate() !== d) date.setUTCDate(0)
  return date.toISOString().slice(0, 10)
}

function saleLine(position: Position, sale: Sale): TaxSaleLine {
  const shares = sale.quantity
  const warnings: string[] = []

  const lots: TaxLotLine[] = sale.parts.flatMap((part) => {
    const l = position.lots.find((x) => x.id === part.lotId)
    if (!l) return []
    const fee = l.fee * (part.quantity / l.quantity)
    const acq = toEur(part.quantity * l.price + fee, position.currency, l.eurRate)
    if (acq === null) warnings.push(`Falta el tipo BCE del lote comprado el ${l.date}.`)
    return [{ date: l.date, quantity: part.quantity, lotQuantity: l.quantity, price: l.price, fee, eurRate: l.eurRate, acquisitionEur: acq === null ? null : round2(acq) }]
  })

  const trans = toEur(shares * sale.price - sale.fee, position.currency, sale.eurRate)
  if (trans === null) warnings.push('Falta el tipo BCE del día de la venta.')

  const acquisition = lots.every((l) => l.acquisitionEur !== null)
    ? round2(lots.reduce((s, l) => s + (l.acquisitionEur as number), 0))
    : null
  const transmission = trans === null ? null : round2(trans)
  const result = transmission !== null && acquisition !== null ? round2(transmission - acquisition) : null

  if (result !== null && result < 0) {
    const from = addMonths(sale.date, -2)
    const to = addMonths(sale.date, 2)
    const inSale = new Set(sale.parts.map((part) => part.lotId))
    const repurchase = position.lots.some((l) => !inSale.has(l.id) && l.date >= from && l.date <= to)
    if (repurchase) {
      warnings.push('Pérdida con compras del mismo valor en los dos meses anteriores o posteriores: podría no ser computable todavía (art. 33.5.f LIRPF).')
    }
  }

  return {
    saleId: sale.id,
    date: sale.date,
    ticker: position.ticker,
    name: position.name,
    currency: position.currency,
    shares,
    price: sale.price,
    fee: sale.fee,
    eurRate: sale.eurRate,
    transmissionEur: transmission,
    acquisitionEur: acquisition,
    resultEur: result,
    lots,
    warnings
  }
}

export function taxYears(positions: Position[]): number[] {
  const years = new Set<number>()
  for (const p of positions) for (const s of p.sales) years.add(Number(s.date.slice(0, 4)))
  return [...years].sort((a, b) => b - a)
}

export function taxReport(positions: Position[], year: number): TaxReport {
  const sales = positions
    .flatMap((p) => p.sales.filter((s) => s.date.startsWith(`${year}-`)).map((s) => saleLine(p, s)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.ticker.localeCompare(b.ticker))
  const complete = sales.filter((s) => s.resultEur !== null)
  const sum = (f: (s: TaxSaleLine) => number): number => round2(complete.reduce((t, s) => t + f(s), 0))
  return {
    year,
    sales,
    totals: {
      transmissionEur: sum((s) => s.transmissionEur as number),
      acquisitionEur: sum((s) => s.acquisitionEur as number),
      gainsEur: sum((s) => Math.max(0, s.resultEur as number)),
      lossesEur: sum((s) => Math.min(0, s.resultEur as number)),
      netEur: sum((s) => s.resultEur as number)
    },
    incomplete: sales.length - complete.length
  }
}
