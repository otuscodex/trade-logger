import { app } from 'electron'
import type { FigiRow } from '../shared/markets'

// Cliente de OpenFIGI (api.openfigi.com, de Bloomberg): gratis y sin clave. Sin clave admite
// 25 consultas de ISIN por minuto (hasta 10 ISIN en cada una) y 5 búsquedas por texto por minuto.
// Lo que se envía: el ISIN o el texto buscado; nada de los datos del usuario.

const BASE = 'https://api.openfigi.com/v3'

export class FigiError extends Error {}

async function post(path: string, body: unknown): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': `TradeLogger/${app.getVersion()}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000)
    })
  } catch (err) {
    console.error('[openfigi]', err)
    throw new FigiError('No se pudo consultar OpenFIGI. Revisa la conexión.')
  }
  if (res.status === 429) throw new FigiError('OpenFIGI admite pocas búsquedas por minuto sin clave. Espera un minuto y vuelve a probar.')
  if (!res.ok) {
    console.error('[openfigi]', res.status, await res.text().catch(() => ''))
    throw new FigiError('OpenFIGI no ha podido responder. Prueba de nuevo en un rato.')
  }
  return res.json()
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

function toRow(x: Record<string, unknown>): FigiRow | null {
  const figi = str(x['figi'])
  if (!figi) return null
  return {
    figi,
    name: str(x['name']),
    ticker: str(x['ticker']),
    exchCode: str(x['exchCode']),
    compositeFIGI: str(x['compositeFIGI']),
    shareClassFIGI: str(x['shareClassFIGI']),
    securityType: str(x['securityType']),
    securityType2: str(x['securityType2']),
    marketSector: str(x['marketSector'])
  }
}

const rows = (data: unknown): FigiRow[] =>
  Array.isArray(data) ? data.map((x) => toRow(x as Record<string, unknown>)).filter((r): r is FigiRow => r !== null) : []

// Todas las cotizaciones de renta variable de cada ISIN (como mucho 10 por llamada). Un ISIN que no
// existe da una lista vacía.
export async function mapIsins(isins: string[]): Promise<Map<string, FigiRow[]>> {
  const list = [...new Set(isins)].slice(0, 10)
  const out = new Map<string, FigiRow[]>()
  if (list.length === 0) return out
  const res = await post('/mapping', list.map((idValue) => ({ idType: 'ID_ISIN', idValue, marketSecDes: 'Equity' })))
  if (!Array.isArray(res)) throw new FigiError('OpenFIGI ha dado una respuesta que no entiendo.')
  list.forEach((isin, i) => out.set(isin, rows((res[i] as { data?: unknown } | undefined)?.data)))
  return out
}

// Búsqueda por texto en renta variable: la primera página (hasta 100 cotizaciones).
export async function searchText(query: string): Promise<FigiRow[]> {
  const res = (await post('/search', { query, marketSecDes: 'Equity' })) as { data?: unknown }
  return rows(res?.data)
}
