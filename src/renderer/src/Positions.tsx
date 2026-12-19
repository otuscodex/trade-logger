import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpCircle, CheckCircle2, Code2, Coins, LineChart, HandCoins, History, Home, Loader2, Megaphone, Pencil, Plus, Receipt, RefreshCw, Scissors, Search, Settings as SettingsIcon, ShoppingCart, Sparkles, Trash2, TrendingDown, Undo2, Wallet } from 'lucide-react'
import type { PositionsResult } from '../../main/positions'
import {
  isOpen,
  isTouched,
  lastSale,
  lotCost,
  lotsInFifoOrder,
  openLots,
  planSale,
  roundQuantity,
  isValidIsin,
  isValidQuantity,
  normalizeIsin,
  saleResult,
  summarize,
  splitLabel,
  lastSplit,
  allocateCapitalReturn,
  capitalReturnsTotal,
  heldOn,
  dividendsTotal,
  latentResult,
  totalReturn,
  type TotalReturn,
  type BuyInput,
  type Dividend,
  type DividendInput,
  type PositionPatch,
  type HistoryEntry,
  type Lot,
  type Position,
  type PositionsFile,
  type SellInput,
  type SplitInput,
  type CapitalReturn,
  type CapitalReturnInput,
  type Security,
  type SecurityKind,
  kindFromQuoteType,
  SECURITY_KIND_LABEL
} from '../../shared/positions'
import { AddSecurityDialog, EditSecurityDialog, SecurityDetail, SecurityList, KINDS } from './Securities'
import type { PriceQuote, PricesState, SecurityMatch } from '../../shared/prices'
import type { Proposal } from '../../shared/assistant'
import Settings from './Settings'
import Novedades from './Novedades'
import Dev from './Dev'
import TaxView from './TaxView'
import ImportView from './ImportView'
import EvolutionChart from './EvolutionChart'
import ThemePicker from './components/ThemePicker'
import { DEFAULT_SETTINGS, type AppSettings, type SettingsPatch } from '../../shared/settings'
import type { UpdateStatus } from '../../main'
import { IS_BETA } from '../../shared/edition'
import { Alert, Badge, Button, Card, Dialog, Field } from './components/ui'
import { formatDate, formatMoney, formatQuantity, numberToInput, parseNumber, today } from './format'
import logoNormal from './assets/logo.svg'
import logoBeta from './assets/logo-beta.svg'

const logo = IS_BETA ? logoBeta : logoNormal

type BuyInitial = { ticker?: string; isin?: string | null; quantity?: number | null; price?: number | null; date?: string | null; fee?: number | null; expectedSellFee?: number | null }
type SellInitial = { quantity?: number | null; price?: number | null; date?: string | null; fee?: number | null }
type DividendInitial = { date?: string | null; gross?: number | null; withholdingOrigin?: number | null; withholdingSpain?: number | null; net?: number | null }
type SplitInitial = { date?: string | null; from?: number | null; to?: number | null }
type CapitalReturnInitial = { date?: string | null; amount?: number | null }
type LotInitial = { date?: string; quantity?: number; price?: number; fee?: number; expectedSellFee?: number }

type DialogState =
  | { kind: 'buy'; position?: Position; security?: Security; initial?: BuyInitial; fromAssistant?: boolean }
  | { kind: 'add-security'; initialQuery?: string; fromAssistant?: boolean }
  | { kind: 'edit-security'; security: Security }
  | { kind: 'dividend'; position: Position; dividend?: Dividend; initial?: DividendInitial; fromAssistant?: boolean }
  | { kind: 'sell'; position: Position; initial?: SellInitial; fromAssistant?: boolean }
  | { kind: 'split'; position: Position; initial?: SplitInitial; fromAssistant?: boolean }
  | { kind: 'capital-return'; position: Position; initial?: CapitalReturnInitial; fromAssistant?: boolean }
  | { kind: 'edit-lot'; position: Position; lot: Lot; initial?: LotInitial; fromAssistant?: boolean }
  | { kind: 'confirm'; title: string; text: string; confirm: string; action: () => Promise<PositionsResult> }
  | null

type View = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'securities' } | { kind: 'security'; id: string } | { kind: 'import' } | { kind: 'history' } | { kind: 'tax' } | { kind: 'news' } | { kind: 'dev' } | { kind: 'settings' }

export default function Positions({ onHome }: { onHome: () => void }) {
  const api = window.trades
  const [data, setData] = useState<PositionsFile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>({ kind: 'list' })
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const changeSettings = async (patch: SettingsPatch): Promise<void> => {
    setSettings(await api.setSettings(patch))
  }
  const [showClosed, setShowClosed] = useState(false)
  const [showHidden, setShowHidden] = useState(false)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [prices, setPrices] = useState<PricesState>({ quotes: {}, error: null })
  const [refreshing, setRefreshing] = useState(false)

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
    // Una vez, los valores pasan a su bolsa principal (si cambia algo, llegan los datos nuevos).
    api.listPositions().then(apply).then(() => api.usePrimaryMarkets()).then((r) => { if (r) apply(r) })
    api.getSettings().then(setSettings)
    api.getPrices().then(setPrices)
  }, [])

  // Se actualizan los precios de las posiciones abiertas y de los valores visibles.
  const openSymbols = useMemo(
    () => [...new Set([
      ...(data?.positions ?? []).filter(isOpen).map((p) => p.ticker),
      ...(data?.securities ?? []).filter((s) => !s.hidden).map((s) => s.ticker)
    ])].sort().join(','),
    [data]
  )
  const refreshPrices = async (): Promise<void> => {
    if (!openSymbols) return
    setRefreshing(true)
    setPrices(await api.refreshPrices(openSymbols.split(',')))
    setRefreshing(false)
  }
  // Al abrir y cada 5 minutos. Los precios llegan con unos 15 minutos de retraso.
  useEffect(() => {
    refreshPrices()
    const t = setInterval(refreshPrices, 5 * 60 * 1000)
    return () => clearInterval(t)
  }, [openSymbols])

  const close = (): void => {
    setDialog(null)
    setError(null)
  }
  const submit = async (p: Promise<PositionsResult>): Promise<void> => {
    if (apply(await p)) setDialog(null)
  }

  // Convierte una propuesta del intérprete en el formulario correspondiente, ya relleno.
  const openProposal = (proposal: Proposal): void => {
    if (!data) return
    const pos = (id: string) => data.positions.find((p) => p.id === id)
    switch (proposal.kind) {
      case 'buy': {
        const existing =
          (proposal.isin ? data.positions.find((p) => p.isin === proposal.isin) : undefined) ??
          data.positions.find((p) => p.ticker === proposal.ticker)
        const security = existing ? undefined :
          (proposal.isin ? data.securities.find((s) => s.isin === proposal.isin) : undefined) ??
          data.securities.find((s) => s.ticker === proposal.ticker)
        setDialog({ kind: 'buy', position: existing, security, initial: proposal, fromAssistant: true })
        break
      }
      case 'sell': {
        const p = pos(proposal.positionId)
        if (p) setDialog({ kind: 'sell', position: p, initial: proposal, fromAssistant: true })
        break
      }
      case 'edit-lot': {
        const p = pos(proposal.positionId)
        const lot = p?.lots.find((l) => l.id === proposal.lotId)
        if (p && lot) setDialog({ kind: 'edit-lot', position: p, lot, initial: proposal.changes, fromAssistant: true })
        break
      }
      case 'dividend': {
        const p = pos(proposal.positionId)
        if (p) setDialog({ kind: 'dividend', position: p, initial: proposal, fromAssistant: true })
        break
      }
      case 'split': {
        const p = pos(proposal.positionId)
        if (p) setDialog({ kind: 'split', position: p, initial: proposal, fromAssistant: true })
        break
      }
      case 'capital-return': {
        const p = pos(proposal.positionId)
        if (p) setDialog({ kind: 'capital-return', position: p, initial: proposal, fromAssistant: true })
        break
      }
      case 'delete-lot': {
        const p = pos(proposal.positionId)
        const lot = p?.lots.find((l) => l.id === proposal.lotId)
        if (p && lot) {
          setDialog({
            kind: 'confirm',
            title: 'Borrar lote',
            text: `Propuesta: borrar la compra del ${formatDate(lot.date)} de ${formatQuantity(lot.quantity)} acciones de ${p.ticker}. Quedará anotado en el historial.`,
            confirm: 'Borrar',
            action: () => api.deleteLot(p.id, lot.id)
          })
        }
        break
      }
      case 'add-security': {
        // Lleva a Valores y abre «Añadir valor» con la búsqueda hecha: siempre se confirma.
        setView({ kind: 'securities' })
        setDialog({ kind: 'add-security', initialQuery: proposal.query, fromAssistant: true })
        break
      }
      case 'undo-sale': {
        const p = pos(proposal.positionId)
        if (p) {
          setDialog({
            kind: 'confirm',
            title: `Deshacer la última venta de ${p.ticker}`,
            text: 'Los lotes de esa venta volverán a estar abiertos. Quedará anotado en el historial.',
            confirm: 'Deshacer venta',
            action: () => api.undoLastSale(p.id)
          })
        }
        break
      }
    }
  }

  const selected = view.kind === 'detail' ? data?.positions.find((p) => p.id === view.id) ?? null : null
  const selectedSecurity = view.kind === 'security' ? data?.securities.find((s) => s.id === view.id) ?? null : null
  const securityOfPosition = (p: Position): Security | undefined => data?.securities.find((s) => s.id === p.securityId)

  return (
    <div className="page">
      <header className="header header-app">
        <img src={logo} alt="" width={40} height={40} />
        <div>
          <h1>Trade Logger{IS_BETA ? <span className="badge badge-beta">Beta</span> : null}</h1>
          <p className="muted">Posiciones por lotes, vendidas siempre en orden FIFO.</p>
        </div>
        <div className="header-actions">
          <UpdateButton />
          <ThemePicker value={settings.theme} onChange={(theme) => changeSettings({ theme })} />
          <PricesStatus prices={prices} refreshing={refreshing} onRefresh={refreshPrices} />
          <Button variant="ghost" size="sm" onClick={() => setView({ kind: 'settings' })}>
            <SettingsIcon size={16} /> Ajustes
          </Button>
          <Button variant="ghost" size="sm" onClick={onHome}>
            <Home size={16} /> Inicio
          </Button>
          <Button onClick={() => setDialog({ kind: 'buy' })}>
            <Plus size={16} /> Nueva compra
          </Button>
        </div>
      </header>

      <AssistantBar onProposal={openProposal} onOpenSettings={() => setView({ kind: 'settings' })} />

      <nav className="tabs">
        <button className={`tab ${view.kind === 'list' || view.kind === 'detail' ? 'active' : ''}`} onClick={() => setView({ kind: 'list' })}>
          <Wallet size={16} /> Posiciones
        </button>
        <button className={`tab ${view.kind === 'securities' || view.kind === 'security' ? 'active' : ''}`} onClick={() => setView({ kind: 'securities' })}>
          <LineChart size={16} /> Valores
        </button>
        <button className={`tab ${view.kind === 'history' ? 'active' : ''}`} onClick={() => setView({ kind: 'history' })}>
          <History size={16} /> Historial
        </button>
        <button className={`tab ${view.kind === 'tax' ? 'active' : ''}`} onClick={() => setView({ kind: 'tax' })}>
          <Receipt size={16} /> Informe fiscal
        </button>
        <button className={`tab ${view.kind === 'news' ? 'active' : ''}`} onClick={() => setView({ kind: 'news' })}>
          <Megaphone size={16} /> Novedades
        </button>
        {settings.devMode && (
          <button className={`tab ${view.kind === 'dev' ? 'active' : ''}`} onClick={() => setView({ kind: 'dev' })}>
            <Code2 size={16} /> Dev
          </button>
        )}
        <button className={`tab ${view.kind === 'settings' ? 'active' : ''}`} onClick={() => setView({ kind: 'settings' })}>
          <SettingsIcon size={16} /> Ajustes
        </button>
      </nav>

      {error && !dialog && <Alert>{error}</Alert>}
      {prices.error && <Alert tone="warning">{prices.error}</Alert>}

      {!data ? null : view.kind === 'settings' ? (
        <Settings settings={settings} onChange={changeSettings} onRestored={() => { api.listPositions().then(apply); api.getSettings().then(setSettings) }} onImport={() => setView({ kind: 'import' })} />
      ) : view.kind === 'import' ? (
        <ImportView
          defaultFee={settings.defaultFee}
          currentPositions={data.positions.length}
          onDone={() => { api.listPositions().then(apply) }}
          onOpenSettings={() => setView({ kind: 'settings' })}
          onBack={() => setView({ kind: 'list' })}
        />
      ) : view.kind === 'dev' && settings.devMode ? (
        <Dev />
      ) : view.kind === 'tax' ? (
        <TaxView positions={data.positions} />
      ) : view.kind === 'news' ? (
        <Novedades />
      ) : view.kind === 'history' ? (
        <HistoryView entries={data.history} />
      ) : view.kind === 'securities' ? (
        <SecurityList
          data={data}
          prices={prices}
          showHidden={showHidden}
          onToggleHidden={() => setShowHidden((v) => !v)}
          onOpen={(id) => setView({ kind: 'security', id })}
          onAdd={() => setDialog({ kind: 'add-security' })}
        />
      ) : view.kind === 'security' ? (
        selectedSecurity ? (
          <SecurityDetail
            data={data}
            security={selectedSecurity}
            prices={prices}
            onBack={() => setView({ kind: 'securities' })}
            onEdit={() => setDialog({ kind: 'edit-security', security: selectedSecurity })}
            onBuy={() => {
              const p = data.positions.find((x) => x.securityId === selectedSecurity.id)
              setDialog(p ? { kind: 'buy', position: p } : { kind: 'buy', security: selectedSecurity })
            }}
            onOpenPosition={(id) => setView({ kind: 'detail', id })}
            onHide={() => submit(api.setSecurityHidden(selectedSecurity.id, true))}
            onShow={() => submit(api.setSecurityHidden(selectedSecurity.id, false))}
            onDelete={() =>
              setDialog({
                kind: 'confirm',
                title: `Eliminar ${selectedSecurity.name || selectedSecurity.ticker}`,
                text: 'El valor deja de estar en seguimiento. No tiene operaciones, así que no se pierde nada. Quedará anotado en el historial.',
                confirm: 'Eliminar',
                action: () => api.deleteSecurity(selectedSecurity.id)
              })
            }
          />
        ) : (
          <Card className="empty"><p className="muted">Ese valor ya no existe.</p><Button variant="outline" onClick={() => setView({ kind: 'securities' })}>Volver a Valores</Button></Card>
        )
      ) : selected ? (
        <PositionDetail
          position={selected}
          onOpenSecurity={() => setView({ kind: 'security', id: selected.securityId })}
          quote={quoteFor(prices, selected)}
          onBack={() => setView({ kind: 'list' })}
          onBuyMore={() => setDialog({ kind: 'buy', position: selected })}
          onEditPosition={() => { const sec = securityOfPosition(selected); if (sec) setDialog({ kind: 'edit-security', security: sec }) }}
          onAddDividend={() => setDialog({ kind: 'dividend', position: selected })}
          onEditDividend={(dividend) => setDialog({ kind: 'dividend', position: selected, dividend })}
          onDeleteDividend={(d) =>
            setDialog({
              kind: 'confirm',
              title: 'Borrar dividendo',
              text: `Se borrará el dividendo del ${formatDate(d.date)} de ${formatMoney(d.gross ?? d.net, selected.currency)}${d.gross === null ? ' netos' : ' brutos'}. Quedará anotado en el historial.`,
              confirm: 'Borrar',
              action: () => api.deleteDividend(selected.id, d.id)
            })
          }
          onSell={() => setDialog({ kind: 'sell', position: selected })}
          onAddSplit={() => setDialog({ kind: 'split', position: selected })}
          onAddCapitalReturn={() => setDialog({ kind: 'capital-return', position: selected })}
          onDeleteCapitalReturn={(c) =>
            setDialog({
              kind: 'confirm',
              title: 'Borrar devolución de prima',
              text: `Se borrará la devolución de prima del ${formatDate(c.date)} de ${formatMoney(c.amount, selected.currency)}: el coste de adquisición de esas acciones vuelve a ser el de compra, también en las ventas ya hechas. Quedará anotado en el historial.`,
              confirm: 'Borrar',
              action: () => api.deleteCapitalReturn(selected.id, c.id)
            })
          }
          onUndoSplit={() => {
            const last = lastSplit(selected)
            if (!last) return
            setDialog({
              kind: 'confirm',
              title: 'Deshacer el último split',
              text: `Se deshará el split ${splitLabel(last)} del ${formatDate(last.date)}: los lotes y ventas anteriores vuelven a sus cantidades y precios originales. Quedará anotado en el historial.`,
              confirm: 'Deshacer split',
              action: () => api.undoLastSplit(selected.id)
            })
          }}
          onEditLot={(lot) => setDialog({ kind: 'edit-lot', position: selected, lot })}
          onDeleteLot={(lot) =>
            setDialog({
              kind: 'confirm',
              title: 'Borrar lote',
              text: `Se borrará la compra del ${formatDate(lot.date)} de ${formatQuantity(lot.quantity)} acciones de ${selected.ticker}. Quedará anotado en el historial.`,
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
          prices={prices}
          showClosed={showClosed}
          onToggleClosed={() => setShowClosed((v) => !v)}
          onOpen={(id) => setView({ kind: 'detail', id })}
          onBuy={() => setDialog({ kind: 'buy' })}
          onImport={() => setView({ kind: 'import' })}
        />
      )}

      {dialog?.kind === 'buy' && (
        <BuyDialog defaultFee={settings.defaultFee} position={dialog.position} security={dialog.security} initial={dialog.initial} fromAssistant={dialog.fromAssistant} error={error} onClose={close} onSubmit={(i) => submit(api.buy(i))} />
      )}
      {dialog?.kind === 'dividend' && (
        <DividendDialog
          position={dialog.position}
          dividend={dialog.dividend}
          initial={dialog.initial}
          fromAssistant={dialog.fromAssistant}
          error={error}
          onClose={close}
          onSubmit={(input) => submit(dialog.dividend ? api.updateDividend(dialog.dividend.id, input) : api.addDividend(input))}
        />
      )}
      {dialog?.kind === 'split' && (
        <SplitDialog position={dialog.position} initial={dialog.initial} fromAssistant={dialog.fromAssistant} error={error} onClose={close} onSubmit={(i) => submit(api.addSplit(i))} />
      )}
      {dialog?.kind === 'capital-return' && (
        <CapitalReturnDialog position={dialog.position} initial={dialog.initial} fromAssistant={dialog.fromAssistant} error={error} onClose={close} onSubmit={(i) => submit(api.addCapitalReturn(i))} />
      )}
      {dialog?.kind === 'add-security' && (
        <AddSecurityDialog
          error={error}
          initialQuery={dialog.initialQuery}
          fromAssistant={dialog.fromAssistant}
          onClose={close}
          onSubmit={async (input) => {
            const result = await api.addSecurity(input)
            if (apply(result) && result.ok) {
              setDialog(null)
              const added = result.data.securities.find((x) => x.isin === input.isin)
              if (added) setView({ kind: 'security', id: added.id })
            }
          }}
        />
      )}
      {dialog?.kind === 'edit-security' && (
        <EditSecurityDialog security={dialog.security} error={error} onClose={close} onSubmit={(patch) => submit(api.updateSecurity(dialog.security.id, patch))} />
      )}
      {dialog?.kind === 'sell' && (
        <SellDialog defaultFee={settings.defaultFee} position={dialog.position} initial={dialog.initial} fromAssistant={dialog.fromAssistant} error={error} onClose={close} onSubmit={(i) => submit(api.sell(i))} />
      )}
      {dialog?.kind === 'edit-lot' && (
        <EditLotDialog
          position={dialog.position}
          lot={dialog.lot}
          initial={dialog.initial}
          fromAssistant={dialog.fromAssistant}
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
                    if (view.kind === 'security' && !result.data.securities.some((x) => x.id === view.id)) {
                      setView({ kind: 'securities' })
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

// Retorno total: importe y porcentaje sobre lo invertido. Sin precio, se marca como incompleto.
function TotalCell({ t, currency }: { t: TotalReturn; currency: string }) {
  return (
    <div className="stack" title={t.complete ? undefined : 'Sin precio actual: no incluye lo que queda abierto'}>
      <Pnl value={t.total} currency={currency} />
      {t.complete ? <Pct value={t.pct} /> : <span className="muted small">sin latente</span>}
    </div>
  )
}

function Pct({ value }: { value: number | null }) {
  if (value === null || !Number.isFinite(value)) return null
  return <span className={`pct ${value >= 0 ? 'pnl-up' : 'pnl-down'}`}>{value > 0 ? '+' : ''}{value.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %</span>
}

// Precio actual en la divisa de la posición (euros en las nuevas): si el valor cotiza en otra
// divisa, se usa el precio ya pasado a euros. Una posición antigua en otra divisa solo usa su cotización.
function quoteFor(prices: PricesState, p: Position): PriceQuote | null {
  const q = prices.quotes[p.ticker.toUpperCase()]
  if (!q) return null
  if (q.currency === p.currency) return q
  if (p.currency === 'EUR' && typeof q.eurPrice === 'number' && q.eurPrice > 0) return { ...q, price: q.eurPrice, currency: 'EUR' }
  return null
}

// Valor actual y resultado latente de unos lotes abiertos, descontando comisiones de compra y de venta previstas.
const latent = latentResult

function timeAgo(iso: string | null): string {
  if (!iso) return ''
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'ahora mismo'
  if (min < 60) return `hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `hace ${h} h`
  return new Date(iso).toLocaleDateString('es-ES')
}

function PricesStatus({ prices, refreshing, onRefresh }: { prices: PricesState; refreshing: boolean; onRefresh: () => void }) {
  const last = Object.values(prices.quotes).map((q) => q.fetchedAt).sort().at(-1) ?? null
  return (
    <Button variant="ghost" size="sm" onClick={onRefresh} disabled={refreshing} title="Precios de Yahoo Finance, con unos 15 minutos de retraso">
      {refreshing ? <Loader2 size={16} className="spin" /> : <RefreshCw size={16} />}
      {refreshing ? 'Actualizando…' : last ? `Precios ${timeAgo(last)}` : 'Actualizar precios'}
    </Button>
  )
}

// Aviso discreto cuando hay una versión nueva ya descargada. La app la busca cada hora;
// el usuario decide cuándo reiniciar y, si no lo hace, se instala al cerrar.
function UpdateButton() {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' })
  useEffect(() => {
    window.trades.getUpdateStatus().then((s) => setStatus(s as UpdateStatus))
    return window.trades.onUpdateStatus((s) => setStatus(s as UpdateStatus))
  }, [])
  if (status.state !== 'ready') return null
  return (
    <Button
      variant="outline"
      size="sm"
      className="update-button"
      title={`La versión ${status.version} está descargada. Se instalará al reiniciar o al cerrar la app.`}
      onClick={() => window.trades.installUpdate()}
    >
      <ArrowUpCircle size={16} /> Actualizar a {status.version}
    </Button>
  )
}

// ---------- Intérprete ----------

function AssistantBar({ onProposal, onOpenSettings }: { onProposal: (p: Proposal) => void; onOpenSettings: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; needsKey: boolean } | null>(null)

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    setMessage(null)
    const r = await window.trades.interpret(text)
    setBusy(false)
    if (r.ok) {
      setText('')
      onProposal(r.proposal)
    } else {
      setMessage({ text: r.message, needsKey: r.reason === 'no-key' })
    }
  }

  return (
    <form className="assistant card" onSubmit={submit}>
      <Sparkles size={18} className="assistant-icon" />
      <input
        className="assistant-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Dime qué has hecho: «He comprado 20 Apple a 182,50 con 4,50 de comisión»…"
        maxLength={500}
        disabled={busy}
      />
      <Button type="submit" size="sm" disabled={busy || !text.trim()}>
        {busy ? <Loader2 size={16} className="spin" /> : null} {busy ? 'Interpretando…' : 'Interpretar'}
      </Button>
      <p className="assistant-hint muted small">
        Escribe en lenguaje natural lo que has hecho, o pide seguir un valor («añade Tesla como valor»). Siempre podrás revisar antes de guardar.
      </p>
      {message && (
        <div className="assistant-message">
          <Alert tone="warning">
            {message.text}{' '}
            {message.needsKey && <button type="button" className="link" onClick={onOpenSettings}>Ir a Ajustes</button>}
          </Alert>
        </div>
      )}
    </form>
  )
}

// ---------- Lista ----------

function PositionList({
  positions, prices, showClosed, onToggleClosed, onOpen, onBuy, onImport
}: {
  positions: Position[]
  prices: PricesState
  showClosed: boolean
  onToggleClosed: () => void
  onOpen: (id: string) => void
  onBuy: () => void
  onImport: () => void
}) {
  const rows = useMemo(
    () =>
      positions
        .filter((p) => showClosed || isOpen(p))
        .map((p) => {
          const q = quoteFor(prices, p)
          return { p, s: summarize(p), q, l: q ? latent(openLots(p), q.price) : null, t: totalReturn(p, q ? q.price : null) }
        })
        .sort((a, b) => a.p.ticker.localeCompare(b.p.ticker)),
    [positions, showClosed, prices]
  )
  const closedCount = positions.filter((p) => !isOpen(p)).length

  if (positions.length === 0) {
    return (
      <Card className="empty">
        <ShoppingCart size={28} className="empty-icon" />
        <h2>Aún no tienes posiciones</h2>
        <p className="muted">Registra tu primera compra para empezar, o importa tu historial desde un Excel.</p>
        <div className="actions">
          <Button onClick={onBuy}><Plus size={16} /> Nueva compra</Button>
          <Button variant="outline" onClick={onImport}>Importar desde Excel</Button>
        </div>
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
              <th className="num">Lotes</th>
              <th className="num">Acciones</th>
              <th className="num">Precio medio</th>
              <th className="num">Precio actual</th>
              <th className="num">Coste</th>
              <th className="num">Valor actual</th>
              <th className="num">Resultado latente</th>
              <th className="num">Realizado</th>
              <th className="num">Dividendos</th>
              <th className="num">Retorno total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, s, q, l, t }) => (
              <tr key={p.id} className="clickable" onClick={() => onOpen(p.id)}>
                <td>
                  <div className="ticker">{p.ticker}</div>
                  {p.name && <div className="muted small">{p.name}</div>}
                  <div className="muted small">{[p.isin, p.exchange].filter(Boolean).join(' · ')}{p.currency !== 'EUR' && <> <Badge>{p.currency}</Badge></>}</div>
                </td>
                <td className="num">{s.openLots > 0 ? s.openLots : <Badge>Cerrada</Badge>}</td>
                <td className="num">{s.openShares > 0 ? formatQuantity(s.openShares) : '—'}</td>
                <td className="num">{s.openShares > 0 ? formatMoney(s.averagePrice, p.currency) : '—'}</td>
                <td className="num">{s.openShares > 0 && q ? formatMoney(q.price, p.currency) : '—'}</td>
                <td className="num">{s.openShares > 0 ? formatMoney(s.openCost, p.currency) : '—'}</td>
                <td className="num">{s.openShares > 0 && l ? formatMoney(l.value, p.currency) : '—'}</td>
                <td className="num">
                  {s.openShares > 0 && l ? (
                    <div className="stack"><Pnl value={l.result} currency={p.currency} /><Pct value={l.pct} /></div>
                  ) : '—'}
                </td>
                <td className="num">{p.sales.length ? <Pnl value={s.realized} currency={p.currency} /> : '—'}</td>
                <td className="num">{p.dividends.length ? <Pnl value={t.dividends} currency={p.currency} /> : '—'}</td>
                <td className="num"><TotalCell t={t} currency={p.currency} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted small table-note">
        Precios de Yahoo Finance con unos 15 minutos de retraso. El resultado latente descuenta las comisiones de compra y las de venta previstas.
        El retorno total suma realizado, dividendos brutos y latente; el porcentaje es sobre lo invertido en todas las compras.
      </p>
    </Card>
  )
}

// ---------- Detalle ----------

function PositionDetail({
  position: p, quote: q, onBack, onOpenSecurity, onBuyMore, onEditPosition, onAddDividend, onEditDividend, onDeleteDividend, onSell, onAddSplit, onUndoSplit, onAddCapitalReturn, onDeleteCapitalReturn, onEditLot, onDeleteLot, onUndoSale
}: {
  position: Position
  quote: PriceQuote | null
  onBack: () => void
  onOpenSecurity: () => void
  onBuyMore: () => void
  onEditPosition: () => void
  onAddDividend: () => void
  onEditDividend: (d: Dividend) => void
  onDeleteDividend: (d: Dividend) => void
  onSell: () => void
  onAddSplit: () => void
  onUndoSplit: () => void
  onAddCapitalReturn: () => void
  onDeleteCapitalReturn: (c: CapitalReturn) => void
  onEditLot: (lot: Lot) => void
  onDeleteLot: (lot: Lot) => void
  onUndoSale: () => void
}) {
  const s = summarize(p)
  const lots = lotsInFifoOrder(p)
  const open = openLots(p)
  const openById = new Map(open.map((x) => [x.id, x]))
  const nextToSell = open[0]?.id
  const sales = [...p.sales].sort((a, b) => b.date.localeCompare(a.date))
  const last = lastSale(p)
  const l = q && s.openLots ? latent(open, q.price) : null

  return (
    <div className="detail">
      <div className="detail-header">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft size={16} /> Posiciones</Button>
        <div className="detail-title">
          <h2>{p.ticker}</h2>
          {p.name && <span className="muted">{p.name}</span>}
          {p.exchange && <Badge>{p.exchange}</Badge>}
          {p.isin && <Badge>{p.isin}</Badge>}
          {p.currency !== 'EUR' && <Badge>{p.currency}</Badge>}
        </div>
        <div className="header-actions">
          <Button variant="ghost" onClick={onOpenSecurity} title="Gráfica y datos básicos del valor"><LineChart size={16} /> Ver valor</Button>
          <Button variant="ghost" onClick={onEditPosition} title="Ticker, nombre, ISIN y tipo"><Pencil size={16} /> Editar valor</Button>
          <Button variant="ghost" onClick={onAddSplit} disabled={p.lots.length === 0} title="Split o contrasplit"><Scissors size={16} /> Split</Button>
          <Button variant="ghost" onClick={onAddCapitalReturn} disabled={p.lots.length === 0 || p.currency !== 'EUR'} title="Devolución de prima o de capital: reduce el coste de adquisición"><HandCoins size={16} /> Devolución de prima</Button>
          <Button variant="outline" onClick={onAddDividend}><Coins size={16} /> Dividendo</Button>
          <Button variant="outline" onClick={onSell} disabled={s.openLots === 0}>
            <TrendingDown size={16} /> Vender
          </Button>
          <Button onClick={onBuyMore}><Plus size={16} /> Comprar más</Button>
        </div>
      </div>

      <div className="stats">
        <Stat label="Acciones abiertas" value={formatQuantity(s.openShares)} hint={`En ${s.openLots} ${s.openLots === 1 ? 'lote' : 'lotes'}`} />
        <Stat label="Precio actual" value={q ? formatMoney(q.price, p.currency) : '—'}
          hint={q ? `Precio medio ${s.openShares ? formatMoney(s.averagePrice, p.currency) : '—'} · ${q.marketTime ? new Date(q.marketTime).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : ''}` : 'Sin precio todavía'} />
        <Stat label="Resultado latente" value={l ? <Pnl value={l.result} currency={p.currency} /> : '—'}
          hint={l ? `${l.pct >= 0 ? '+' : ''}${l.pct.toLocaleString('es-ES', { maximumFractionDigits: 2 })} % · Valor actual ${formatMoney(l.value, p.currency)}` : undefined} />
        <Stat label="Coste abierto" value={s.openShares ? formatMoney(s.openCost, p.currency) : '—'}
          hint={`Con comisiones de compra${p.capitalReturns.length ? ', menos devoluciones de prima' : ''}. Venta prevista: ${formatMoney(s.expectedSellFees, p.currency)}`} />
        <Stat label="Resultado realizado" value={p.sales.length ? <Pnl value={s.realized} currency={p.currency} /> : '—'}
          hint="Ventas menos coste y comisiones" />
        {(() => {
          const t = totalReturn(p, q ? q.price : null)
          return (
            <Stat label="Retorno total" value={<Pnl value={t.total} currency={p.currency} />}
              hint={`Realizado + dividendos + latente${t.complete ? '' : ' (sin precio: falta el latente)'} · ${t.pct !== null && t.complete ? `${t.pct >= 0 ? '+' : ''}${t.pct.toLocaleString('es-ES', { maximumFractionDigits: 2 })} % sobre ` : ''}${formatMoney(t.invested, p.currency)} invertidos`} />
          )
        })()}
        <Stat label="Dividendos" value={p.dividends.length ? <Pnl value={dividendsTotal(p)} currency={p.currency} /> : '—'}
          hint={p.dividends.some((d) => d.gross === null) ? 'Brutos; los que no tienen bruto cuentan por el neto' : 'Brutos, sin restar retenciones'} />
      </div>

      <EvolutionChart position={p} />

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
              <th className="num">Resultado latente</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lots.map((lot) => {
              const rest = openById.get(lot.id) // lo que queda abierto del lote, con sus comisiones en proporción
              const touched = isTouched(p, lot.id)
              const lastSaleOfLot = touched
                ? p.sales.filter((x) => x.parts.some((part) => part.lotId === lot.id)).map((x) => x.date).sort().pop()
                : undefined
              return (
                <tr key={lot.id} className={rest ? '' : 'row-closed'}>
                  <td>{formatDate(lot.date)}</td>
                  <td className="num">
                    {rest && touched ? (
                      <div className="stack">{formatQuantity(lot.quantity)}<span className="muted small">quedan {formatQuantity(rest.quantity)}</span></div>
                    ) : formatQuantity(lot.quantity)}
                  </td>
                  <td className="num">{formatMoney(lot.price, p.currency)}</td>
                  <td className="num">{formatMoney(lot.fee, p.currency)}</td>
                  <td className="num">
                    {(() => {
                      const returned = p.capitalReturns.reduce((t, c) => t + (c.allocations.find((a) => a.lotId === lot.id)?.amount ?? 0), 0)
                      return returned > 0
                        ? <div className="stack">{formatMoney(lotCost(lot), p.currency)}<span className="muted small">− {formatMoney(returned, p.currency)} de prima</span></div>
                        : formatMoney(lotCost(lot), p.currency)
                    })()}
                  </td>
                  <td className="num">{rest ? formatMoney(rest.expectedSellFee, p.currency) : '—'}</td>
                  {p.currency !== 'EUR' && <td className="num">{lot.eurRate ? formatQuantity(lot.eurRate) : <Badge tone="warning">Falta</Badge>}</td>}
                  <td className="num">
                    {rest && q ? (() => {
                      const r = latent([rest], q.price)
                      return <div className="stack"><Pnl value={r.result} currency={p.currency} /><Pct value={r.pct} /></div>
                    })() : '—'}
                  </td>
                  <td>
                    {!rest ? <Badge>Vendido el {formatDate(lastSaleOfLot ?? lot.date)}</Badge>
                      : lot.id === nextToSell ? <Badge tone="info">Siguiente en venderse</Badge>
                      : <Badge tone="success">Abierto</Badge>}
                  </td>
                  <td className="row-actions">
                    {!touched && !p.capitalReturns.some((c) => c.allocations.some((a) => a.lotId === lot.id)) && (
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
                    <td className="num">{sale.parts.length}</td>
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
      {p.dividends.length > 0 && <DividendsCard position={p} onEdit={onEditDividend} onDelete={onDeleteDividend} />}
      {p.capitalReturns.length > 0 && <CapitalReturnsCard position={p} onDelete={onDeleteCapitalReturn} />}
      {p.splits.length > 0 && <SplitsCard position={p} onUndo={onUndoSplit} />}
    </div>
  )
}

function DividendsCard({ position: p, onEdit, onDelete }: { position: Position; onEdit: (d: Dividend) => void; onDelete: (d: Dividend) => void }) {
  const rows = [...p.dividends].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Card className="table-card">
      <div className="table-toolbar"><h2>Dividendos</h2><span className="muted small">El rendimiento usa el bruto; las retenciones quedan anotadas para la declaración.</span></div>
      <table className="table">
        <thead>
          <tr>
            <th>Cobro</th>
            <th className="num">Bruto</th>
            <th className="num">Retención en origen</th>
            <th className="num">Retención española</th>
            <th className="num">Neto</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td>{formatDate(d.date)}</td>
              <td className="num">{d.gross === null ? <Badge tone="warning">Pendiente</Badge> : formatMoney(d.gross, p.currency)}</td>
              <td className="num">{d.gross === null ? '—' : formatMoney(d.withholdingOrigin, p.currency)}</td>
              <td className="num">{d.gross === null ? '—' : formatMoney(d.withholdingSpain, p.currency)}</td>
              <td className="num">{formatMoney(d.net, p.currency)}</td>
              <td className="row-actions">
                <Button variant="ghost" size="sm" onClick={() => onEdit(d)} title="Corregir"><Pencil size={14} /></Button>
                <Button variant="ghost" size="sm" onClick={() => onDelete(d)} title="Borrar"><Trash2 size={14} /></Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

function CapitalReturnsCard({ position: p, onDelete }: { position: Position; onDelete: (c: CapitalReturn) => void }) {
  const rows = [...p.capitalReturns].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Card className="table-card">
      <div className="table-toolbar">
        <h2>Devoluciones de prima</h2>
        <span className="muted small">No son rendimiento: reducen el coste de adquisición de las acciones que tenías ese día. Total {formatMoney(capitalReturnsTotal(p), p.currency)}.</span>
      </div>
      <table className="table">
        <thead>
          <tr><th>Cobro</th><th className="num">Importe</th><th className="num">Acciones</th><th className="num">Por acción</th><th className="num">Lotes</th><th /></tr>
        </thead>
        <tbody>
          {rows.map((c) => {
            const shares = c.allocations.reduce((t, a) => t + heldOn(p, a.lotId, c.date), 0)
            return (
              <tr key={c.id}>
                <td>{formatDate(c.date)}</td>
                <td className="num">{formatMoney(c.amount, p.currency)}</td>
                <td className="num">{formatQuantity(roundQuantity(shares))}</td>
                <td className="num">{shares > 0 ? formatMoney(c.amount / shares, p.currency) : '—'}</td>
                <td className="num">{c.allocations.length}</td>
                <td className="row-actions">
                  <Button variant="ghost" size="sm" onClick={() => onDelete(c)} title="Borrar"><Trash2 size={14} /></Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Card>
  )
}

function SplitsCard({ position: p, onUndo }: { position: Position; onUndo: () => void }) {
  const rows = [...p.splits].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Card className="table-card">
      <div className="table-toolbar">
        <h2>Splits</h2>
        <span className="muted small">Las compras y ventas anteriores se muestran en acciones nuevas, con los mismos importes.</span>
        <Button variant="ghost" size="sm" onClick={onUndo}><Undo2 size={16} /> Deshacer el último</Button>
      </div>
      <table className="table">
        <thead>
          <tr><th>Fecha</th><th>Proporción</th><th className="num">Lotes ajustados</th><th className="num">Ventas ajustadas</th></tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              <td>{formatDate(s.date)}</td>
              <td>{splitLabel(s)}</td>
              <td className="num">{s.lots.length}</td>
              <td className="num">{s.sales.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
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
  'undo-sale': { text: 'Venta deshecha', tone: 'warning' },
  'edit-position': { text: 'Corrección del valor', tone: 'warning' },
  dividend: { text: 'Dividendo', tone: 'success' },
  'edit-dividend': { text: 'Corrección de dividendo', tone: 'warning' },
  'delete-dividend': { text: 'Dividendo borrado', tone: 'warning' },
  split: { text: 'Split', tone: 'info' },
  'undo-split': { text: 'Split deshecho', tone: 'warning' },
  'capital-return': { text: 'Devolución de prima', tone: 'success' },
  'delete-capital-return': { text: 'Devolución borrada', tone: 'warning' },
  import: { text: 'Importado', tone: 'info' },
  'add-security': { text: 'Valor añadido', tone: 'success' },
  'edit-security': { text: 'Corrección del valor', tone: 'warning' },
  'hide-security': { text: 'Valor oculto', tone: 'neutral' },
  'show-security': { text: 'Valor visible', tone: 'neutral' },
  'delete-security': { text: 'Valor eliminado', tone: 'warning' }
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

type RateFieldState = ReturnType<typeof useEcbRate>

// Rellena solo el tipo de referencia del BCE para la divisa y la fecha, mientras no se haya escrito a mano.
function useEcbRate(currency: string, date: string, initial = '', autoAtStart = true) {
  const [raw, setRawState] = useState(initial)
  const [manual, setManual] = useState(!autoAtStart)
  const [note, setNote] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      if (!autoAtStart) return
    } else {
      setManual(false)
    }
    if (currency === 'EUR' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return
    let cancelled = false
    setLoading(true)
    window.trades.ecbRate(currency, date).then((r) => {
      if (cancelled) return
      setLoading(false)
      if (r.ok) {
        setRawState((prev) => (manualRef.current ? prev : numberToInput(r.rate)))
        setNote(`Tipo BCE del ${formatDate(r.date)}${r.date !== date ? ' (último publicado antes de esa fecha)' : ''}.`)
      } else {
        setNote(r.error)
      }
    })
    return () => {
      cancelled = true
    }
  }, [currency, date])

  const manualRef = useRef(manual)
  manualRef.current = manual
  const setRaw = (v: string): void => {
    setManual(true)
    setRawState(v)
    setNote('Escrito a mano.')
  }
  return { raw, setRaw, loading, note }
}

function RateField({ currency, field }: { currency: string; field: RateFieldState }) {
  if (currency === 'EUR') return null
  return (
    <Field
      label={`Tipo de cambio BCE (1 EUR = … ${currency})`}
      hint={field.loading ? 'Consultando el BCE…' : field.note ?? 'Tipo de referencia oficial del BCE (el que publica el Banco de España).'}
    >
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

function AssistantNote({ show }: { show?: boolean }) {
  if (!show) return null
  return (
    <div className="assistant-note"><Sparkles size={14} /> Propuesta del intérprete: revisa los datos antes de guardar.</div>
  )
}

const QUANTITY_ERROR = 'La cantidad de acciones debe ser mayor que cero, con 6 decimales como máximo.'
const round2 = (n: number): number => Math.round(n * 100) / 100

const n2i = (v: number | null | undefined, fallback = ''): string => (v === null || v === undefined ? fallback : numberToInput(v))

function BuyDialog({
  defaultFee, position, security, initial, fromAssistant, error, onClose, onSubmit
}: {
  defaultFee: number | null
  position?: Position
  security?: Security // valor en seguimiento sin posición
  initial?: BuyInitial
  fromAssistant?: boolean
  error: string | null
  onClose: () => void
  onSubmit: (input: BuyInput) => Promise<void>
}) {
  const lastLot = position ? lotsInFifoOrder(position).at(-1) : undefined
  const known = position ?? security
  const [ticker, setTicker] = useState(known?.ticker ?? initial?.ticker ?? '')
  const [exchange, setExchange] = useState(known?.exchange ?? '')
  const [name, setName] = useState(known?.name ?? '')
  const [isin, setIsin] = useState(known?.isin ?? initial?.isin ?? '')
  const [kind, setKind] = useState<SecurityKind | ''>('')
  // Todo va en euros; solo una posición antigua en otra divisa sigue en la suya.
  const currency = position?.currency ?? 'EUR'
  const [date, setDate] = useState(initial?.date ?? today())
  const quantity = useNumberField(n2i(initial?.quantity))
  const price = useNumberField(n2i(initial?.price))
  // Comisiones propuestas: la que diga el intérprete, si no la de Ajustes y, si no hay, la del último lote.
  const fallbackFee = (last: number | undefined): string => (defaultFee !== null ? numberToInput(defaultFee) : last !== undefined ? numberToInput(last) : '')
  const fee = useNumberField(n2i(initial?.fee, fallbackFee(lastLot?.fee)))
  const sellFee = useNumberField(n2i(initial?.expectedSellFee, fallbackFee(lastLot?.expectedSellFee)))
  const rate = useEcbRate(currency, date)
  const [local, setLocal] = useState<string | null>(null)
  const [found, setFound] = useState<PriceQuote | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkedTicker, setCheckedTicker] = useState('')
  const [matches, setMatches] = useState<SecurityMatch[] | null>(null)
  const [searching, setSearching] = useState(false)

  const check = async (symbol = ticker): Promise<void> => {
    const t = symbol.trim().toUpperCase()
    if (!t || t === checkedTicker) return
    setChecking(true)
    const r = await window.trades.lookupTicker(t)
    setChecking(false)
    setCheckedTicker(t)
    if (r.ok) {
      setFound(r.quote)
      setLocal(null)
      setTicker(r.quote.symbol)
      setName(r.quote.name)
      setExchange(r.quote.exchange)
      const k = kindFromQuoteType(r.quote.quoteType)
      if (k) setKind((prev) => prev || k)
      const eurPrice = r.quote.currency === 'EUR' ? r.quote.price : r.quote.eurPrice
      if (!price.raw && eurPrice) price.setRaw(numberToInput(Number(eurPrice.toFixed(4))))
    } else {
      setFound(null)
      setLocal(r.error)
    }
  }

  // Busca en Yahoo los tickers de un ISIN (o de un nombre) para elegir de cuál se toma el precio.
  const searchIsin = async (): Promise<void> => {
    const q = isin.trim() || name.trim()
    if (!q) return setLocal('Escribe el ISIN o el nombre del valor.')
    setSearching(true)
    setMatches(null)
    const r = await window.trades.searchSecurities(q)
    setSearching(false)
    if (r.ok) {
      setMatches(r.matches)
      setLocal(null)
    } else {
      setLocal(r.error)
    }
  }

  const pick = (m: SecurityMatch): void => {
    setMatches(null)
    setTicker(m.symbol)
    setFound(null)
    check(m.symbol)
  }

  // Si viene del intérprete con un ticker nuevo, se comprueba al abrir.
  useEffect(() => {
    if (!known && initial?.ticker) check()
  }, [])

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!ticker.trim()) return setLocal('Falta el ticker.')
    if (!known && !isin.trim()) return setLocal('Falta el ISIN: un valor nuevo se añade a tus valores y se identifica por él.')
    if (isin.trim() && !isValidIsin(isin)) return setLocal('El ISIN no es válido (2 letras, 9 caracteres y un dígito de control).')
    if (!known && !kind) return setLocal('Elige el tipo de valor: acción, ETF o ETC.')
    if (rateInvalid(rate.raw)) return setLocal('El tipo de cambio no es válido.')
    if (!isValidQuantity(quantity.value)) return setLocal(QUANTITY_ERROR)
    if (!(price.value > 0)) return setLocal('El precio debe ser un número mayor que cero.')
    if (!(feeValue(fee.raw) >= 0) || !(feeValue(sellFee.raw) >= 0)) return setLocal('Revisa las comisiones.')
    setLocal(null)
    await onSubmit({
      securityId: security?.id, kind: kind || null,
      ticker, exchange, name, isin: isin.trim() ? normalizeIsin(isin) : null, date,
      quantity: quantity.value, price: price.value,
      fee: feeValue(fee.raw), expectedSellFee: feeValue(sellFee.raw), eurRate: rateValue(rate.raw)
    })
  }

  const locked = Boolean(known)
  const foundEur = found ? (found.currency === 'EUR' ? found.price : found.eurPrice ?? null) : null
  return (
    <form onSubmit={submit}>
      <Dialog
        title={position ? `Comprar más ${position.ticker}` : security ? `Comprar ${security.name || security.ticker}` : 'Nueva compra'}
        description="Cada compra es un lote, con importes en euros como los muestra el bróker. Admite fracciones de acción. Al vender, las acciones salen de los lotes más antiguos (FIFO)."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Guardar compra</Button>
          </>
        }
      >
        <AssistantNote show={fromAssistant} />
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          {!locked && (
            <Field label="ISIN" hint="Con él se busca el ticker y se identifica el valor. Si el valor es nuevo, se añade a tus valores.">
              <div className="input-with-action">
                <input
                  className="input"
                  value={isin}
                  onChange={(e) => setIsin(e.target.value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchIsin() } }}
                  autoFocus
                  placeholder="US0378331005"
                  maxLength={14}
                />
                <Button type="button" variant="secondary" size="sm" onClick={searchIsin} disabled={searching || (!isin.trim() && !name.trim())}>
                  {searching ? <Loader2 size={14} className="spin" /> : <Search size={14} />} Buscar
                </Button>
              </div>
            </Field>
          )}
          <Field label="Ticker de Yahoo Finance" hint="De aquí sale el precio actual. Fuera de EE. UU. lleva sufijo: SAN.MC, APC.DE…">
            <div className="input-with-action">
              <input
                className="input"
                value={ticker}
                onChange={(e) => { setTicker(e.target.value.toUpperCase()); setFound(null) }}
                onBlur={() => !locked && check()}
                onKeyDown={(e) => { if (e.key === 'Enter' && !found && !locked) { e.preventDefault(); check() } }}
                disabled={locked}
                placeholder="AAPL"
              />
              {!locked && (
                <Button type="button" variant="secondary" size="sm" onClick={() => check()} disabled={checking || !ticker.trim()}>
                  {checking ? <Loader2 size={14} className="spin" /> : <Search size={14} />} Comprobar
                </Button>
              )}
            </div>
          </Field>
          {matches && (
            <div className="matches span-2">
              <div className="muted small">Elige de dónde tomar el precio:</div>
              <ul>
                {matches.map((m) => (
                  <li key={m.symbol}>
                    <button type="button" className="link" onClick={() => pick(m)}>{m.symbol}</button>{' '}
                    <span className="muted small">{m.name} · {m.exchange || '—'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {found && (
            <div className="found span-2">
              <CheckCircle2 size={16} className="step-icon ok" />
              <span>
                <strong>{found.name || found.symbol}</strong> · {found.exchange} · cotiza a {formatMoney(found.price, found.currency)}
                {found.currency !== 'EUR' && (foundEur ? <> (≈ {formatMoney(foundEur, 'EUR')})</> : <span className="muted"> (sin cambio a euros todavía)</span>)}
              </span>
            </div>
          )}
          <Field label="Bolsa">
            <input className="input" value={exchange} onChange={(e) => setExchange(e.target.value)} disabled={locked || Boolean(found)} />
          </Field>
          <Field label="Nombre">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} disabled={locked} />
          </Field>
          {!locked && (
            <Field label="Tipo">
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value as SecurityKind | '')}>
                {kind === '' && <option value="">Elige…</option>}
                {KINDS.map((k) => <option key={k} value={k}>{SECURITY_KIND_LABEL[k]}</option>)}
              </select>
            </Field>
          )}
          <Field label="Fecha de compra">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Acciones" hint="Admite fracciones (hasta 6 decimales)">
            <input className="input" inputMode="decimal" value={quantity.raw} onChange={(e) => quantity.setRaw(e.target.value)} autoFocus={locked} />
          </Field>
          <Field label={`Precio por acción (${currency})`}>
            <input className="input" inputMode="decimal" value={price.raw} onChange={(e) => price.setRaw(e.target.value)} />
          </Field>
          <Field label={`Comisión de compra (${currency})`} hint={defaultFee !== null ? 'Propuesta: la de Ajustes. 0 en un plan de ahorro.' : 'La que pagaste'}>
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

// Registra un dividendo cobrado, o corrige uno ya registrado.
function DividendDialog({
  position: p, dividend, initial, fromAssistant, error, onClose, onSubmit
}: {
  position: Position
  dividend?: Dividend
  initial?: DividendInitial
  fromAssistant?: boolean
  error: string | null
  onClose: () => void
  onSubmit: (input: DividendInput) => Promise<void>
}) {
  const [date, setDate] = useState(initial?.date ?? dividend?.date ?? today())
  const gross = useNumberField(n2i(initial?.gross ?? dividend?.gross))
  const origin = useNumberField(n2i(initial?.withholdingOrigin ?? (dividend?.gross !== null ? dividend?.withholdingOrigin : undefined)))
  const spain = useNumberField(n2i(initial?.withholdingSpain ?? (dividend?.gross !== null ? dividend?.withholdingSpain : undefined)))
  const net = useNumberField(n2i(initial?.net ?? dividend?.net))
  const [local, setLocal] = useState<string | null>(null)
  const hasGross = gross.raw.trim() !== ''
  const computedNet = hasGross ? round2(gross.value - feeValue(origin.raw) - feeValue(spain.raw)) : null

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (hasGross) {
      if (!(gross.value > 0)) return setLocal('El bruto debe ser un número mayor que cero.')
      if (!(feeValue(origin.raw) >= 0) || !(feeValue(spain.raw) >= 0)) return setLocal('Revisa las retenciones.')
      if (computedNet === null || computedNet < 0) return setLocal('Las retenciones no pueden superar el bruto.')
    } else if (!(net.value > 0)) {
      return setLocal('Escribe el bruto o, si solo lo sabes, el neto cobrado.')
    }
    setLocal(null)
    await onSubmit({
      positionId: p.id, date,
      gross: hasGross ? gross.value : null,
      withholdingOrigin: hasGross ? feeValue(origin.raw) : 0,
      withholdingSpain: hasGross ? feeValue(spain.raw) : 0,
      net: hasGross ? (computedNet as number) : net.value
    })
  }

  return (
    <form onSubmit={submit}>
      <Dialog
        title={`${dividend ? 'Corregir dividendo' : 'Dividendo'} de ${p.ticker}`}
        description="Escribe el bruto y las retenciones: el neto se calcula. Si solo sabes el neto cobrado, deja el bruto vacío y complétalo más adelante."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Guardar dividendo</Button>
          </>
        }
      >
        <AssistantNote show={fromAssistant} />
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Fecha de cobro">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={`Bruto (${p.currency})`} hint="Antes de retenciones">
            <input className="input" inputMode="decimal" value={gross.raw} onChange={(e) => gross.setRaw(e.target.value)} autoFocus placeholder="Pendiente" />
          </Field>
          <Field label={`Retención en origen (${p.currency})`} hint={p.isin ? `País del valor: ${p.isin.slice(0, 2)}` : 'La del país del valor'}>
            <input className="input" inputMode="decimal" value={origin.raw} onChange={(e) => origin.setRaw(e.target.value)} disabled={!hasGross} placeholder="0" />
          </Field>
          <Field label={`Retención española (${p.currency})`} hint="Si el bróker la aplica">
            <input className="input" inputMode="decimal" value={spain.raw} onChange={(e) => spain.setRaw(e.target.value)} disabled={!hasGross} placeholder="0" />
          </Field>
          <Field label={`Neto cobrado (${p.currency})`} hint={hasGross ? 'Bruto menos retenciones' : 'Lo que te ingresaron'}>
            <input
              className="input"
              inputMode="decimal"
              value={hasGross ? (computedNet !== null && Number.isFinite(computedNet) ? numberToInput(computedNet) : '') : net.raw}
              onChange={(e) => net.setRaw(e.target.value)}
              disabled={hasGross}
            />
          </Field>
        </div>
      </Dialog>
    </form>
  )
}

// Registra una devolución de prima o de capital: se reparte entre las acciones que había ese día.
function CapitalReturnDialog({
  position: p, initial, fromAssistant, error, onClose, onSubmit
}: {
  position: Position
  initial?: CapitalReturnInitial
  fromAssistant?: boolean
  error: string | null
  onClose: () => void
  onSubmit: (input: CapitalReturnInput) => Promise<void>
}) {
  const [date, setDate] = useState(initial?.date ?? today())
  const amount = useNumberField(n2i(initial?.amount))
  const [local, setLocal] = useState<string | null>(null)
  const value = round2(amount.value)
  const allocations = value > 0 ? allocateCapitalReturn(p, date, value) : []
  const lotById = new Map(p.lots.map((l) => [l.id, l]))
  const shares = roundQuantity(allocations.reduce((t, a) => t + heldOn(p, a.lotId, date), 0))

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!(value > 0)) return setLocal('Escribe el importe cobrado, mayor que cero.')
    if (allocations.length === 0) return setLocal(`El ${formatDate(date)} no tenías acciones de ${p.ticker}.`)
    setLocal(null)
    await onSubmit({ positionId: p.id, date, amount: value })
  }

  return (
    <form onSubmit={submit}>
      <Dialog
        title={`Devolución de prima de ${p.ticker}`}
        description="Un cobro que no es dividendo (devolución de prima de emisión o de capital). No es rendimiento: reduce el coste de adquisición de las acciones que tenías ese día, y aumenta el resultado cuando las vendas."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Registrar devolución</Button>
          </>
        }
      >
        <AssistantNote show={fromAssistant} />
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Fecha de cobro">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={`Importe (${p.currency})`} hint="Lo cobrado; sin retención">
            <input className="input" inputMode="decimal" value={amount.raw} onChange={(e) => amount.setRaw(e.target.value)} autoFocus />
          </Field>
        </div>
        {allocations.length > 0 && (
          <div className="muted small">
            <p>Se reparte entre las {formatQuantity(shares)} acciones que tenías ({formatMoney(value / shares, p.currency)} por acción):</p>
            <ul>
              {allocations.map((a) => {
                const lot = lotById.get(a.lotId)
                return lot ? <li key={a.lotId}>Lote del {formatDate(lot.date)}: {formatQuantity(heldOn(p, a.lotId, date))} acciones, {formatMoney(a.amount, p.currency)}</li> : null
              })}
            </ul>
          </div>
        )}
      </Dialog>
    </form>
  )
}

// Registra un split o contrasplit: las acciones antiguas pasan a ser las nuevas desde la fecha indicada.
function SplitDialog({
  position: p, initial, fromAssistant, error, onClose, onSubmit
}: {
  position: Position
  initial?: SplitInitial
  fromAssistant?: boolean
  error: string | null
  onClose: () => void
  onSubmit: (input: SplitInput) => Promise<void>
}) {
  const [date, setDate] = useState(initial?.date ?? today())
  const from = useNumberField(n2i(initial?.from, '1'))
  const to = useNumberField(n2i(initial?.to))
  const [local, setLocal] = useState<string | null>(null)
  const valid = from.value > 0 && to.value > 0 && from.value !== to.value
  const before = p.lots.filter((l) => l.date < date)
  const sharesBefore = roundQuantity(before.reduce((t, l) => t + l.quantity, 0) - p.sales.filter((s) => s.date < date).reduce((t, s) => t + s.quantity, 0))
  const sharesAfter = valid ? roundQuantity((sharesBefore * to.value) / from.value) : null

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!valid) return setLocal('Escribe cuántas acciones antiguas pasan a ser cuántas nuevas (por ejemplo, 1 y 10).')
    if (before.length === 0) return setLocal('No hay compras anteriores a esa fecha.')
    setLocal(null)
    await onSubmit({ positionId: p.id, date, from: from.value, to: to.value })
  }

  return (
    <form onSubmit={submit}>
      <Dialog
        title={`Split de ${p.ticker}`}
        description="Las compras y ventas anteriores a la fecha pasan a acciones nuevas: cambian las cantidades y los precios, pero no los importes, el coste ni los resultados."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Registrar split</Button>
          </>
        }
      >
        <AssistantNote show={fromAssistant} />
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Fecha" hint="Primer día con las acciones nuevas">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Acciones antiguas" hint="Las que tenías…">
            <input className="input" inputMode="decimal" value={from.raw} onChange={(e) => from.setRaw(e.target.value)} />
          </Field>
          <Field label="Acciones nuevas" hint="…pasan a ser estas. Contrasplit 1 por 10: 10 → 1">
            <input className="input" inputMode="decimal" value={to.raw} onChange={(e) => to.setRaw(e.target.value)} autoFocus />
          </Field>
        </div>
        {sharesAfter !== null && before.length > 0 && (
          <p className="muted small">
            {splitLabel({ from: from.value, to: to.value })[0].toUpperCase() + splitLabel({ from: from.value, to: to.value }).slice(1)}: las {formatQuantity(sharesBefore)} acciones abiertas antes del {formatDate(date)} pasan a ser unas {formatQuantity(sharesAfter)}.
          </p>
        )}
      </Dialog>
    </form>
  )
}

function SellDialog({
  defaultFee, position: p, initial, fromAssistant, error, onClose, onSubmit
}: {
  defaultFee: number | null
  position: Position
  initial?: SellInitial
  fromAssistant?: boolean
  error: string | null
  onClose: () => void
  onSubmit: (input: SellInput) => Promise<void>
}) {
  const open = openLots(p)
  const available = roundQuantity(open.reduce((t, l) => t + l.quantity, 0))
  const asked = initial?.quantity ?? null
  const initialQuantity = asked !== null && asked > 0 ? Math.min(asked, available) : open[0]?.quantity ?? 0
  const quantity = useNumberField(numberToInput(initialQuantity))
  const [date, setDate] = useState(initial?.date ?? today())
  const price = useNumberField(n2i(initial?.price))
  // Qué trozos de qué lotes salen con esa cantidad (FIFO), con lo que queda abierto de cada uno.
  const plan = (q: number) =>
    isValidQuantity(q) ? planSale(p, q)?.map((part) => ({ part, lot: open.find((l) => l.id === part.lotId)! })) ?? null : null
  // Comisión de venta propuesta: la prevista de cada lote, en proporción a lo que se vende de él.
  const expectedFee = (q: number): number =>
    round2((plan(q) ?? []).reduce((t, { part, lot }) => t + lot.expectedSellFee * (part.quantity / lot.quantity), 0))
  // Con comisión por defecto en Ajustes se propone esa (es por orden); si no, la prevista de los lotes.
  const proposedFee = (q: number): number => (defaultFee !== null ? defaultFee : expectedFee(q))
  const fee = useNumberField(n2i(initial?.fee, numberToInput(proposedFee(initialQuantity))))
  const rate = useEcbRate(p.currency, date)
  const [local, setLocal] = useState<string | null>(null)
  const selling = plan(quantity.value)
  const cost = (selling ?? []).reduce((t, { part, lot }) => t + lot.price * part.quantity + lot.fee * (part.quantity / lot.quantity), 0)
  const preview = selling && price.value > 0 ? quantity.value * price.value - cost - feeValue(fee.raw) : null

  const changeQuantity = (raw: string): void => {
    quantity.setRaw(raw)
    const q = parseNumber(raw)
    if (plan(q) && defaultFee === null) fee.setRaw(numberToInput(expectedFee(q)))
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!isValidQuantity(quantity.value)) return setLocal(QUANTITY_ERROR)
    if (!selling) return setLocal(`Solo tienes ${formatQuantity(available)} acciones abiertas.`)
    if (!(price.value > 0)) return setLocal('El precio debe ser un número mayor que cero.')
    if (!(feeValue(fee.raw) >= 0)) return setLocal('La comisión no es válida.')
    if (rateInvalid(rate.raw)) return setLocal('El tipo de cambio no es válido.')
    setLocal(null)
    await onSubmit({ positionId: p.id, quantity: quantity.value, date, price: price.value, fee: feeValue(fee.raw), eurRate: rateValue(rate.raw) })
  }

  return (
    <form onSubmit={submit}>
      <Dialog
        title={`Vender ${p.ticker}`}
        description="Las acciones salen siempre de los lotes más antiguos (FIFO). Una venta puede vaciar varios lotes y dejar el último a medias."
        onClose={onClose}
        footer={
          <>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Guardar venta</Button>
          </>
        }
      >
        <AssistantNote show={fromAssistant} />
        {asked !== null && asked > available && <Alert tone="warning">Pediste {formatQuantity(asked)} acciones, pero solo hay {formatQuantity(available)} abiertas.</Alert>}
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Acciones que vendes" hint={`Tienes ${formatQuantity(available)} abiertas`}>
            <div className="input-with-button">
              <input className="input" inputMode="decimal" value={quantity.raw} onChange={(e) => changeQuantity(e.target.value)} autoFocus />
              <Button type="button" variant="outline" size="sm" onClick={() => changeQuantity(numberToInput(available))}>Todas</Button>
            </div>
          </Field>
          <Field label="Fecha de venta">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={`Precio por acción (${p.currency})`}>
            <input className="input" inputMode="decimal" value={price.raw} onChange={(e) => price.setRaw(e.target.value)} />
          </Field>
          <Field label={`Comisión de venta real (${p.currency})`} hint={defaultFee !== null ? 'Propuesta: la de Ajustes' : 'Propuesta: la prevista en los lotes, en proporción'}>
            <input className="input" inputMode="decimal" value={fee.raw} onChange={(e) => fee.setRaw(e.target.value)} />
          </Field>
          <RateField currency={p.currency} field={rate} />
        </div>
        <div className="sell-preview">
          {selling ? (
            <>
              <div className="muted small">Salen de:</div>
              <ul>
                {selling.map(({ part, lot }) => {
                  const left = roundQuantity(lot.quantity - part.quantity)
                  return (
                    <li key={lot.id}>
                      Lote del {formatDate(lot.date)}: {formatQuantity(part.quantity)} {part.quantity === 1 ? 'acción' : 'acciones'} a {formatMoney(lot.price, p.currency)}
                      {left > 0 ? <span className="muted"> (quedan {formatQuantity(left)})</span> : <span className="muted"> (se vacía)</span>}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <div className="muted small">Indica una cantidad entre 0 y {formatQuantity(available)}.</div>
          )}
          {preview !== null && (
            <div>Resultado estimado: <Pnl value={preview} currency={p.currency} /></div>
          )}
        </div>
      </Dialog>
    </form>
  )
}

function EditLotDialog({
  position: p, lot, initial, fromAssistant, error, onClose, onSubmit
}: {
  position: Position
  lot: Lot
  initial?: LotInitial
  fromAssistant?: boolean
  error: string | null
  onClose: () => void
  onSubmit: (patch: { date: string; quantity: number; price: number; fee: number; expectedSellFee: number; eurRate: number | null }) => Promise<void>
}) {
  const [date, setDate] = useState(initial?.date ?? lot.date)
  const quantity = useNumberField(String(initial?.quantity ?? lot.quantity))
  const price = useNumberField(numberToInput(initial?.price ?? lot.price))
  const fee = useNumberField(numberToInput(initial?.fee ?? lot.fee))
  const sellFee = useNumberField(numberToInput(initial?.expectedSellFee ?? lot.expectedSellFee))
  const rate = useEcbRate(p.currency, date, lot.eurRate && p.currency !== 'EUR' ? numberToInput(lot.eurRate) : '', !lot.eurRate)
  const [local, setLocal] = useState<string | null>(null)

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (rateInvalid(rate.raw)) return setLocal('El tipo de cambio no es válido.')
    if (!isValidQuantity(quantity.value)) return setLocal(QUANTITY_ERROR)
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
        <AssistantNote show={fromAssistant} />
        {(local ?? error) && <Alert>{local ?? error}</Alert>}
        <div className="form-grid">
          <Field label="Fecha de compra">
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Acciones" hint="Admite fracciones (hasta 6 decimales)">
            <input className="input" inputMode="decimal" value={quantity.raw} onChange={(e) => quantity.setRaw(e.target.value)} autoFocus />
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
