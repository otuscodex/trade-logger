import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Ban, CheckCircle2, FileSpreadsheet, Loader2, Pencil, RotateCcw, Sparkles, TriangleAlert, XCircle } from 'lucide-react'
import {
  buildImport,
  findRow,
  IMPORT_KINDS,
  KIND_TEXT,
  rowText,
  type ImportInterpretation,
  type ImportKind,
  type ImportMovement,
  type ImportSecurity,
  type ImportWorkbook
} from '../../shared/importer'
import type { SecurityMatch } from '../../shared/prices'
import { isValidIsin, normalizeIsin } from '../../shared/positions'
import { Alert, Badge, Button, Card, Dialog, Field } from './components/ui'
import { formatDate, formatMoney, formatQuantity, numberToInput, parseNumber, today } from './format'

type Step =
  | { kind: 'start' }
  | { kind: 'chosen'; workbook: ImportWorkbook; costUsd: number }
  | { kind: 'interpreting'; workbook: ImportWorkbook; costUsd: number; started: number }
  | { kind: 'review'; workbook: ImportWorkbook; interpretation: ImportInterpretation }
  | { kind: 'done'; positions: number; previous: string | null }

type Filter = 'all' | 'pending' | 'issues' | 'ignored'

const usd = (n: number): string => n.toLocaleString('es-ES', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const signed = (n: number | null, money = false): string =>
  n === null ? '—' : `${n > 0 ? '+' : ''}${money ? formatMoney(n, 'EUR') : formatQuantity(n)}`

const KIND_TONE: Record<ImportKind, 'neutral' | 'success' | 'warning' | 'info'> = {
  buy: 'success', sell: 'info', dividend: 'success', capital_return: 'success', ipo_payment: 'neutral',
  ipo_refund: 'neutral', ipo_allotment: 'success', correction: 'warning', ignore: 'neutral'
}

// Importar el historial desde un Excel: elegir el fichero, interpretarlo con Claude, revisar cada
// fila (puntear, corregir o descartar) y, solo al aceptar, sustituir los datos.
export default function ImportView({
  defaultFee, currentPositions, onDone, onOpenSettings, onBack
}: {
  defaultFee: number | null
  currentPositions: number
  onDone: () => void
  onOpenSettings: () => void
  onBack: () => void
}) {
  const api = window.trades
  const [step, setStep] = useState<Step>({ kind: 'start' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [hasKey, setHasKey] = useState(true)
  useEffect(() => { api.getKeyStatus().then((k) => setHasKey(k.saved)) }, [])

  // Al salir de la pantalla, el proceso principal olvida el fichero.
  useEffect(() => () => { api.discardImport() }, [])

  const choose = async (): Promise<void> => {
    setError(null)
    setBusy(true)
    const r = await api.chooseImportFile()
    setBusy(false)
    if (r.ok) setStep({ kind: 'chosen', workbook: r.workbook, costUsd: r.estimate.costUsd })
    else if (!('cancelled' in r)) setError(r.error)
  }

  const interpret = async (workbook: ImportWorkbook, costUsd: number): Promise<void> => {
    setError(null)
    setStep({ kind: 'interpreting', workbook, costUsd, started: Date.now() })
    const r = await api.interpretImport()
    if (r.ok) setStep({ kind: 'review', workbook, interpretation: r.interpretation })
    else {
      setStep({ kind: 'chosen', workbook, costUsd })
      if (!r.cancelled) setError(r.error)
    }
  }

  return (
    <div className="import">
      <div className="detail-header">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft size={16} /> Volver</Button>
        <div className="detail-title"><h2>Importar historial desde Excel</h2></div>
      </div>
      {error && <Alert>{error}</Alert>}

      {step.kind === 'start' && (
        <Card className="settings-card">
          <div className="settings-header">
            <FileSpreadsheet size={20} />
            <div>
              <h2>Reconstruye tu historial a partir de un Excel</h2>
              <p className="muted">
                Claude lee el libro y clasifica cada fila (compra, venta, dividendo, plan de ahorro…), copiando la fecha, el
                ISIN, las acciones y el efectivo. La app deduce el precio y la comisión, rehace las posiciones en orden FIFO y
                comprueba que las acciones cuadran con los saldos del libro. Después revisas todo, fila a fila, y solo al
                aceptar se guarda.
              </p>
            </div>
          </div>
          <Alert tone="warning">
            Se envía a Anthropic el contenido de todas las hojas visibles del libro (no el nombre ni la ruta del fichero).
            Quita antes las hojas con datos que no quieras compartir.
          </Alert>
          {!hasKey && <Alert>Necesitas tu clave de Claude. <button className="link" onClick={onOpenSettings}>Guárdala en Ajustes</button>.</Alert>}
          <div className="actions">
            <Button onClick={choose} disabled={busy}>{busy ? <Loader2 size={16} className="spin" /> : <FileSpreadsheet size={16} />} Elegir fichero .xlsx…</Button>
          </div>
        </Card>
      )}

      {(step.kind === 'chosen' || step.kind === 'interpreting') && (
        <Card className="settings-card">
          <div className="settings-header">
            <FileSpreadsheet size={20} />
            <div>
              <h2>{step.workbook.fileName}</h2>
              <p className="muted">
                {step.workbook.sheets.length} {step.workbook.sheets.length === 1 ? 'hoja' : 'hojas'}:{' '}
                {step.workbook.sheets.map((s) => `${s.name} (${s.rows.length} filas)`).join(', ')}.
              </p>
            </div>
          </div>
          <p className="muted small">
            Coste aproximado de la interpretación: {usd(step.costUsd)}, con tu clave de Claude. Puede tardar unos minutos.
          </p>
          {step.kind === 'chosen' ? (
            <div className="actions">
              <Button onClick={() => interpret(step.workbook, step.costUsd)} disabled={!hasKey}><Sparkles size={16} /> Interpretar con Claude</Button>
              <Button variant="ghost" onClick={choose} disabled={busy}>Elegir otro fichero</Button>
            </div>
          ) : (
            <Interpreting started={step.started} onCancel={() => api.cancelImportInterpretation()} />
          )}
        </Card>
      )}

      {step.kind === 'review' && (
        <Review
          workbook={step.workbook}
          interpretation={step.interpretation}
          defaultFee={defaultFee}
          currentPositions={currentPositions}
          onCancel={onBack}
          onApplied={(positions, previous) => {
            setStep({ kind: 'done', positions, previous })
            onDone()
          }}
        />
      )}

      {step.kind === 'done' && (
        <Card className="empty">
          <CheckCircle2 size={28} className="empty-icon" />
          <h2>Historial importado</h2>
          <p className="muted">
            {step.positions} {step.positions === 1 ? 'posición' : 'posiciones'}.
            {step.previous ? ` Tus datos anteriores se guardaron en ${step.previous}` : ''}
          </p>
          <Button onClick={onBack}>Ver posiciones</Button>
        </Card>
      )}
    </div>
  )
}

function Interpreting({ started, onCancel }: { started: number; onCancel: () => void }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const s = Math.floor((now - started) / 1000)
  return (
    <div className="actions">
      <span className="muted"><Loader2 size={16} className="spin" /> Claude está leyendo el libro… {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
      <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
    </div>
  )
}

function Review({
  workbook, interpretation, defaultFee, currentPositions, onCancel, onApplied
}: {
  workbook: ImportWorkbook
  interpretation: ImportInterpretation
  defaultFee: number | null
  currentPositions: number
  onCancel: () => void
  onApplied: (positions: number, previous: string | null) => void
}) {
  const api = window.trades
  const [movements, setMovements] = useState<ImportMovement[]>(interpretation.movements)
  const [feeRaw, setFeeRaw] = useState(numberToInput(defaultFee ?? 0))
  const fee = parseNumber(feeRaw)
  const feeOk = Number.isFinite(fee) && fee >= 0 && fee <= 1000
  const [securities, setSecurities] = useState<Record<string, ImportSecurity>>({})
  const [matches, setMatches] = useState<Record<string, SecurityMatch[] | 'loading' | 'error'>>({})
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<ImportMovement | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)
  const [applying, setApplying] = useState(false)

  const isins = useMemo(
    () => [...new Set(movements.filter((m) => m.kind !== 'ignore' && m.isin && isValidIsin(m.isin)).map((m) => m.isin as string))].sort(),
    [movements]
  )

  // Busca en Yahoo el ticker de cada ISIN, uno detrás de otro, y propone el primero. Cada ISIN se
  // busca una sola vez, aunque cambien los movimientos mientras tanto.
  const searched = useRef(new Set<string>())
  const mounted = useRef(true)
  useEffect(() => () => { mounted.current = false }, [])
  const isinKey = isins.join(',')
  useEffect(() => {
    const run = async (): Promise<void> => {
      for (const isin of isins) {
        if (searched.current.has(isin)) continue
        searched.current.add(isin)
        setMatches((m) => ({ ...m, [isin]: 'loading' }))
        const r = await api.searchSecurities(isin).catch(() => null)
        if (!mounted.current) return
        const found = r && r.ok ? r.matches : null
        setMatches((m) => ({ ...m, [isin]: found ?? 'error' }))
        if (found && found.length) {
          setSecurities((s) => (s[isin] ? s : { ...s, [isin]: { ticker: found[0].symbol, exchange: found[0].exchange, name: '' } }))
        }
      }
    }
    run()
  }, [isinKey])

  const build = useMemo(() => {
    let n = 0
    return buildImport(workbook, interpretation, movements, { fee: feeOk ? Math.round(fee * 100) / 100 : 0, securities, today: today() }, () => `vista-${++n}`)
  }, [workbook, interpretation, movements, fee, feeOk, securities])

  const update = (id: string, patch: Partial<ImportMovement>): void =>
    setMovements((ms) => ms.map((m) => (m.id === id ? { ...m, ...patch } : m)))

  const hasIssue = (m: ImportMovement): boolean => {
    const l = build.lines[m.id]
    return !!l && (l.errors.length > 0 || l.warnings.length > 0)
  }
  const visible = movements.filter((m) =>
    filter === 'all' ? true
      : filter === 'pending' ? !m.reviewed
      : filter === 'issues' ? hasIssue(m)
      : m.kind === 'ignore' || m.kind === 'correction' || m.discarded
  )
  const reviewed = movements.filter((m) => m.reviewed).length
  const byKind = IMPORT_KINDS.map((k) => [k, movements.filter((m) => m.kind === k && !m.discarded).length] as const).filter(([, n]) => n > 0)
  const differences = build.reconciliation.filter((r) => Math.abs(r.difference) > 0.0000005)
  const nameOf = (isin: string): string => build.securities.find((s) => s.isin === isin)?.name ?? movements.find((m) => m.isin === isin)?.name ?? isin

  const apply = async (): Promise<void> => {
    setApplying(true)
    setApplyError(null)
    const r = await api.applyImport({
      sheets: interpretation.sheets,
      holdings: interpretation.holdings,
      movements,
      options: { fee: Math.round(fee * 100) / 100, securities: Object.fromEntries(isins.map((i) => [i, securities[i] ?? { ticker: i, exchange: '', name: '' }])) }
    })
    setApplying(false)
    setConfirming(false)
    if (r.ok) onApplied(r.data.positions.length, r.previous ?? null)
    else setApplyError(r.error)
  }

  return (
    <>
      <Card className="settings-card">
        <div className="settings-header">
          <Sparkles size={20} />
          <div>
            <h2>Revisa lo que ha interpretado Claude</h2>
            <p className="muted">
              Cada fila del libro con su interpretación. Márcala como revisada cuando la hayas comprobado; corrígela o
              descártala si algo no está bien. Nada se guarda hasta que aceptes.
            </p>
          </div>
        </div>
        <div className="import-summary">
          <span><b>{movements.length}</b> filas</span>
          {byKind.map(([k, n]) => <span key={k}>{KIND_TEXT[k]}: {n}</span>)}
          <span><b>{build.positions.length}</b> valores</span>
          <span className={reviewed === movements.length ? 'pnl-up' : ''}><b>{reviewed}</b> de {movements.length} revisadas</span>
          {build.errors > 0 && <span className="pnl-down"><b>{build.errors}</b> {build.errors === 1 ? 'error' : 'errores'}</span>}
          {build.warnings > 0 && <span className="text-warning"><b>{build.warnings}</b> {build.warnings === 1 ? 'aviso' : 'avisos'}</span>}
          <span className="muted">Interpretación: {usd(interpretation.usage.costUsd)}</span>
        </div>
        <div className="settings-inline form-grid">
          <Field label="Comisión por orden (EUR)" hint="La del bróker. Se resta de cada compra y venta, salvo en planes de ahorro.">
            <input className="input" inputMode="decimal" value={feeRaw} onChange={(e) => setFeeRaw(e.target.value)} />
          </Field>
        </div>
        {!feeOk && <Alert>La comisión debe ser un número entre 0 y 1000.</Alert>}
        {interpretation.skipped > 0 && <Alert tone="warning">{interpretation.skipped} entradas de la respuesta de Claude no se pudieron leer y no aparecen.</Alert>}
        {build.uncovered.length > 0 && (
          <Alert tone="warning">
            Claude no ha interpretado {build.uncovered.length === 1 ? 'esta fila' : 'estas filas'} de las hojas de movimientos:{' '}
            {build.uncovered.slice(0, 30).map((u) => `${u.sheet} ${u.row}`).join(', ')}{build.uncovered.length > 30 ? '…' : ''}. Revísalas en el libro.
          </Alert>
        )}
        <p className="muted small">
          Hojas: {interpretation.sheets.map((s) => `${s.name} (${s.role === 'movements' ? 'movimientos' : s.role === 'holdings' ? 'saldos' : s.role === 'summary' ? 'resumen, no se importa' : 'no se importa'})`).join(', ')}.
        </p>
      </Card>

      <Card className="table-card">
        <div className="table-toolbar">
          <h2>Valores</h2>
          <span className="muted small">El ticker de Yahoo Finance da el precio. Sin ticker, la posición usa el ISIN y no tendrá precio hasta que lo cambies.</span>
        </div>
        <table className="table table-compact">
          <thead>
            <tr><th>Valor</th><th>ISIN</th><th>Ticker</th><th className="num">Operaciones</th><th className="num">Acciones al final</th><th>Cuadre</th></tr>
          </thead>
          <tbody>
            {isins.map((isin) => {
              const sum = build.securities.find((s) => s.isin === isin)
              const found = matches[isin]
              const diffs = build.reconciliation.filter((r) => r.isin === isin)
              const bad = diffs.filter((r) => Math.abs(r.difference) > 0.0000005)
              return (
                <tr key={isin}>
                  <td>{nameOf(isin)}</td>
                  <td className="small">{isin}</td>
                  <td>
                    <input
                      className="input input-sm"
                      value={securities[isin]?.ticker ?? ''}
                      placeholder={isin}
                      onChange={(e) => setSecurities((s) => ({ ...s, [isin]: { ticker: e.target.value.toUpperCase().trim(), exchange: '', name: '' } }))}
                    />
                    <div className="chips">
                      {found === 'loading' && <span className="muted small"><Loader2 size={12} className="spin" /> Buscando…</span>}
                      {found === 'error' && <span className="muted small">No se pudo buscar.</span>}
                      {Array.isArray(found) && found.length === 0 && <span className="muted small">Sin resultados.</span>}
                      {Array.isArray(found) && found.slice(0, 5).map((m) => (
                        <button
                          key={m.symbol}
                          className={`chip ${securities[isin]?.ticker === m.symbol ? 'active' : ''}`}
                          title={m.name}
                          onClick={() => setSecurities((s) => ({ ...s, [isin]: { ticker: m.symbol, exchange: m.exchange, name: '' } }))}
                        >
                          {m.symbol} · {m.exchange}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="num">{sum?.movements ?? 0}</td>
                  <td className="num">{sum ? formatQuantity(sum.openShares) : '—'}</td>
                  <td>
                    {diffs.length === 0 ? <span className="muted small">Sin saldo en el libro</span>
                      : bad.length === 0 ? <Badge tone="success">Cuadra ({diffs.length})</Badge>
                      : <Badge tone="warning">{bad.length} {bad.length === 1 ? 'diferencia' : 'diferencias'}</Badge>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>

      {differences.length > 0 && (
        <Card className="table-card">
          <div className="table-toolbar"><h2>Diferencias con los saldos del libro</h2><span className="muted small">Acciones según el libro y según lo que se va a importar.</span></div>
          <table className="table table-compact">
            <thead><tr><th>Valor</th><th>Fecha</th><th className="num">Según el libro</th><th className="num">Calculado</th><th className="num">Diferencia</th><th>Fuente</th></tr></thead>
            <tbody>
              {differences.map((r) => (
                <tr key={`${r.isin}-${r.date}-${r.sheet}-${r.row}`}>
                  <td>{r.name}</td>
                  <td>{formatDate(r.date)}</td>
                  <td className="num">{formatQuantity(r.stated)}</td>
                  <td className="num">{formatQuantity(r.computed)}</td>
                  <td className="num pnl-down">{signed(r.difference)}</td>
                  <td className="small">{r.sheet} · fila {r.row}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card className="table-card">
        <div className="table-toolbar">
          <h2>Movimientos</h2>
          <div className="filters">
            {([['all', 'Todos'], ['pending', 'Sin revisar'], ['issues', 'Con avisos'], ['ignored', 'No se importan']] as const).map(([f, label]) => (
              <button key={f} className={`chip ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>{label}</button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setMovements((ms) => ms.map((m) => (visible.some((v) => v.id === m.id) ? { ...m, reviewed: true } : m)))}>
            <CheckCircle2 size={16} /> Marcar las visibles como revisadas
          </Button>
        </div>
        <table className="table table-compact import-table">
          <thead>
            <tr>
              <th title="Revisada">✓</th>
              <th>Fila del libro</th>
              <th>Interpretación</th>
              <th>Fecha</th>
              <th>Valor</th>
              <th className="num">Acciones</th>
              <th className="num">Efectivo</th>
              <th className="num">Precio</th>
              <th className="num">Comisión</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && <tr><td colSpan={10} className="muted">No hay filas con este filtro.</td></tr>}
            {visible.map((m) => {
              const l = build.lines[m.id]
              const raw = rowText(findRow(workbook, m.sheet, m.row))
              const notes = !m.discarded && !!l && (l.errors.length > 0 || l.warnings.length > 0 || (!!m.note && !m.doubt))
              return (
                <Fragment key={m.id}>
                <tr className={`${m.discarded ? 'row-closed' : ''} ${notes ? 'has-notes' : ''}`}>
                  <td><input type="checkbox" checked={m.reviewed} onChange={(e) => update(m.id, { reviewed: e.target.checked })} aria-label="Revisada" /></td>
                  <td className="import-source">
                    <span className="small">{m.sheet} · {m.row}</span>
                    <span className="muted small" title={raw}>{raw}</span>
                  </td>
                  <td>
                    <Badge tone={m.discarded ? 'neutral' : KIND_TONE[m.kind]}>{m.discarded ? 'Descartada' : KIND_TEXT[m.kind]}</Badge>
                    {m.savingsPlan && <span className="muted small"> plan</span>}
                    {m.edited && <span className="muted small"> corregida</span>}
                  </td>
                  <td className="nowrap">{m.date ? formatDate(m.date) : '—'}</td>
                  <td>{m.name ?? '—'}{m.isin && <div className="muted small">{m.isin}</div>}</td>
                  <td className="num">{signed(m.shares)}</td>
                  <td className="num">{signed(m.cash, true)}</td>
                  <td className="num">{l?.price != null ? formatMoney(l.price, 'EUR') : '—'}</td>
                  <td className="num">{l?.fee != null ? formatMoney(l.fee, 'EUR') : '—'}</td>
                  <td className="row-actions">
                    <Button variant="ghost" size="sm" title="Corregir" onClick={() => setEditing(m)}><Pencil size={14} /></Button>
                    {m.discarded
                      ? <Button variant="ghost" size="sm" title="Recuperar" onClick={() => update(m.id, { discarded: false })}><RotateCcw size={14} /></Button>
                      : <Button variant="ghost" size="sm" title="Descartar" onClick={() => update(m.id, { discarded: true, reviewed: true })}><Ban size={14} /></Button>}
                  </td>
                </tr>
                {notes && (
                  <tr className="import-notes-row">
                    <td />
                    <td colSpan={9} className="import-notes">
                      {l.errors.map((e, i) => <div key={`e${i}`} className="pnl-down"><XCircle size={12} /> {e}</div>)}
                      {l.warnings.map((w, i) => <div key={`w${i}`} className="text-warning"><TriangleAlert size={12} /> {w}</div>)}
                      {m.note && !m.doubt && <div className="muted">{m.note}</div>}
                    </td>
                  </tr>
                )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </Card>

      <Card className="import-footer">
        {applyError && <Alert>{applyError}</Alert>}
        <div className="actions">
          <span className="muted small">
            {build.errors > 0
              ? `Corrige o descarta las filas con errores para poder importar (${build.errors}).`
              : reviewed < movements.length
                ? `Te quedan ${movements.length - reviewed} filas por revisar.`
                : 'Todas las filas revisadas.'}
          </span>
          <Button variant="ghost" onClick={onCancel}>Cancelar</Button>
          <Button onClick={() => setConfirming(true)} disabled={build.errors > 0 || !feeOk || build.positions.length === 0}>Aceptar e importar</Button>
        </div>
      </Card>

      {editing && (
        <EditMovementDialog
          movement={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => {
            update(editing.id, { ...patch, edited: true, reviewed: true })
            setEditing(null)
          }}
        />
      )}

      {confirming && (
        <Dialog
          title="Importar el historial"
          description={`Se importarán ${build.positions.length} valores con sus compras, ventas, dividendos y devoluciones de prima.`}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <Button variant="outline" onClick={() => setConfirming(false)}>Cancelar</Button>
              <Button variant={currentPositions > 0 ? 'destructive' : 'default'} onClick={apply} disabled={applying}>
                {applying && <Loader2 size={14} className="spin" />} {currentPositions > 0 ? 'Sustituir mis datos' : 'Importar'}
              </Button>
            </>
          }
        >
          {currentPositions > 0 && (
            <Alert tone="warning">
              Sustituirá tus {currentPositions} posiciones actuales y su historial. Antes se guarda una copia en la carpeta de datos.
            </Alert>
          )}
          {reviewed < movements.length && <Alert tone="warning">Aún no has revisado {movements.length - reviewed} filas.</Alert>}
          {differences.length > 0 && <Alert tone="warning">Hay {differences.length} diferencias con los saldos del libro.</Alert>}
          <p className="muted small">Los dividendos se importan por el neto, con el bruto pendiente: complétalo en cada posición para el informe fiscal.</p>
        </Dialog>
      )}
    </>
  )
}

function EditMovementDialog({
  movement: m, onClose, onSave
}: {
  movement: ImportMovement
  onClose: () => void
  onSave: (patch: Partial<ImportMovement>) => void
}) {
  const [kind, setKind] = useState<ImportKind>(m.kind)
  const [date, setDate] = useState(m.date ?? '')
  const [isin, setIsin] = useState(m.isin ?? '')
  const [name, setName] = useState(m.name ?? '')
  const [shares, setShares] = useState(m.shares === null ? '' : numberToInput(m.shares))
  const [cash, setCash] = useState(m.cash === null ? '' : numberToInput(m.cash))
  const [plan, setPlan] = useState(m.savingsPlan)
  const [fee, setFee] = useState(m.fee === null ? '' : numberToInput(m.fee))
  const [note, setNote] = useState(m.note ?? '')
  const [local, setLocal] = useState<string | null>(null)

  const num = (raw: string): number | null | undefined => (raw.trim() === '' ? null : Number.isFinite(parseNumber(raw)) ? parseNumber(raw) : undefined)

  const save = (): void => {
    const s = num(shares)
    const c = num(cash)
    const f = num(fee)
    if (s === undefined || c === undefined) return setLocal('Revisa las acciones y el efectivo: deben ser números.')
    if (f === undefined || (f !== null && f < 0)) return setLocal('La comisión debe ser un número positivo o quedar vacía.')
    const code = isin.trim() ? normalizeIsin(isin) : null
    if (code && !isValidIsin(code)) return setLocal('El ISIN no es válido.')
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return setLocal('La fecha no es válida.')
    onSave({
      kind, date: date || null, isin: code, name: name.trim() || null, shares: s, cash: c,
      savingsPlan: kind === 'buy' && plan, fee: f, note: note.trim() || null, doubt: false
    })
  }

  return (
    <Dialog
      title={`Corregir la fila ${m.row} de ${m.sheet}`}
      description="Acciones y efectivo con signo, como en un extracto: + entra, − sale. Una compra suma acciones y resta efectivo; una venta, al revés."
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={save}>Guardar</Button>
        </>
      }
    >
      {local && <Alert>{local}</Alert>}
      <div className="form-grid">
        <Field label="Tipo">
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as ImportKind)}>
            {IMPORT_KINDS.map((k) => <option key={k} value={k}>{KIND_TEXT[k]}</option>)}
          </select>
        </Field>
        <Field label="Fecha">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="ISIN">
          <input className="input" value={isin} onChange={(e) => setIsin(e.target.value)} />
        </Field>
        <Field label="Nombre">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Acciones (con signo)">
          <input className="input" inputMode="decimal" value={shares} onChange={(e) => setShares(e.target.value)} />
        </Field>
        <Field label="Efectivo en EUR (con signo)">
          <input className="input" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} />
        </Field>
        <Field label="Comisión (EUR)" hint="Vacía: la de la orden, o 0 en un plan de ahorro">
          <input className="input" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="Automática" />
        </Field>
        <Field label="Nota">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      {kind === 'buy' && (
        <label className="check"><input type="checkbox" checked={plan} onChange={(e) => setPlan(e.target.checked)} /> Compra de un plan de ahorro (sin comisión)</label>
      )}
    </Dialog>
  )
}
