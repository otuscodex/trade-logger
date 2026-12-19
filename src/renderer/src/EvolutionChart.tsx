import { useEffect, useMemo, useRef, useState } from 'react'
import { LineChart, Loader2 } from 'lucide-react'
import type { Position } from '../../shared/positions'
import { openLots } from '../../shared/positions'
import type { HistoryResult } from '../../shared/history'
import { Card } from './components/ui'
import { formatDate, formatMoney, formatQuantity } from './format'

// Evolución del precio desde la primera compra: cierre diario (Yahoo), precio medio de lo abierto
// como referencia y marcas de cada compra (▲) y venta (▼) a su precio.

export const H = 260
export const PAD = { top: 16, right: 16, bottom: 28, left: 64 }

type Marker = { kind: 'buy' | 'sell'; date: string; price: number; text: string }

export function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(800)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, Math.floor(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

export const t = (iso: string): number => new Date(`${iso}T00:00:00Z`).getTime()

export function niceTicks(min: number, max: number, count = 5): number[] {
  const span = max - min || Math.abs(max) || 1
  const step0 = span / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0
  const ticks: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(Number(v.toFixed(10)))
  return ticks
}

export default function EvolutionChart({ position: p }: { position: Position }) {
  const first = useMemo(() => p.lots.map((l) => l.date).sort()[0], [p])
  const [data, setData] = useState<HistoryResult | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [box, width] = useWidth()

  useEffect(() => {
    if (!first) return
    setData(null)
    window.trades.getHistory(p.ticker, first, p.currency).then(setData)
  }, [p.ticker, first, p.currency])

  const markers: Marker[] = useMemo(() => [
    ...p.lots.map((l) => ({ kind: 'buy' as const, date: l.date, price: l.price, text: `Compra de ${formatQuantity(l.quantity)} a ${formatMoney(l.price, p.currency)}` })),
    ...p.sales.map((s) => ({ kind: 'sell' as const, date: s.date, price: s.price, text: `Venta de ${formatQuantity(s.quantity)} a ${formatMoney(s.price, p.currency)}` }))
  ], [p])

  const open = openLots(p)
  const shares = open.reduce((s, l) => s + l.quantity, 0)
  const avg = shares ? open.reduce((s, l) => s + l.quantity * l.price, 0) / shares : null

  const body = (() => {
    if (!data) return <div className="chart-empty"><Loader2 size={18} className="spin" /> Cargando histórico…</div>
    if (!data.ok) return <div className="chart-empty muted">{data.error}</div>
    if (data.currency && data.currency !== p.currency) {
      return <div className="chart-empty muted">El histórico de Yahoo está en {data.currency} y la posición en {p.currency}; no se puede comparar.</div>
    }
    const pts = data.points
    const x0 = t(pts[0].date)
    const x1 = Math.max(t(pts[pts.length - 1].date), x0 + 86400000)
    const values = [...pts.map((d) => d.close), ...markers.map((m) => m.price), ...(avg ? [avg] : [])]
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
    const path = pts.map((d, i) => `${i ? 'L' : 'M'}${sx(d.date).toFixed(1)},${sy(d.close).toFixed(1)}`).join('')
    const months = Math.max(1, Math.round((x1 - x0) / (30 * 86400000)))
    const xTicks = Array.from({ length: Math.min(6, months + 1) }, (_, i) => new Date(x0 + ((x1 - x0) * i) / Math.min(5, months)).toISOString().slice(0, 10))
    const h = hover !== null ? pts[hover] : null
    const near = h ? markers.filter((m) => m.date === h.date) : []

    const onMove = (e: React.MouseEvent<SVGRectElement>): void => {
      const rect = (e.currentTarget as SVGRectElement).getBoundingClientRect()
      const x = e.clientX - rect.left
      const target = x0 + (x / rect.width) * (x1 - x0)
      let best = 0
      for (let i = 1; i < pts.length; i++) if (Math.abs(t(pts[i].date) - target) < Math.abs(t(pts[best].date) - target)) best = i
      setHover(best)
    }

    return (
      <div className="chart-wrap">
        <svg width={width} height={H} role="img" aria-label={`Evolución de ${p.ticker} desde ${formatDate(first)}`}>
          {ticks.map((v) => (
            <g key={v}>
              <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={sy(v)} y2={sy(v)} />
              <text className="chart-axis" x={PAD.left - 8} y={sy(v)} dy="0.32em" textAnchor="end">{formatMoney(v, p.currency).replace(/,00(?=\D*$)/, '')}</text>
            </g>
          ))}
          {xTicks.map((d) => (
            <text key={d} className="chart-axis" x={sx(d)} y={H - 8} textAnchor="middle">
              {new Date(`${d}T00:00:00Z`).toLocaleDateString('es-ES', { month: 'short', year: '2-digit', timeZone: 'UTC' })}
            </text>
          ))}
          {avg && (
            <g>
              <line className="chart-ref" x1={PAD.left} x2={width - PAD.right} y1={sy(avg)} y2={sy(avg)} />
              <text className="chart-ref-label" x={width - PAD.right - 4} y={sy(avg) - 6} textAnchor="end">Precio medio {formatMoney(avg, p.currency)}</text>
            </g>
          )}
          <path className="chart-line" d={path} />
          {markers.map((m, i) => {
            const cx = sx(m.date)
            const cy = sy(m.price)
            const d = m.kind === 'buy' ? `M${cx},${cy - 6} L${cx + 6},${cy + 5} L${cx - 6},${cy + 5} Z` : `M${cx},${cy + 6} L${cx + 6},${cy - 5} L${cx - 6},${cy - 5} Z`
            return <path key={i} className={`chart-marker ${m.kind}`} d={d}><title>{`${formatDate(m.date)} · ${m.text}`}</title></path>
          })}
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
            <b>{formatDate(h.date)}</b>
            <div>Cierre {formatMoney(h.close, p.currency)}</div>
            {near.map((m, i) => <div key={i} className="muted">{m.kind === 'buy' ? '▲' : '▽'} {m.text}</div>)}
          </div>
        )}
      </div>
    )
  })()

  return (
    <Card className="chart-card">
      <div className="table-toolbar">
        <h2><LineChart size={16} /> Evolución</h2>
        <div className="chart-legend muted small">
          <span><i className="lg-line" /> Cierre diario</span>
          {avg && <span><i className="lg-ref" /> Precio medio de lo abierto</span>}
          <span><i className="lg-buy">▲</i> Compra</span>
          {p.sales.length > 0 && <span><i className="lg-sell">▽</i> Venta</span>}
        </div>
      </div>
      <div ref={box} className="chart-box">{body}</div>
      <p className="muted small table-note">Cierres diarios de Yahoo Finance desde la primera compra.</p>
    </Card>
  )
}
