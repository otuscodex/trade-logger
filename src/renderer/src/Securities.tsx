import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, LineChart, Loader2, Pencil, Plus, Search, ShoppingCart, Sparkles, Trash2, TriangleAlert, Wallet } from 'lucide-react'
import {
  canDeleteSecurity,
  canHideSecurity,
  isOpen,
  isValidIsin,
  kindFromQuoteType,
  normalizeIsin,
  openLots,
  positionOf,
  roundQuantity,
  SECURITY_KIND_LABEL,
  type PositionsFile,
  type Security,
  type SecurityInput,
  type SecurityKind,
  type SecurityPatch
} from '../../shared/positions'
import type { DetailsResult, PriceQuote, PricesState, SecurityListing, SecurityMatch, SecurityOption } from '../../shared/prices'
import type { HistoryResult } from '../../shared/history'
import { Alert, Badge, Button, Card, Dialog, Field } from './components/ui'
import { H, PAD, niceTicks, t, useWidth } from './EvolutionChart'
import { formatDate, formatMoney, formatQuantity } from './format'

// Pantalla de Valores: lo que se sigue en la app (acciones, ETF y ETC), con o sin posición.

export const KINDS: SecurityKind[] = ['stock', 'etf', 'etc']

// Precio en euros de la última cotización guardada de un ticker.
export function eurQuote(prices: PricesState, ticker: string): { price: number; changePct: number | null; quote: PriceQuote } | null {
  const q = prices.quotes[ticker.toUpperCase()]
  if (!q) return null
  const price = q.currency === 'EUR' ? q.price : q.eurPrice
  return typeof price === 'number' && price > 0 ? { price, changePct: q.changePct ?? null, quote: q } : null
}

// Tipo guardado o, si no se sabe, el que da Yahoo.
function kindOf(s: Security, quoteType?: string | null): SecurityKind | null {
  return s.kind ?? kindFromQuoteType(quoteType)
}

function Pct({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className="muted">—</span>
  return <span className={`pct ${value >= 0 ? 'pnl-up' : 'pnl-down'}`}>{value > 0 ? '+' : ''}{value.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %</span>
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Card className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint && <span className="muted small">{hint}</span>}
    </Card>
  )
}

function openShares(data: PositionsFile, securityId: string): number {
  const p = positionOf(data, securityId)
  return p ? roundQuantity(openLots(p).reduce((t, l) => t + l.quantity, 0)) : 0
}

function Situation({ data, security }: { data: PositionsFile; security: Security }) {
  const p = positionOf(data, security.id)
  if (!p) return <span className="muted">Sin operaciones</span>
  if (!isOpen(p)) return <Badge>Cerrada</Badge>
  return <span>{formatQuantity(openShares(data, security.id))} acciones</span>
}

// ---------- Lista ----------

export function SecurityList({
  data, prices, showHidden, onToggleHidden, onOpen, onAdd
}: {
  data: PositionsFile
  prices: PricesState
  showHidden: boolean
  onToggleHidden: () => void
  onOpen: (id: string) => void
  onAdd: () => void
}) {
  const hiddenCount = data.securities.filter((s) => s.hidden).length
  const rows = useMemo(
    () => data.securities
      .filter((s) => showHidden || !s.hidden)
      .sort((a, b) => (a.name || a.ticker).localeCompare(b.name || b.ticker, 'es')),
    [data, showHidden]
  )

  if (data.securities.length === 0) {
    return (
      <Card className="empty">
        <LineChart size={28} className="empty-icon" />
        <h2>Aún no sigues ningún valor</h2>
        <p className="muted">Añade un valor por su ISIN para seguir su precio, ver su gráfica y sus datos básicos. Al registrar una compra, su valor se añade solo.</p>
        <div className="actions">
          <Button onClick={onAdd}><Plus size={16} /> Añadir valor</Button>
        </div>
      </Card>
    )
  }

  return (
    <Card className="table-card">
      <div className="table-toolbar">
        <h2>Valores en seguimiento</h2>
        <div className="header-actions">
          {hiddenCount > 0 && (
            <Button variant="ghost" size="sm" onClick={onToggleHidden}>
              {showHidden ? <><EyeOff size={16} /> No mostrar ocultos</> : <><Eye size={16} /> Mostrar ocultos ({hiddenCount})</>}
            </Button>
          )}
          <Button size="sm" onClick={onAdd}><Plus size={16} /> Añadir valor</Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="muted table-note">Todos tus valores están ocultos.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Valor</th>
              <th>Tipo</th>
              <th>Bolsa</th>
              <th className="num">Precio</th>
              <th className="num">Hoy</th>
              <th className="num">Posición</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const q = eurQuote(prices, s.ticker)
              const k = kindOf(s, q?.quote.quoteType)
              return (
                <tr key={s.id} className="clickable" onClick={() => onOpen(s.id)}>
                  <td>
                    <div className="ticker">{s.name || s.ticker}</div>
                    <div className="muted small">
                      {s.ticker} · {s.isin ?? <Badge tone="warning">ISIN pendiente</Badge>}
                      {s.hidden && <> <Badge>Oculto</Badge></>}
                    </div>
                  </td>
                  <td>{k ? SECURITY_KIND_LABEL[k] : <span className="muted">—</span>}</td>
                  <td>{s.exchange || <span className="muted">—</span>}</td>
                  <td className="num">{q ? formatMoney(q.price, 'EUR') : <span className="muted">sin precio</span>}</td>
                  <td className="num"><Pct value={q?.changePct} /></td>
                  <td className="num"><Situation data={data} security={s} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="muted small table-note">
        Precios en euros de Yahoo Finance, con unos 15 minutos de retraso. Un valor sin operaciones se puede eliminar; uno con operaciones pasadas y sin posición abierta, ocultar.
      </p>
    </Card>
  )
}

// ---------- Detalle ----------

const compact = (n: number, currency: string): string =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(n)

export function SecurityDetail({
  data, security: s, prices, onBack, onEdit, onBuy, onOpenPosition, onHide, onShow, onDelete
}: {
  data: PositionsFile
  security: Security
  prices: PricesState
  onBack: () => void
  onEdit: () => void
  onBuy: () => void
  onOpenPosition: (positionId: string) => void
  onHide: () => void
  onShow: () => void
  onDelete: () => void
}) {
  const [details, setDetails] = useState<DetailsResult | null>(null)
  useEffect(() => {
    setDetails(null)
    window.trades.getDetails(s.ticker).then(setDetails)
  }, [s.ticker])

  const position = positionOf(data, s.id)
  const d = details?.ok ? details.details : null
  const cached = eurQuote(prices, s.ticker)
  const eur = d?.eurPrice ?? cached?.price ?? null
  const k = kindOf(s, d?.quoteType ?? cached?.quote.quoteType)

  return (
    <div className="detail">
      <div className="detail-header">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft size={16} /> Valores</Button>
        <div className="detail-title">
          <h2>{s.name || s.ticker}</h2>
          <Badge>{s.ticker}</Badge>
          {s.exchange && <Badge>{s.exchange}</Badge>}
          {s.isin ? <Badge>{s.isin}</Badge> : <Badge tone="warning">ISIN pendiente</Badge>}
          {k && <Badge tone="info">{SECURITY_KIND_LABEL[k]}</Badge>}
          {s.hidden && <Badge>Oculto</Badge>}
        </div>
        <div className="header-actions">
          <Button variant="ghost" onClick={onEdit} title="Ticker, bolsa, nombre, ISIN y tipo"><Pencil size={16} /> Editar valor</Button>
          {s.hidden ? (
            <Button variant="ghost" onClick={onShow}><Eye size={16} /> Mostrar en la lista</Button>
          ) : canHideSecurity(data, s.id) && (
            <Button variant="ghost" onClick={onHide} title="Tiene operaciones pasadas y ninguna posición abierta"><EyeOff size={16} /> Ocultar</Button>
          )}
          {canDeleteSecurity(data, s.id) && (
            <Button variant="ghost" onClick={onDelete} title="No tiene ninguna operación"><Trash2 size={16} /> Eliminar</Button>
          )}
          {position && (
            <Button variant="outline" onClick={() => onOpenPosition(position.id)}><Wallet size={16} /> Ver posición</Button>
          )}
          <Button onClick={onBuy}><ShoppingCart size={16} /> Comprar</Button>
        </div>
      </div>

      {!s.isin && (
        <Alert tone="warning">Este valor viene de una posición sin ISIN. Complétalo con «Editar valor»: es como lo identifica el bróker.</Alert>
      )}
      {details && !details.ok && <Alert tone="warning">{details.error}</Alert>}

      <div className="stats">
        <Stat label="Precio" value={eur !== null ? formatMoney(eur, 'EUR') : '—'}
          hint={d && d.currency !== 'EUR' && d.price !== null ? `${formatMoney(d.price, d.currency)} en ${d.exchange}` : d?.marketTime ? new Date(d.marketTime).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : details ? undefined : 'Cargando…'} />
        <Stat label="Variación del día" value={<Pct value={d?.changePct ?? cached?.changePct} />}
          hint={d?.change !== null && d?.change !== undefined ? `${d.change > 0 ? '+' : ''}${formatMoney(d.change, d.currency)}` : undefined} />
        <Stat label="Rango de 52 semanas" value={d && d.low52 !== null && d.high52 !== null ? `${formatMoney(d.low52, d.currency)} – ${formatMoney(d.high52, d.currency)}` : '—'}
          hint="Mínimo y máximo de cierre del último año" />
        <Stat label="Bolsa y divisa" value={d ? `${d.exchange || s.exchange || '—'} · ${d.currency}` : s.exchange || '—'} />
        {k === 'stock' ? (
          <>
            <Stat label="Sector" value={d?.sector ?? '—'} hint={d?.industry ?? undefined} />
            <Stat label="Capitalización" value={d?.marketCap ? compact(d.marketCap, d.currency) : '—'} />
          </>
        ) : (
          <Stat label="Categoría" value={d?.category ?? '—'} />
        )}
        <Stat label="Tu posición" value={<Situation data={data} security={s} />}
          hint={position ? `Desde el ${formatDate(position.lots.map((l) => l.date).sort()[0])}` : 'Puedes seguir un valor sin tenerlo'} />
      </div>

      <SecurityChart ticker={s.ticker} />
    </div>
  )
}

// ---------- Gráfica por periodos ----------

type Period = '1M' | '6M' | '1A' | '5A' | 'MAX'
const PERIODS: { id: Period; label: string; months: number | null }[] = [
  { id: '1M', label: '1 mes', months: 1 },
  { id: '6M', label: '6 meses', months: 6 },
  { id: '1A', label: '1 año', months: 12 },
  { id: '5A', label: '5 años', months: 60 },
  { id: 'MAX', label: 'Máximo', months: null }
]

function periodStart(months: number | null): string {
  if (months === null) return '1970-01-01'
  const d = new Date()
  d.setUTCMonth(d.getUTCMonth() - months)
  return d.toISOString().slice(0, 10)
}

export function SecurityChart({ ticker }: { ticker: string }) {
  const [period, setPeriod] = useState<Period>('1A')
  const [data, setData] = useState<HistoryResult | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [box, width] = useWidth()
  const conf = PERIODS.find((p) => p.id === period)!
  const weekly = conf.months === null || conf.months > 12

  useEffect(() => {
    setData(null)
    setHover(null)
    window.trades.getHistory(ticker, periodStart(conf.months), 'EUR', weekly ? '1wk' : '1d').then(setData)
  }, [ticker, period])

  const pts = data?.ok ? data.points : []
  const currency = data?.ok ? data.currency : 'EUR'
  const change = pts.length > 1 ? ((pts[pts.length - 1].close - pts[0].close) / pts[0].close) * 100 : null

  const body = (() => {
    if (!data) return <div className="chart-empty"><Loader2 size={18} className="spin" /> Cargando histórico…</div>
    if (!data.ok) return <div className="chart-empty muted">{data.error}</div>
    if (pts.length < 2) return <div className="chart-empty muted">No hay suficientes datos para este periodo.</div>
    const x0 = t(pts[0].date)
    const x1 = Math.max(t(pts[pts.length - 1].date), x0 + 86400000)
    const values = pts.map((p) => p.close)
    const lo = Math.min(...values)
    const hi = Math.max(...values)
    const margin = (hi - lo) * 0.08 || hi * 0.05 || 1
    const ticks = niceTicks(lo - margin, hi + margin)
    const y0 = Math.min(lo - margin, ticks[0])
    const y1 = Math.max(hi + margin, ticks[ticks.length - 1])
    const iw = width - PAD.left - PAD.right
    const ih = H - PAD.top - PAD.bottom
    const sx = (iso: string): number => PAD.left + ((t(iso) - x0) / (x1 - x0)) * iw
    const sy = (v: number): number => PAD.top + (1 - (v - y0) / (y1 - y0)) * ih
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.date).toFixed(1)},${sy(p.close).toFixed(1)}`).join('')
    const days = (x1 - x0) / 86400000
    const xTicks = Array.from({ length: 6 }, (_, i) => new Date(x0 + ((x1 - x0) * i) / 5).toISOString().slice(0, 10))
    const label = (iso: string): string =>
      new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-ES', days <= 62 ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { month: 'short', year: '2-digit', timeZone: 'UTC' })
    const h = hover !== null ? pts[hover] : null

    const onMove = (e: React.MouseEvent<SVGRectElement>): void => {
      const rect = (e.currentTarget as SVGRectElement).getBoundingClientRect()
      const target = x0 + ((e.clientX - rect.left) / rect.width) * (x1 - x0)
      let best = 0
      for (let i = 1; i < pts.length; i++) if (Math.abs(t(pts[i].date) - target) < Math.abs(t(pts[best].date) - target)) best = i
      setHover(best)
    }

    return (
      <div className="chart-wrap">
        <svg width={width} height={H} role="img" aria-label={`Evolución de ${ticker}, ${conf.label}`}>
          {ticks.map((v) => (
            <g key={v}>
              <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={sy(v)} y2={sy(v)} />
              <text className="chart-axis" x={PAD.left - 8} y={sy(v)} dy="0.32em" textAnchor="end">{formatMoney(v, currency).replace(/,00(?=\D*$)/, '')}</text>
            </g>
          ))}
          {xTicks.map((d) => (
            <text key={d} className="chart-axis" x={sx(d)} y={H - 8} textAnchor="middle">{label(d)}</text>
          ))}
          <path className="chart-line" d={path} />
          {h && (
            <g pointerEvents="none">
              <line className="chart-cross" x1={sx(h.date)} x2={sx(h.date)} y1={PAD.top} y2={PAD.top + ih} />
              <circle className="chart-dot" cx={sx(h.date)} cy={sy(h.close)} r={4} />
            </g>
          )}
          <rect x={PAD.left} y={PAD.top} width={iw} height={ih} fill="transparent" onMouseMove={onMove} onMouseLeave={() => setHover(null)} />
        </svg>
        {h && (
          <div className="chart-tip" style={{ left: Math.min(sx(h.date) + 12, width - 200), top: PAD.top }}>
            <b>{weekly ? `Semana del ${formatDate(h.date)}` : formatDate(h.date)}</b>
            <div>Cierre {formatMoney(h.close, currency)}</div>
          </div>
        )}
      </div>
    )
  })()

  return (
    <Card className="chart-card">
      <div className="table-toolbar">
        <h2><LineChart size={16} /> Evolución {change !== null && <Pct value={change} />}</h2>
        <div className="chips">
          {PERIODS.map((p) => (
            <button key={p.id} type="button" className={`chip ${period === p.id ? 'active' : ''}`} onClick={() => setPeriod(p.id)}>{p.label}</button>
          ))}
        </div>
      </div>
      <div ref={box} className="chart-box">{body}</div>
      <p className="muted small table-note">Cierres {weekly ? 'semanales' : 'diarios'} de Yahoo Finance, en euros.</p>
    </Card>
  )
}

// ---------- Formularios ----------

function KindField({ value, onChange, allowEmpty }: { value: SecurityKind | ''; onChange: (k: SecurityKind | '') => void; allowEmpty?: boolean }) {
  return (
    <Field label="Tipo" hint="Acción, ETF o ETC. Yahoo da los ETC como ETF o como acción: revísalo.">
      <select className="input" value={value} onChange={(e) => onChange(e.target.value as SecurityKind | '')}>
        {(allowEmpty || value === '') && <option value="">Sin indicar</option>}
        {KINDS.map((k) => <option key={k} value={k}>{SECURITY_KIND_LABEL[k]}</option>)}
      </select>
    </Field>
  )
}

const ISIN_ERROR = 'El ISIN no es válido (2 letras, 9 caracteres y un dígito de control).'

// Busca en Yahoo los tickers de un ISIN y comprueba el elegido. Lo usan añadir y editar valor.
function useTickerPicker(initialTicker = '') {
  const [ticker, setTicker] = useState(initialTicker)
  const [found, setFound] = useState<PriceQuote | null>(null)
  const [matches, setMatches] = useState<SecurityMatch[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const check = async (symbol = ticker): Promise<PriceQuote | null> => {
    const s = symbol.trim().toUpperCase()
    if (!s) return null
    setBusy(true)
    const r = await window.trades.lookupTicker(s)
    setBusy(false)
    if (r.ok) {
      setFound(r.quote)
      setTicker(r.quote.symbol)
      setError(null)
      return r.quote
    }
    setFound(null)
    setError(r.error)
    return null
  }

  const search = async (query: string): Promise<void> => {
    if (!query.trim()) return setError('Escribe el ISIN.')
    setBusy(true)
    setMatches(null)
    const r = await window.trades.searchSecurities(query.trim())
    setBusy(false)
    if (r.ok) {
      setMatches(r.matches)
      setError(null)
    } else {
      setError(r.error)
    }
  }

  return { ticker, setTicker, found, setFound, matches, setMatches, busy, error, setError, check, search }
}

function Matches({ matches, onPick }: { matches: SecurityMatch[]; onPick: (m: SecurityMatch) => void }) {
  return (
    <div className="matches span-2">
      <div className="muted small">Elige la bolsa de la que tomar el precio (mejor una en euros, como Xetra o Tradegate):</div>
      <ul>
        {matches.map((m) => (
          <li key={m.symbol}>
            <button type="button" className="link" onClick={() => onPick(m)}>{m.symbol}</button>{' '}
            <span className="muted small">{m.name} · {m.exchange || '—'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Found({ quote }: { quote: PriceQuote }) {
  const eur = quote.currency === 'EUR' ? quote.price : quote.eurPrice ?? null
  return (
    <div className="found span-2">
      <CheckCircle2 size={16} className="step-icon ok" />
      <span>
        <strong>{quote.name || quote.symbol}</strong> · {quote.exchange} · cotiza a {formatMoney(quote.price, quote.currency)}
        {quote.currency !== 'EUR' && eur ? <> (≈ {formatMoney(eur, 'EUR')})</> : null}
      </span>
    </div>
  )
}

// Opciones de una búsqueda por nombre: cada valor con su ISIN (comprobado o no) y sus bolsas.
function NameOptions({ options, note, onPick, onShowAll }: { options: SecurityOption[]; note: string | null; onPick: (o: SecurityOption, l: SecurityListing) => void; onShowAll?: () => void }) {
  return (
    <div className="matches span-2">
      <div className="muted small">
        {options.length === 1 ? 'He encontrado este valor. Pulsa la bolsa de la que tomar el precio:' : 'Elige el valor y la bolsa de la que tomar el precio:'}
      </div>
      {note && <div className="muted small">{note}</div>}
      <ul className="options">
        {options.map((o, i) => (
          <li key={`${o.isin ?? 'x'}-${i}`}>
            <div>
              <strong>{o.name || o.listings[0]?.symbol}</strong>{' '}
              <span className="muted small">
                {o.isin ? <>{o.isin} {o.verified ? <Badge tone="success">ISIN comprobado</Badge> : <Badge tone="warning">sin comprobar</Badge>}</> : <Badge tone="warning">ISIN por escribir</Badge>}
                {' '}{kindFromQuoteType(o.quoteType) ? SECURITY_KIND_LABEL[kindFromQuoteType(o.quoteType)!] : ''}
              </span>
            </div>
            <div className="chips">
              {o.listings.map((l, j) => (
                <button key={l.symbol} type="button" className={`chip ${j === 0 ? 'active' : ''}`} onClick={() => onPick(o, l)} title={j === 0 ? 'Recomendada: cotiza en euros' : undefined}>
                  {l.symbol} · {l.exchange || '—'}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {onShowAll && <button type="button" className="link small" onClick={onShowAll}>No es este: ver todas las opciones</button>}
    </div>
  )
}

// Si el intérprete pide un valor y solo hay uno con el ISIN comprobado, está claro: se ofrece solo
// ese, en su bolsa recomendada, para confirmarlo con un clic.
function clearChoice(options: SecurityOption[]): SecurityOption | null {
  const verified = options.filter((o) => o.verified)
  return verified.length === 1 ? { ...verified[0], listings: verified[0].listings.slice(0, 1) } : null
}

export function AddSecurityDialog({
  error, initialQuery, fromAssistant, onClose, onSubmit
}: {
  error: string | null
  initialQuery?: string // al venir del intérprete: se busca al abrir
  fromAssistant?: boolean
  onClose: () => void
  onSubmit: (input: SecurityInput) => Promise<void>
}) {
  const [query, setQuery] = useState(initialQuery ?? '')
  const [options, setOptions] = useState<SecurityOption[] | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [showAll, setShowAll] = useState(!fromAssistant)
  const [isin, setIsin] = useState('')
  const [name, setName] = useState('')
  const [exchange, setExchange] = useState('')
  const [kind, setKind] = useState<SecurityKind | ''>('')
  const picker = useTickerPicker()
  const [local, setLocal] = useState<string | null>(null)

  const applyQuote = (q: PriceQuote | null): void => {
    if (!q) return
    setName(q.name)
    setExchange(q.exchange)
    const k = kindFromQuoteType(q.quoteType)
    if (k) setKind((prev) => prev || k)
  }

  // Un ISIN busca sus tickers; cualquier otra cosa, valores por nombre (con el ISIN que propone Claude).
  const search = async (text = query): Promise<void> => {
    const q = text.trim()
    if (!q) return setLocal('Escribe el ISIN o el nombre del valor.')
    setLocal(null)
    setOptions(null)
    picker.setMatches(null)
    if (text !== initialQuery) setShowAll(true)
    if (isValidIsin(q)) {
      setIsin(normalizeIsin(q))
      return picker.search(normalizeIsin(q))
    }
    setSearching(true)
    const r = await window.trades.searchByName(q)
    setSearching(false)
    if (r.ok) {
      setOptions(r.options)
      setNote(r.note)
    } else {
      setLocal(r.error)
    }
  }

  useEffect(() => {
    if (initialQuery?.trim()) search(initialQuery)
  }, [])

  const pickListing = async (o: SecurityOption, l: SecurityListing): Promise<void> => {
    setOptions(null)
    setIsin(o.isin ?? '')
    if (!o.isin) setLocal('Escribe el ISIN de este valor: no he podido comprobarlo.')
    const k = kindFromQuoteType(o.quoteType)
    if (k) setKind(k)
    picker.setTicker(l.symbol)
    applyQuote(await picker.check(l.symbol))
  }

  const pick = async (m: SecurityMatch): Promise<void> => {
    picker.setMatches(null)
    picker.setTicker(m.symbol)
    applyQuote(await picker.check(m.symbol))
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!isValidIsin(isin)) return setLocal(isin.trim() ? ISIN_ERROR : 'Falta el ISIN del valor.')
    if (!picker.ticker.trim()) return setLocal('Elige de qué bolsa sale el precio: busca el valor o escribe el ticker.')
    if (!kind) return setLocal('Elige el tipo de valor.')
    setLocal(null)
    await onSubmit({ isin: normalizeIsin(isin), ticker: picker.ticker, exchange, name, kind })
  }

  const busy = searching || picker.busy
  const message = local ?? picker.error ?? error
  return (
    <form onSubmit={submit}>
      <Dialog
        title="Añadir valor"
        description="El valor pasa a estar en seguimiento: la app le actualiza el precio y te muestra su gráfica y sus datos básicos, aunque no lo tengas."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Añadir valor</Button>
          </>
        }
      >
        {fromAssistant && <div className="assistant-note"><Sparkles size={14} /> Propuesta del intérprete: elige el valor y revisa los datos antes de añadirlo.</div>}
        {message && <Alert>{message}</Alert>}
        <div className="form-grid">
          <div className="span-2">
            <Field label="Buscar" hint="Por ISIN, si lo tienes (precisión total), o por nombre: te muestro los que más se parecen.">
              <div className="input-with-action">
                <input
                  className="input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }}
                  autoFocus
                  placeholder="Tesla o US88160R1014"
                  maxLength={40}
                />
                <Button type="button" variant="secondary" size="sm" onClick={() => search()} disabled={busy || !query.trim()}>
                  {busy ? <Loader2 size={14} className="spin" /> : <Search size={14} />} Buscar
                </Button>
              </div>
            </Field>
          </div>
          {searching && <div className="muted small span-2"><Loader2 size={14} className="spin" /> Buscando y comprobando el ISIN…</div>}
          {options && (() => {
            const clear = showAll ? null : clearChoice(options)
            return clear
              ? <NameOptions options={[clear]} note={null} onPick={pickListing} onShowAll={options.length > 1 || options[0].listings.length > 1 ? () => setShowAll(true) : undefined} />
              : <NameOptions options={options} note={note} onPick={pickListing} />
          })()}
          {picker.matches && <Matches matches={picker.matches} onPick={pick} />}
          {picker.found && <Found quote={picker.found} />}
          <Field label="ISIN" hint="El código de 12 caracteres que identifica el valor en el bróker.">
            <input className="input" value={isin} onChange={(e) => setIsin(e.target.value.toUpperCase())} maxLength={14} placeholder="US88160R1014" />
          </Field>
          <Field label="Ticker de Yahoo Finance" hint="De aquí sale el precio. Fuera de EE. UU. lleva sufijo: TL0.DE, SAN.MC…">
            <div className="input-with-action">
              <input
                className="input"
                value={picker.ticker}
                onChange={(e) => { picker.setTicker(e.target.value.toUpperCase()); picker.setFound(null) }}
                onKeyDown={async (e) => { if (e.key === 'Enter') { e.preventDefault(); applyQuote(await picker.check()) } }}
                placeholder="TL0.DE"
              />
              <Button type="button" variant="secondary" size="sm" onClick={async () => applyQuote(await picker.check())} disabled={busy || !picker.ticker.trim()}>
                {picker.busy ? <Loader2 size={14} className="spin" /> : <Search size={14} />} Comprobar
              </Button>
            </div>
          </Field>
          <Field label="Nombre">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Bolsa">
            <input className="input" value={exchange} onChange={(e) => setExchange(e.target.value)} disabled={Boolean(picker.found)} />
          </Field>
          <KindField value={kind} onChange={setKind} />
        </div>
      </Dialog>
    </form>
  )
}

export function EditSecurityDialog({
  security: s, error, onClose, onSubmit
}: {
  security: Security
  error: string | null
  onClose: () => void
  onSubmit: (patch: SecurityPatch) => Promise<void>
}) {
  const picker = useTickerPicker(s.ticker)
  const [exchange, setExchange] = useState(s.exchange)
  const [name, setName] = useState(s.name)
  const [isin, setIsin] = useState(s.isin ?? '')
  const [kind, setKind] = useState<SecurityKind | ''>(s.kind ?? '')
  const [local, setLocal] = useState<string | null>(null)

  const check = async (symbol?: string): Promise<void> => {
    if ((symbol ?? picker.ticker).trim().toUpperCase() === s.ticker && !symbol) return
    const q = await picker.check(symbol)
    if (q) setExchange(q.exchange)
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!picker.ticker.trim()) return setLocal('Falta el ticker.')
    if (s.isin && !isin.trim()) return setLocal('El ISIN es obligatorio.')
    if (isin.trim() && !isValidIsin(isin)) return setLocal(ISIN_ERROR)
    setLocal(null)
    await onSubmit({ ticker: picker.ticker, exchange, name, isin: isin.trim() ? normalizeIsin(isin) : null, kind: kind || null })
  }

  const message = local ?? picker.error ?? error
  return (
    <form onSubmit={submit}>
      <Dialog
        title={`Editar ${s.name || s.ticker}`}
        description="Cambiar el ticker solo cambia de dónde sale el precio: tus lotes y ventas no cambian. Quedará anotado en el historial."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Guardar cambios</Button>
          </>
        }
      >
        {message && <Alert>{message}</Alert>}
        {!s.isin && <Alert tone="warning"><TriangleAlert size={14} /> Este valor no tiene ISIN todavía: complétalo para que quede identificado.</Alert>}
        <div className="form-grid">
          <Field label="ISIN">
            <div className="input-with-action">
              <input className="input" value={isin} onChange={(e) => setIsin(e.target.value.toUpperCase())} maxLength={14} placeholder="ISIN pendiente" autoFocus={!s.isin} />
              <Button type="button" variant="secondary" size="sm" onClick={() => isValidIsin(isin) ? picker.search(normalizeIsin(isin)) : setLocal(ISIN_ERROR)} disabled={picker.busy || !isin.trim()}>
                {picker.busy ? <Loader2 size={14} className="spin" /> : <Search size={14} />} Buscar
              </Button>
            </div>
          </Field>
          <Field label="Ticker de Yahoo Finance">
            <div className="input-with-action">
              <input className="input" value={picker.ticker} onChange={(e) => { picker.setTicker(e.target.value.toUpperCase()); picker.setFound(null) }} onBlur={() => check()} autoFocus={Boolean(s.isin)} />
              <Button type="button" variant="secondary" size="sm" onClick={() => check()} disabled={picker.busy || !picker.ticker.trim()}>
                {picker.busy ? <Loader2 size={14} className="spin" /> : <Search size={14} />} Comprobar
              </Button>
            </div>
          </Field>
          {picker.matches && <Matches matches={picker.matches} onPick={(m) => { picker.setMatches(null); picker.setTicker(m.symbol); check(m.symbol) }} />}
          {picker.found && <Found quote={picker.found} />}
          <Field label="Bolsa">
            <input className="input" value={exchange} onChange={(e) => setExchange(e.target.value)} disabled={Boolean(picker.found)} />
          </Field>
          <Field label="Nombre">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <KindField value={kind} onChange={setKind} allowEmpty={!s.kind} />
        </div>
      </Dialog>
    </form>
  )
}
