// Formato y lectura de números al estilo español (coma decimal).

export function formatMoney(value: number, currency: string): string {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(value)
}

export function formatQuantity(value: number): string {
  return new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 }).format(value)
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function today(): string {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

// Acepta «182,50», «182.50», «1.234,5» y «1 234,5». Devuelve NaN si no es un número.
export function parseNumber(raw: string): number {
  let s = raw.trim().replace(/\s/g, '')
  if (!s) return NaN
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : NaN
}

export function numberToInput(value: number): string {
  return String(value).replace('.', ',')
}
