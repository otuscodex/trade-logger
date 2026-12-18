import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

// Árbol navegable de solo lectura para ver un JSON de forma legible.

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function readableDate(s: string): string | null {
  if (DATE.test(s)) return new Date(`${s}T00:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
  if (DATETIME.test(s)) {
    const d = new Date(s)
    if (!Number.isNaN(d.getTime())) return d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })
  }
  return null
}

// Etiqueta que ayuda a reconocer un elemento de una lista (por ejemplo, el ticker de una posición).
function hint(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const o = value as Record<string, unknown>
  const parts = [o.ticker ?? o.symbol, o.date ?? o.at, o.kind].filter((x) => typeof x === 'string') as string[]
  return parts.length ? parts.join(' · ') : null
}

function count(value: object): string {
  const n = Array.isArray(value) ? value.length : Object.keys(value).length
  if (Array.isArray(value)) return n === 1 ? '1 elemento' : `${n} elementos`
  return n === 1 ? '1 campo' : `${n} campos`
}

function Leaf({ value }: { value: unknown }) {
  if (value === null) return <span className="jt-null">null</span>
  if (typeof value === 'boolean') return <span className="jt-bool">{value ? 'true' : 'false'}</span>
  if (typeof value === 'number') return <span className="jt-num">{value.toLocaleString('es-ES', { maximumFractionDigits: 10 })}</span>
  const s = String(value)
  const d = readableDate(s)
  return (
    <span className="jt-str">
      «{s}»{d && <span className="jt-date"> {d}</span>}
    </span>
  )
}

function Node({ name, value, depth }: { name: string; value: unknown; depth: number }) {
  const isBranch = value !== null && typeof value === 'object'
  const [open, setOpen] = useState(depth < 1)
  if (!isBranch) {
    return (
      <div className="jt-row" style={{ paddingLeft: depth * 18 + 18 }}>
        <span className="jt-key">{name}</span>: <Leaf value={value} />
      </div>
    )
  }
  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value as object)
  const h = hint(value)
  return (
    <div>
      <button type="button" className="jt-row jt-branch" style={{ paddingLeft: depth * 18 }} onClick={() => setOpen((o) => !o)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span className="jt-key">{name}</span>
        {h && <span className="jt-hint">{h}</span>}
        <span className="jt-count">{count(value as object)}</span>
      </button>
      {open && entries.map(([k, v]) => <Node key={k} name={k} value={v} depth={depth + 1} />)}
    </div>
  )
}

export default function JsonTree({ name, value }: { name: string; value: unknown }) {
  return (
    <div className="json-tree">
      <Node name={name} value={value} depth={0} />
    </div>
  )
}
