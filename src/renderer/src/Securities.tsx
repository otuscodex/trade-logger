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

// Resultados de una búsqueda: cada valor con su ISIN comprobado y sus bolsas, la recomendada primero.
function SearchResults({ options, onPick, onShowAll }: { options: SecurityOption[]; onPick: (o: SecurityOption, l: SecurityListing) => void; onShowAll?: () => void }) {
  return (
    <div className="matches">
      <div className="muted small">
        {options.length === 1 ? 'Pulsa la bolsa de la que tomar el precio:' : 'Elige el valor y la bolsa de la que tomar el precio:'}
      </div>
      <ul className="options">
        {options.map((o) => (
          <li key={o.isin ?? o.name}>
            <div>
              <strong>{o.name || o.listings[0]?.symbol}</strong>{' '}
              <span className="muted small">
                {o.isin}{kindFromQuoteType(o.quoteType) ? ` · ${SECURITY_KIND_LABEL[kindFromQuoteType(o.quoteType)!]}` : ''}
              </span>
            </div>
            <div className="chips">
              {o.listings.map((l, j) => (
                <button key={l.symbol} type="button" className={`chip ${j === 0 ? 'active' : ''}`} onClick={() => onPick(o, l)} title={j === 0 ? 'Recomendada para el precio en euros' : undefined}>
                  {l.symbol} · {l.exchange || '—'}{j === 0 ? ' (recomendada)' : ''}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {onShowAll && <button type="button" className="link small" onClick={onShowAll}>No es este: ver todas las opciones</button>}
      <div className="muted small">¿No aparece el que buscas? Localiza su ISIN y búscalo por ISIN.</div>
    </div>
  )
}

// Si el intérprete pide un valor y solo hay uno, está claro: se ofrece solo ese, en su bolsa
// recomendada, para confirmarlo con un clic.
function clearChoice(options: SecurityOption[]): SecurityOption | null {
  return options.length === 1 ? { ...options[0], listings: options[0].listings.slice(0, 1) } : null
}

type Chosen = { option: SecurityOption; listing: SecurityListing; quote: PriceQuote }

// Añadir valor, asistido: se busca por nombre o ISIN, se pulsa un resultado y todo se rellena solo.
// Solo se ofrecen valores completos (con ISIN comprobado); los campos no se ven hasta elegir.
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
  const [busy, setBusy] = useState<'search' | 'pick' | null>(null)
  const [showAll, setShowAll] = useState(!fromAssistant)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [kind, setKind] = useState<SecurityKind | ''>('')
  const [local, setLocal] = useState<string | null>(null)

  const search = async (text = query): Promise<void> => {
    const q = text.trim()
    if (!q) return setLocal('Escribe el nombre del valor o su ISIN.')
    if (text !== initialQuery) setShowAll(true)
    setLocal(null)
    setOptions(null)
    setChosen(null)
    setBusy('search')
    const r = await window.trades.searchByName(q)
    setBusy(null)
    if (r.ok) setOptions(r.options)
    else setLocal(r.error)
  }

  useEffect(() => {
    if (initialQuery?.trim()) search(initialQuery)
  }, [])

  const pick = async (option: SecurityOption, listing: SecurityListing): Promise<void> => {
    setLocal(null)
    setBusy('pick')
    const r = await window.trades.lookupTicker(listing.symbol)
    setBusy(null)
    if (!r.ok) return setLocal(`No consigo el precio de ${listing.symbol} en esa bolsa. Prueba con otra.`)
    setChosen({ option, listing, quote: r.quote })
    setKind(kindFromQuoteType(option.quoteType) ?? kindFromQuoteType(r.quote.quoteType) ?? '')
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!chosen || !chosen.option.isin) return setLocal('Busca el valor y pulsa la bolsa de la que tomar el precio.')
    if (!kind) return setLocal('Elige el tipo de valor.')
    setLocal(null)
    await onSubmit({
      isin: chosen.option.isin,
      ticker: chosen.quote.symbol,
      exchange: chosen.quote.exchange || chosen.listing.exchange,
      name: chosen.quote.name || chosen.option.name,
      kind
    })
  }

  const message = local ?? error
  const shown = options && !chosen ? (showAll ? null : clearChoice(options)) : null
  const eur = chosen ? (chosen.quote.currency === 'EUR' ? chosen.quote.price : chosen.quote.eurPrice ?? null) : null
  return (
    <form onSubmit={submit}>
      <Dialog
        title="Añadir valor"
        description="Búscalo por nombre o por ISIN y pulsa el que quieres: el resto lo relleno yo."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={!chosen || !kind}>Añadir valor</Button>
          </>
        }
      >
        {fromAssistant && <div className="assistant-note"><Sparkles size={14} /> Propuesta del intérprete: pulsa el valor para confirmarlo.</div>}
        {message && <Alert tone="warning">{message}</Alert>}
        <div className="input-with-action">
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search() } }}
            autoFocus
            placeholder="Tesla, iShares Core MSCI World… o su ISIN"
            maxLength={40}
            aria-label="Nombre o ISIN del valor"
          />
          <Button type="button" variant="secondary" size="sm" onClick={() => search()} disabled={busy !== null || !query.trim()}>
            {busy === 'search' ? <Loader2 size={14} className="spin" /> : <Search size={14} />} Buscar
          </Button>
        </div>
        {busy === 'search' && <p className="muted small"><Loader2 size={14} className="spin" /> Buscando y comprobando el ISIN…</p>}
        {busy === 'pick' && <p className="muted small"><Loader2 size={14} className="spin" /> Consultando el precio…</p>}
        {options && !chosen && (shown
          ? <SearchResults options={[shown]} onPick={pick} onShowAll={options[0].listings.length > 1 ? () => setShowAll(true) : undefined} />
          : <SearchResults options={options} onPick={pick} />)}
        {chosen && (
          <div className="chosen">
            <div className="found">
              <CheckCircle2 size={16} className="step-icon ok" />
              <span>
                <strong>{chosen.quote.name || chosen.option.name}</strong> · {chosen.option.isin}
                <br />
                <span className="muted small">
                  {chosen.quote.symbol} · {chosen.quote.exchange || chosen.listing.exchange}
                  {eur !== null ? ` · cotiza a ${formatMoney(eur, 'EUR')}` : ''}
                </span>
              </span>
            </div>
            <div className="form-grid">
              <KindField value={kind} onChange={setKind} />
            </div>
            <button type="button" className="link small" onClick={() => setChosen(null)}>Elegir otro</button>
          </div>
        )}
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
