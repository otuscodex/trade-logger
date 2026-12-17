import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, History, Home, Pencil, Plus, ShoppingCart, Trash2, TrendingDown, Undo2, Wallet } from 'lucide-react'
import type { PositionsResult } from '../../main/positions'
import {
  CURRENCIES,
  isOpen,
  lastSale,
  lotCost,
  lotsInFifoOrder,
  openLots,
  saleResult,
  summarize,
  type BuyInput,
  type HistoryEntry,
  type Lot,
  type Position,
  type PositionsFile,
  type SellInput
} from '../../shared/positions'
import { Alert, Badge, Button, Card, Dialog, Field } from './components/ui'
import { formatDate, formatMoney, formatQuantity, numberToInput, parseNumber, today } from './format'
import logo from './assets/logo.svg'

type DialogState =
  | { kind: 'buy'; position?: Position }
  | { kind: 'sell'; position: Position }
  | { kind: 'edit-lot'; position: Position; lot: Lot }
  | { kind: 'confirm'; title: string; text: string; confirm: string; action: () => Promise<PositionsResult> }
  | null

type View = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'history' }

export default function Positions({ onHome }: { onHome: () => void }) {
  const api = window.trades
  const [data, setData] = useState<PositionsFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>({ kind: 'list' })
  const [showClosed, setShowClosed] = useState(false)
  const [dialog, setDialog] = useState<DialogState>(null)

  const apply = (result: PositionsResult): boolean => {
    if (result.ok) {
      setData(result.data)
      setError(null)
      return true
    }
    setError(result.error)
    return false
  }

  useEffect(() => {
    api.listPositions().then(apply)
  }, [])

  const close = (): void => {
    setDialog(null)
    setError(null)
  }
  const submit = async (p: Promise<PositionsResult>): Promise<void> => {
    if (apply(await p)) setDialog(null)
  }

  const selected = view.kind === 'detail' ? data?.positions.find((p) => p.id === view.id) ?? null : null

  return (
    <div className="page">
      <header className="header header-app">
        <img src={logo} alt="" width={40} height={40} />
        <div>
          <h1>Trade Logger</h1>
          <p className="muted">Posiciones por lotes, vendidas siempre en orden FIFO.</p>
        </div>
        <div className="header-actions">
          <Button variant="ghost" size="sm" onClick={onHome}>
            <Home size={16} /> Inicio
          </Button>
          <Button onClick={() => setDialog({ kind: 'buy' })}>
            <Plus size={16} /> Nueva compra
          </Button>
        </div>
      </header>

      <nav className="tabs">
        <button className={`tab ${view.kind !== 'history' ? 'active' : ''}`} onClick={() => setView({ kind: 'list' })}>
          <Wallet size={16} /> Posiciones
        </button>
        <button className={`tab ${view.kind === 'history' ? 'active' : ''}`} onClick={() => setView({ kind: 'history' })}>
          <History size={16} /> Historial
        </button>
      </nav>

      {error && !dialog && <Alert>{error}</Alert>}

      {!data ? null : view.kind === 'history' ? (
        <HistoryView entries={data.history} />
      ) : selected ? (
        <PositionDetail
          position={selected}
          onBack={() => setView({ kind: 'list' })}
          onBuyMore={() => setDialog({ kind: 'buy', position: selected })}
          onSell={() => setDialog({ kind: 'sell', position: selected })}
          onEditLot={(lot) => setDialog({ kind: 'edit-lot', position: selected, lot })}
          onDeleteLot={(lot) =>
            setDialog({
              kind: 'confirm',
              title: 'Borrar lote',
              text: `Se borrará la compra del ${formatDate(lot.date)} de ${lot.quantity} acciones de ${selected.ticker}. Quedará anotado en el historial.`,
              confirm: 'Borrar',
              action: () => api.deleteLot(selected.id, lot.id)
            })
          }
          onUndoSale={() =>
            setDialog({
              kind: 'confirm',
              title: 'Deshacer la última venta',
              text: 'Los lotes de esa venta volverán a estar abiertos. Quedará anotado en el historial.',
              confirm: 'Deshacer venta',
              action: () => api.undoLastSale(selected.id)
            })
          }
        />
      ) : (
        <PositionList
          positions={data.positions}
          showClosed={showClosed}
          onToggleClosed={() => setShowClosed((v) => !v)}
          onOpen={(id) => setView({ kind: 'detail', id })}
          onBuy={() => setDialog({ kind: 'buy' })}
        />
      )}

      {dialog?.kind === 'buy' && (
        <BuyDialog position={dialog.position} error={error} onClose={close} onSubmit={(i) => submit(api.buy(i))} />
      )}
      {dialog?.kind === 'sell' && (
        <SellDialog position={dialog.position} error={error} onClose={close} onSubmit={(i) => submit(api.sell(i))} />
      )}
      {dialog?.kind === 'edit-lot' && (
        <EditLotDialog
          position={dialog.position}
          lot={dialog.lot}
          error={error}
          onClose={close}
          onSubmit={(patch) => submit(api.updateLot(dialog.position.id, dialog.lot.id, patch))}
        />
      )}
      {dialog?.kind === 'confirm' && (
        <Dialog
          title={dialog.title}
          description={dialog.text}
          onClose={close}
          footer={
            <>
              <Button variant="outline" onClick={close}>Cancelar</Button>
              <Button
                variant="destructive"
                onClick={async () => {
                  const result = await dialog.action()
                  if (apply(result) && result.ok) {
                    setDialog(null)
                    if (view.kind === 'detail' && !result.data.positions.some((x) => x.id === view.id)) {
                      setView({ kind: 'list' })
                    }
                  }
                }}
              >
                {dialog.confirm}
              </Button>
            </>
          }
        >
          {error && <Alert>{error}</Alert>}
        </Dialog>
      )}
    </div>
  )
}

function Pnl({ value, currency }: { value: number; currency: string }) {
  if (Math.abs(value) < 1e-9) return <span className="muted">{formatMoney(0, currency)}</span>
  return <span className={value > 0 ? 'pnl-up' : 'pnl-down'}>{value > 0 ? '+' : ''}{formatMoney(value, currency)}</span>
}

// ---------- Lista ----------

function PositionList({
  positions, showClosed, onToggleClosed, onOpen, onBuy
}: {
  positions: Position[]
  showClosed: boolean
  onToggleClosed: () => void
  onOpen: (id: string) => void
  onBuy: () => void
}) {
  const rows = useMemo(
    () =>
      positions
        .filter((p) => showClosed || isOpen(p))
        .map((p) => ({ p, s: summarize(p) }))
        .sort((a, b) => a.p.ticker.localeCompare(b.p.ticker)),
    [positions, showClosed]
  )
  const closedCount = positions.filter((p) => !isOpen(p)).length

  if (positions.length === 0) {
    return (
      <Card className="empty">
        <ShoppingCart size={28} className="empty-icon" />
        <h2>Aún no tienes posiciones</h2>
        <p className="muted">Registra tu primera compra para empezar.</p>
        <Button onClick={onBuy}><Plus size={16} /> Nueva compra</Button>
      </Card>
    )
  }

  return (
    <Card className="table-card">
      <div className="table-toolbar">
        <h2>{showClosed ? 'Todas las posiciones' : 'Posiciones abiertas'}</h2>
        {closedCount > 0 && (
          <Button variant="ghost" size="sm" onClick={onToggleClosed}>
            {showClosed ? 'Ocultar cerradas' : `Mostrar cerradas (${closedCount})`}
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="muted table-note">No tienes posiciones abiertas.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Valor</th>
              <th>Bolsa</th>
              <th className="num">Lotes</th>
              <th className="num">Acciones</th>
              <th className="num">Precio medio</th>
              <th className="num">Coste abierto</th>
              <th className="num">Realizado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, s }) => (
              <tr key={p.id} className="clickable" onClick={() => onOpen(p.id)}>
                <td>
                  <div className="ticker">{p.ticker}</div>
                  {p.name && <div className="muted small">{p.name}</div>}
                </td>
                <td><span className="muted">{p.exchange || '—'}</span> <Badge>{p.currency}</Badge></td>
                <td className="num">{s.openLots > 0 ? s.openLots : <Badge>Cerrada</Badge>}</td>
                <td className="num">{s.openShares > 0 ? formatQuantity(s.openShares) : '—'}</td>
                <td className="num">{s.openShares > 0 ? formatMoney(s.averagePrice, p.currency) : '—'}</td>
                <td className="num">{s.openShares > 0 ? formatMoney(s.openCost, p.currency) : '—'}</td>
                <td className="num">{p.sales.length ? <Pnl value={s.realized} currency={p.currency} /> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted small table-note">Los precios actuales y la evolución de cada lote llegarán en la próxima versión.</p>
    </Card>
  )
}

// ---------- Detalle ----------

function PositionDetail({
  position: p, onBack, onBuyMore, onSell, onEditLot, onDeleteLot, onUndoSale
}: {
  position: Position
  onBack: () => void
  onBuyMore: () => void
  onSell: () => void
  onEditLot: (lot: Lot) => void
  onDeleteLot: (lot: Lot) => void
  onUndoSale: () => void
}) {
  const s = summarize(p)
  const lots = lotsInFifoOrder(p)
  const nextToSell = openLots(p)[0]?.id
  const sales = [...p.sales].sort((a, b) => b.date.localeCompare(a.date))
  const last = lastSale(p)

  return (
    <div className="detail">
      <div className="detail-header">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft size={16} /> Posiciones</Button>
        <div className="detail-title">
          <h2>{p.ticker}</h2>
          {p.name && <span className="muted">{p.name}</span>}
          {p.exchange && <Badge>{p.exchange}</Badge>}
          <Badge>{p.currency}</Badge>
        </div>
        <div className="header-actions">
          <Button variant="outline" onClick={onSell} disabled={s.openLots === 0}>
            <TrendingDown size={16} /> Vender lotes
          </Button>
          <Button onClick={onBuyMore}><Plus size={16} /> Comprar más</Button>
        </div>
      </div>

      <div className="stats">
        <Stat label="Lotes abiertos" value={`${s.openLots}`} hint={`${formatQuantity(s.openShares)} acciones`} />
        <Stat label="Precio medio" value={s.openShares ? formatMoney(s.averagePrice, p.currency) : '—'} />
        <Stat label="Coste abierto" value={s.openShares ? formatMoney(s.openCost, p.currency) : '—'}
          hint={`Con comisiones de compra. Venta prevista: ${formatMoney(s.expectedSellFees, p.currency)}`} />
        <Stat label="Resultado realizado" value={p.sales.length ? <Pnl value={s.realized} currency={p.currency} /> : '—'}
          hint="Ventas menos coste y comisiones" />
      </div>

      <Card className="table-card">
        <div className="table-toolbar"><h2>Lotes</h2><span className="muted small">En orden FIFO: se venden de arriba abajo.</span></div>
        <table className="table">
          <thead>
            <tr>
              <th>Compra</th>
              <th className="num">Acciones</th>
              <th className="num">Precio</th>
              <th className="num">Comisión compra</th>
              <th className="num">Coste</th>
              <th className="num">Comisión venta prevista</th>
              {p.currency !== 'EUR' && <th className="num">Tipo BCE</th>}
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lots.map((lot) => {
              const sale = lot.saleId ? p.sales.find((x) => x.id === lot.saleId) : undefined
              return (
                <tr key={lot.id} className={sale ? 'row-closed' : ''}>
                  <td>{formatDate(lot.date)}</td>
                  <td className="num">{formatQuantity(lot.quantity)}</td>
                  <td className="num">{formatMoney(lot.price, p.currency)}</td>
                  <td className="num">{formatMoney(lot.fee, p.currency)}</td>
                  <td className="num">{formatMoney(lotCost(lot), p.currency)}</td>
                  <td className="num">{sale ? '—' : formatMoney(lot.expectedSellFee, p.currency)}</td>
                  {p.currency !== 'EUR' && <td className="num">{lot.eurRate ? formatQuantity(lot.eurRate) : <Badge tone="warning">Falta</Badge>}</td>}
                  <td>
                    {sale ? <Badge>Vendido el {formatDate(sale.date)}</Badge>
                      : lot.id === nextToSell ? <Badge tone="info">Siguiente en venderse</Badge>
                      : <Badge tone="success">Abierto</Badge>}
                  </td>
                  <td className="row-actions">
                    {!sale && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => onEditLot(lot)} title="Corregir"><Pencil size={14} /></Button>
                        <Button variant="ghost" size="sm" onClick={() => onDeleteLot(lot)} title="Borrar"><Trash2 size={14} /></Button>
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>

      {sales.length > 0 && (
        <Card className="table-card">
          <div className="table-toolbar">
            <h2>Ventas</h2>
            <Button variant="ghost" size="sm" onClick={onUndoSale}><Undo2 size={16} /> Deshacer la última</Button>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th className="num">Lotes</th>
                <th className="num">Acciones</th>
                <th className="num">Precio</th>
                <th className="num">Ingreso</th>
                <th className="num">Coste</th>
                <th className="num">Comisión venta</th>
                {p.currency !== 'EUR' && <th className="num">Tipo BCE</th>}
                <th className="num">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((sale) => {
                const r = saleResult(p, sale)
                return (
                  <tr key={sale.id}>
                    <td>{formatDate(sale.date)} {sale.id === last?.id && <Badge>Última</Badge>}</td>
                    <td className="num">{sale.lotIds.length}</td>
                    <td className="num">{formatQuantity(r.shares)}</td>
                    <td className="num">{formatMoney(sale.price, p.currency)}</td>
                    <td className="num">{formatMoney(r.proceeds, p.currency)}</td>
                    <td className="num">{formatMoney(r.cost, p.currency)}</td>
                    <td className="num">{formatMoney(r.fee, p.currency)}</td>
                    {p.currency !== 'EUR' && <td className="num">{sale.eurRate ? formatQuantity(sale.eurRate) : <Badge tone="warning">Falta</Badge>}</td>}
                    <td className="num"><Pnl value={r.result} currency={p.currency} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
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

// ---------- Historial ----------

const KIND_LABEL: Record<HistoryEntry['kind'], { text: string; tone: 'neutral' | 'success' | 'warning' | 'info' }> = {
  buy: { text: 'Compra', tone: 'success' },
  sell: { text: 'Venta', tone: 'info' },
  'edit-lot': { text: 'Corrección', tone: 'warning' },
  'delete-lot': { text: 'Borrado', tone: 'warning' },
  'undo-sale': { text: 'Venta deshecha', tone: 'warning' }
}

function HistoryView({ entries }: { entries: HistoryEntry[] }) {
  const rows = [...entries].sort((a, b) => b.at.localeCompare(a.at))
  if (rows.length === 0) {
    return (
      <Card className="empty">
        <History size={28} className="empty-icon" />
        <h2>Aún no hay movimientos</h2>
        <p className="muted">Aquí quedará anotado todo lo que registres, corrijas o borres.</p>
      </Card>
    )
  }
  return (
    <Card className="table-card">
      <div className="table-toolbar"><h2>Historial</h2><span className="muted small">Todo lo registrado, del más reciente al más antiguo.</span></div>
      <table className="table">
        <thead>
          <tr><th>Registrado</th><th>Tipo</th><th>Valor</th><th>Detalle</th></tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id}>
              <td className="nowrap">{new Date(e.at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td><Badge tone={KIND_LABEL[e.kind].tone}>{KIND_LABEL[e.kind].text}</Badge></td>
              <td className="ticker">{e.ticker}</td>
              <td>{e.summary}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

// ---------- Formularios ----------

function useNumberField(initial = '') {
  const [raw, setRaw] = useState(initial)
  return { raw, setRaw, value: parseNumber(raw) }
}

function rateValue(raw: string): number | null {
  return raw.trim() ? parseNumber(raw) : null
}

function RateField({ currency, field }: { currency: string; field: { raw: string; setRaw: (v: string) => void } }) {
  if (currency === 'EUR') return null
  return (
    <Field label={`Tipo de cambio BCE (1 EUR = … ${currency})`} hint="Tipo de referencia oficial del BCE de ese día (el que publica el Banco de España)">
      <input className="input" inputMode="decimal" value={field.raw} onChange={(e) => field.setRaw(e.target.value)} placeholder="Ej.: 1,0842" />
    </Field>
  )
}

function rateInvalid(raw: string): boolean {
  const r = rateValue(raw)
  return r !== null && !(r > 0)
}

function feeValue(raw: string): number {
  return raw.trim() ? parseNumber(raw) : 0
}

function BuyDialog({
  position, error, onClose, onSubmit
}: {
  position?: Position
  error: string | null
  onClose: () => void
  onSubmit: (input: BuyInput) => Promise<void>
}) {
  const lastLot = position ? lotsInFifoOrder(position).at(-1) : undefined
  const [ticker, setTicker] = useState(position?.ticker ?? '')
  const [exchange, setExchange] = useState(position?.exchange ?? '')
  const [name, setName] = useState(position?.name ?? '')
  const [currency, setCurrency] = useState(position?.currency ?? 'EUR')
  const [date, setDate] = useState(today())
  const quantity = useNumberField()
  const price = useNumberField()
  const fee = useNumberField(lastLot ? numberToInput(lastLot.fee) : '')
  const sellFee = useNumberField(lastLot ? numberToInput(lastLot.expectedSellFee) : '')
  const rate = useNumberField()
  const [local, setLocal] = useState<string | null>(null)

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!ticker.trim()) return setLocal('Falta el ticker.')
    if (rateInvalid(rate.raw)) return setLocal('El tipo de cambio no es válido.')
    if (!Number.isInteger(quantity.value) || quantity.value <= 0) return setLocal('La cantidad debe ser un número entero de acciones.')
    if (!(price.value > 0)) return setLocal('El precio debe ser un número mayor que cero.')
    if (!(feeValue(fee.raw) >= 0) || !(feeValue(sellFee.raw) >= 0)) return setLocal('Revisa las comisiones.')
    setLocal(null)
    await onSubmit({
      ticker, exchange, name, currency, date,
      quantity: quantity.value, price: price.value,
      fee: feeValue(fee.raw), expectedSellFee: feeValue(sellFee.raw), eurRate: rateValue(rate.raw)
    })
  }

  const locked = Boolean(position)
  return (
    <form onSubmit={submit}>
      <Dialog
        title={position ? `Comprar más ${position.ticker}` : 'Nueva compra'}
        description="Cada compra es un lote. Los lotes se venden completos y en orden FIFO."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Guardar compra</Button>
          </>
        }
      >
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Ticker">
            <input className="input" value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} disabled={locked} autoFocus={!locked} placeholder="AAPL" />
          </Field>
          <Field label="Bolsa" hint="Opcional, por ejemplo NASDAQ o Madrid">
            <input className="input" value={exchange} onChange={(e) => setExchange(e.target.value)} disabled={locked} />
          </Field>
          <Field label="Nombre" hint="Opcional">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={locked} placeholder="Apple Inc." />
          </Field>
          <Field label="Divisa">
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={locked}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Fecha de compra">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Acciones" hint="Solo acciones enteras">
            <input className="input" inputMode="numeric" value={quantity.raw} onChange={(e) => quantity.setRaw(e.target.value)} autoFocus={locked} />
          </Field>
          <Field label={`Precio por acción (${currency})`}>
            <input className="input" inputMode="decimal" value={price.raw} onChange={(e) => price.setRaw(e.target.value)} />
          </Field>
          <Field label={`Comisión de compra (${currency})`} hint="La que pagaste">
            <input className="input" inputMode="decimal" value={fee.raw} onChange={(e) => fee.setRaw(e.target.value)} placeholder="0" />
          </Field>
          <Field label={`Comisión de venta prevista (${currency})`} hint="Para estimar el rendimiento antes de vender">
            <input className="input" inputMode="decimal" value={sellFee.raw} onChange={(e) => sellFee.setRaw(e.target.value)} placeholder="0" />
          </Field>
          <RateField currency={currency} field={rate} />
        </div>
      </Dialog>
    </form>
  )
}

function SellDialog({
  position: p, error, onClose, onSubmit
}: {
  position: Position
  error: string | null
  onClose: () => void
  onSubmit: (input: SellInput) => Promise<void>
}) {
  const open = openLots(p)
  const [count, setCount] = useState(1)
  const [date, setDate] = useState(today())
  const price = useNumberField()
  const selling = open.slice(0, count)
  const fee = useNumberField(numberToInput(selling.reduce((s, l) => s + l.expectedSellFee, 0)))
  const rate = useNumberField()
  const [local, setLocal] = useState<string | null>(null)
  const shares = selling.reduce((s, l) => s + l.quantity, 0)
  const cost = selling.reduce((s, l) => s + lotCost(l), 0)
  const preview = price.value > 0 ? shares * price.value - cost - feeValue(fee.raw) : null

  const changeCount = (n: number): void => {
    setCount(n)
    fee.setRaw(numberToInput(open.slice(0, n).reduce((s, l) => s + l.expectedSellFee, 0)))
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!(price.value > 0)) return setLocal('El precio debe ser un número mayor que cero.')
    if (!(feeValue(fee.raw) >= 0)) return setLocal('La comisión no es válida.')
    if (rateInvalid(rate.raw)) return setLocal('El tipo de cambio no es válido.')
    setLocal(null)
    await onSubmit({ positionId: p.id, lots: count, date, price: price.value, fee: feeValue(fee.raw), eurRate: rateValue(rate.raw) })
  }

  return (
    <form onSubmit={submit}>
      <Dialog
        title={`Vender ${p.ticker}`}
        description="Se venden lotes completos, empezando siempre por el más antiguo (FIFO)."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Guardar venta</Button>
          </>
        }
      >
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Lotes que vendes" hint={`Tienes ${open.length} abiertos`}>
            <select className="input" value={count} onChange={(e) => changeCount(Number(e.target.value))} autoFocus>
              {open.map((_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1} {i === 0 ? 'lote' : 'lotes'} ({formatQuantity(open.slice(0, i + 1).reduce((s, l) => s + l.quantity, 0))} acciones)
                </option>
              ))}
            </select>
          </Field>
          <Field label="Fecha de venta">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={`Precio por acción (${p.currency})`}>
            <input className="input" inputMode="decimal" value={price.raw} onChange={(e) => price.setRaw(e.target.value)} />
          </Field>
          <Field label={`Comisión de venta real (${p.currency})`} hint="Propuesta: la prevista en los lotes">
            <input className="input" inputMode="decimal" value={fee.raw} onChange={(e) => fee.setRaw(e.target.value)} />
          </Field>
          <RateField currency={p.currency} field={rate} />
        </div>
        <div className="sell-preview">
          <div className="muted small">Se venden:</div>
          <ul>
            {selling.map((l) => (
              <li key={l.id}>
                Lote del {formatDate(l.date)}: {formatQuantity(l.quantity)} acciones a {formatMoney(l.price, p.currency)}
              </li>
            ))}
          </ul>
          {preview !== null && (
            <div>Resultado estimado: <Pnl value={preview} currency={p.currency} /></div>
          )}
        </div>
      </Dialog>
    </form>
  )
}

function EditLotDialog({
  position: p, lot, error, onClose, onSubmit
}: {
  position: Position
  lot: Lot
  error: string | null
  onClose: () => void
  onSubmit: (patch: { date: string; quantity: number; price: number; fee: number; expectedSellFee: number; eurRate: number | null }) => Promise<void>
}) {
  const [date, setDate] = useState(lot.date)
  const quantity = useNumberField(String(lot.quantity))
  const price = useNumberField(numberToInput(lot.price))
  const fee = useNumberField(numberToInput(lot.fee))
  const sellFee = useNumberField(numberToInput(lot.expectedSellFee))
  const rate = useNumberField(lot.eurRate && p.currency !== 'EUR' ? numberToInput(lot.eurRate) : '')
  const [local, setLocal] = useState<string | null>(null)

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (rateInvalid(rate.raw)) return setLocal('El tipo de cambio no es válido.')
    if (!Number.isInteger(quantity.value) || quantity.value <= 0) return setLocal('La cantidad debe ser un número entero de acciones.')
    if (!(price.value > 0)) return setLocal('El precio debe ser un número mayor que cero.')
    if (!(feeValue(fee.raw) >= 0) || !(feeValue(sellFee.raw) >= 0)) return setLocal('Revisa las comisiones.')
    setLocal(null)
    await onSubmit({ date, quantity: quantity.value, price: price.value, fee: feeValue(fee.raw), expectedSellFee: feeValue(sellFee.raw), eurRate: rateValue(rate.raw) })
  }

  return (
    <form onSubmit={submit}>
      <Dialog
        title={`Corregir lote de ${p.ticker}`}
        description={`Compra del ${formatDate(lot.date)}. El cambio quedará anotado en el historial.`}
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Guardar cambios</Button>
          </>
        }
      >
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Fecha de compra">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Acciones">
            <input className="input" inputMode="numeric" value={quantity.raw} onChange={(e) => quantity.setRaw(e.target.value)} autoFocus />
          </Field>
          <Field label={`Precio por acción (${p.currency})`}>
            <input className="input" inputMode="decimal" value={price.raw} onChange={(e) => price.setRaw(e.target.value)} />
          </Field>
          <Field label={`Comisión de compra (${p.currency})`}>
            <input className="input" inputMode="decimal" value={fee.raw} onChange={(e) => fee.setRaw(e.target.value)} />
          </Field>
          <Field label={`Comisión de venta prevista (${p.currency})`}>
            <input className="input" inputMode="decimal" value={sellFee.raw} onChange={(e) => sellFee.setRaw(e.target.value)} />
          </Field>
          <RateField currency={p.currency} field={rate} />
        </div>
      </Dialog>
    </form>
  )
}
