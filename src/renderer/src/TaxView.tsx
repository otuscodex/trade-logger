import { Fragment, useMemo, useState } from 'react'
import { FileSpreadsheet, FileText, Loader2, Receipt, TriangleAlert } from 'lucide-react'
import type { Position } from '../../shared/positions'
import { countryName, taxReport, taxYears } from '../../shared/tax'
import { Alert, Button, Card } from './components/ui'
import { formatDate, formatQuantity } from './format'

const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const eur = (n: number | null): string => (n === null ? '—' : EUR.format(n))

function Result({ value }: { value: number | null }) {
  if (value === null) return <span className="muted">—</span>
  return <span className={value >= 0 ? 'pnl-up' : 'pnl-down'}>{value > 0 ? '+' : ''}{eur(value)}</span>
}

// Informe fiscal anual: ganancias y pérdidas por transmisión de acciones, en euros (IRPF).
export default function TaxView({ positions }: { positions: Position[] }) {
  const years = useMemo(() => taxYears(positions), [positions])
  const [year, setYear] = useState<number | null>(years[0] ?? null)
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const report = useMemo(() => (year === null ? null : taxReport(positions, year)), [positions, year])

  if (year === null || !report) {
    return (
      <Card className="empty">
        <Receipt size={28} className="empty-icon" />
        <h2>Aún no hay ventas ni dividendos</h2>
        <p className="muted">El informe fiscal se genera a partir de las ventas y los dividendos registrados.</p>
      </Card>
    )
  }

  const exportAs = async (format: 'csv' | 'pdf'): Promise<void> => {
    setBusy(format)
    setMessage(null)
    const r = await window.trades.exportTax(year, format)
    setBusy(null)
    if (r.ok) setMessage({ tone: 'success', text: `Guardado en ${r.path}` })
    else if (!('cancelled' in r)) setMessage({ tone: 'danger', text: r.error })
  }

  const t = report.totals
  return (
    <div className="tax">
      <Card className="table-card">
        <div className="table-toolbar">
          <h2>Informe fiscal</h2>
          <select className="input select-inline" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Año">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <span className="muted small">Ganancias y pérdidas por transmisión de acciones, en euros.</span>
          <div className="toolbar-actions">
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => exportAs('csv')}>
              {busy === 'csv' ? <Loader2 size={14} className="spin" /> : <FileSpreadsheet size={14} />} CSV
            </Button>
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => exportAs('pdf')}>
              {busy === 'pdf' ? <Loader2 size={14} className="spin" /> : <FileText size={14} />} PDF
            </Button>
          </div>
        </div>
        {message && <div className="table-note"><Alert tone={message.tone}>{message.text}</Alert></div>}
        <table className="table">
          <thead>
            <tr>
              <th>Venta</th><th>Valor</th><th className="num">Acciones</th><th>Lotes (FIFO)</th>
              <th className="num">Transmisión</th><th className="num">Adquisición</th><th className="num">Resultado</th>
            </tr>
          </thead>
          <tbody>
            {report.sales.length === 0 && <tr><td colSpan={7} className="muted">No hay ventas en este año.</td></tr>}
            {report.sales.map((s) => (
              <Fragment key={s.saleId}>
                <tr>
                  <td className="nowrap">{formatDate(s.date)}</td>
                  <td><span className="ticker">{s.ticker}</span><div className="muted small">{s.name}</div></td>
                  <td className="num">{formatQuantity(s.shares)}</td>
                  <td className="small">{s.lots.map((l, i) => (
                    <div key={i}>
                      {formatDate(l.date)} × {formatQuantity(l.quantity)}
                      {l.quantity !== l.lotQuantity && <span className="muted"> de {formatQuantity(l.lotQuantity)}</span>}
                      {l.capitalReturned > 0.005 && <span className="muted"> (− {eur(l.capitalReturned)} de devolución de prima)</span>}
                    </div>
                  ))}</td>
                  <td className="num" title={s.currency !== 'EUR' ? `Tipo BCE de la venta: ${s.eurRate ?? '—'}` : undefined}>{eur(s.transmissionEur)}</td>
                  <td className="num">{eur(s.acquisitionEur)}</td>
                  <td className="num"><Result value={s.resultEur} /></td>
                </tr>
                {s.warnings.length > 0 && (
                  <tr className="row-warning">
                    <td colSpan={7}><TriangleAlert size={14} /> {s.warnings.join(' ')}</td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        <div className="tax-totals">
          <div><span className="muted">Valor de transmisión</span><b>{eur(t.transmissionEur)}</b></div>
          <div><span className="muted">Valor de adquisición</span><b>{eur(t.acquisitionEur)}</b></div>
          <div><span className="muted">Ganancias</span><b className={t.gainsEur > 0 ? 'pnl-up' : ''}>{eur(t.gainsEur)}</b></div>
          <div><span className="muted">Pérdidas</span><b className={t.lossesEur < 0 ? 'pnl-down' : ''}>{eur(t.lossesEur)}</b></div>
          <div className="tax-net"><span>Saldo neto</span><Result value={t.netEur} /></div>
        </div>
        {report.incomplete > 0 && (
          <div className="table-note"><Alert tone="warning">{report.incomplete} venta(s) sin tipo de cambio BCE no se suman en los totales. Complétalo en el lote o la venta.</Alert></div>
        )}
        <p className="muted small table-note">
          En euros con el tipo de referencia del BCE de cada compra y de cada venta. Las comisiones restan del valor de transmisión
          y suman al de adquisición; las devoluciones de prima restan del de adquisición. Es una ayuda para preparar la declaración: revísalo antes de usarlo.
        </p>
      </Card>

      <DividendsSection report={report} />
    </div>
  )
}

// Dividendos del año (rendimientos del capital mobiliario): bruto, retenciones y neto, con los
// totales por país para la deducción por doble imposición internacional.
function DividendsSection({ report }: { report: ReturnType<typeof taxReport> }) {
  const t = report.dividendTotals
  return (
    <Card className="table-card">
      <div className="table-toolbar">
        <h2>Dividendos</h2>
        <span className="muted small">Rendimientos del capital mobiliario cobrados en {report.year}.</span>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>Cobro</th><th>Valor</th><th>País</th>
            <th className="num">Bruto</th><th className="num">Retención en origen</th><th className="num">Retención española</th><th className="num">Neto</th>
          </tr>
        </thead>
        <tbody>
          {report.dividends.length === 0 && <tr><td colSpan={7} className="muted">No hay dividendos en este año.</td></tr>}
          {report.dividends.map((d) => (
            <Fragment key={d.dividendId}>
              <tr>
                <td className="nowrap">{formatDate(d.date)}</td>
                <td><span className="ticker">{d.ticker}</span><div className="muted small">{[d.name, d.isin].filter(Boolean).join(' · ')}</div></td>
                <td className="small">{countryName(d.country)}</td>
                <td className="num">{d.gross === null ? '—' : eur(d.gross)}</td>
                <td className="num">{d.gross === null ? '—' : eur(d.withholdingOrigin)}</td>
                <td className="num">{d.gross === null ? '—' : eur(d.withholdingSpain)}</td>
                <td className="num">{eur(d.net)}</td>
              </tr>
              {d.warnings.length > 0 && (
                <tr className="row-warning"><td colSpan={7}><TriangleAlert size={14} /> {d.warnings.join(' ')}</td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="tax-totals">
        <div><span className="muted">Bruto</span><b>{eur(t.gross)}</b></div>
        <div><span className="muted">Retención en origen</span><b>{eur(t.withholdingOrigin)}</b></div>
        <div><span className="muted">Retención española</span><b>{eur(t.withholdingSpain)}</b></div>
        <div className="tax-net"><span>Neto</span><b>{eur(t.net)}</b></div>
      </div>
      {t.byCountry.length > 0 && (
        <table className="table table-compact">
          <thead><tr><th>Por país</th><th className="num">Bruto</th><th className="num">Retención en origen</th></tr></thead>
          <tbody>
            {t.byCountry.map((c) => (
              <tr key={c.country ?? '-'}><td>{countryName(c.country)}</td><td className="num">{eur(c.gross)}</td><td className="num">{eur(c.withholdingOrigin)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {t.pending > 0 && (
        <div className="table-note"><Alert tone="warning">{t.pending} dividendo(s) sin bruto o en otra divisa no se suman en los totales. Completa el bruto en el detalle de la posición.</Alert></div>
      )}
      <p className="muted small table-note">
        El país es el del ISIN; en ADR y certificados similares puede no ser el que aplicó la retención. La app no calcula el
        impuesto ni el límite de la deducción por doble imposición: solo reúne los datos para la declaración.
      </p>
    </Card>
  )
}
