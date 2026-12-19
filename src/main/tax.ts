import { BrowserWindow, dialog, ipcMain } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { listPositions } from './positions'
import { getPaths } from './workspace'
import { countryName, taxReport, type TaxReport } from '../shared/tax'
import { APP_NAME } from '../shared/edition'

export type ExportResult = { ok: true; path: string } | { ok: false; error: string } | { ok: false; cancelled: true }

const eur = (n: number | null): string =>
  n === null ? '—' : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n)
const num = (n: number | null, digits = 2): string =>
  n === null ? '' : n.toLocaleString('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 6), useGrouping: false })
const dmy = (iso: string): string => iso.split('-').reverse().join('/')
const qty = (n: number): string => n.toLocaleString('es-ES', { maximumFractionDigits: 6, useGrouping: false })
// «12/03/2026 × 0,5 de 2» si se vende solo parte del lote; «12/03/2026 × 2» si se vende entero.
// Si el lote tuvo devoluciones de prima, se añade lo que restan del coste.
const part = (l: { date: string; quantity: number; lotQuantity: number; capitalReturned: number }): string =>
  `${dmy(l.date)} × ${qty(l.quantity)}${l.quantity !== l.lotQuantity ? ` de ${qty(l.lotQuantity)}` : ''}` +
  (l.capitalReturned > 0.005 ? ` (− ${eur(l.capitalReturned)} de devolución de prima)` : '')
const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

// CSV para Excel en español: separador «;», coma decimal y BOM UTF-8.
function toCsv(r: TaxReport): string {
  const cell = (v: string): string => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const rows: string[][] = [[
    'Fecha venta', 'Ticker', 'Nombre', 'Divisa', 'Acciones', 'Precio venta', 'Comisión venta', 'Tipo BCE venta',
    'Lotes (fecha compra × acciones)', 'Valor transmisión EUR', 'Valor adquisición EUR', 'Resultado EUR', 'Avisos'
  ]]
  for (const s of r.sales) {
    rows.push([
      dmy(s.date), s.ticker, s.name, s.currency, qty(s.shares), num(s.price), num(s.fee), num(s.eurRate, 4),
      s.lots.map(part).join(', '),
      num(s.transmissionEur), num(s.acquisitionEur), num(s.resultEur), s.warnings.join(' ')
    ])
  }
  rows.push([])
  rows.push(['Total transmisión', num(r.totals.transmissionEur)])
  rows.push(['Total adquisición', num(r.totals.acquisitionEur)])
  rows.push(['Ganancias', num(r.totals.gainsEur)])
  rows.push(['Pérdidas', num(r.totals.lossesEur)])
  rows.push(['Saldo neto', num(r.totals.netEur)])
  rows.push([])
  rows.push(['Dividendos (rendimientos del capital mobiliario)'])
  rows.push(['Fecha cobro', 'Ticker', 'Nombre', 'ISIN', 'País', 'Bruto EUR', 'Retención origen EUR', 'Retención española EUR', 'Neto EUR', 'Avisos'])
  for (const d of r.dividends) {
    rows.push([dmy(d.date), d.ticker, d.name, d.isin ?? '', countryName(d.country), num(d.gross),
      d.gross === null ? '' : num(d.withholdingOrigin), d.gross === null ? '' : num(d.withholdingSpain), num(d.net), d.warnings.join(' ')])
  }
  const t = r.dividendTotals
  rows.push([])
  rows.push(['Total bruto', num(t.gross)])
  rows.push(['Total retención en origen', num(t.withholdingOrigin)])
  rows.push(['Total retención española', num(t.withholdingSpain)])
  rows.push(['Total neto', num(t.net)])
  for (const c of t.byCountry) rows.push([`Por país: ${countryName(c.country)}`, num(c.gross), num(c.withholdingOrigin)])
  return '\uFEFF' + rows.map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n'
}

function toHtml(r: TaxReport): string {
  const rows = r.sales.map((s) => `
    <tr>
      <td>${dmy(s.date)}</td>
      <td><b>${esc(s.ticker)}</b><br><span class="m">${esc(s.name)}</span></td>
      <td class="n">${qty(s.shares)}</td>
      <td>${s.lots.map(part).join('<br>')}</td>
      <td class="n">${eur(s.transmissionEur)}</td>
      <td class="n">${eur(s.acquisitionEur)}</td>
      <td class="n ${s.resultEur !== null && s.resultEur < 0 ? 'neg' : 'pos'}">${eur(s.resultEur)}</td>
    </tr>
    ${s.warnings.length ? `<tr class="w"><td colspan="7">⚠ ${s.warnings.map(esc).join(' ')}</td></tr>` : ''}`).join('')
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
    body { font-family: 'Segoe UI', system-ui, sans-serif; font-size: 11px; color: #0f172a; margin: 0; }
    h1 { font-size: 18px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 24px 0 4px; } p { margin: 0 0 12px; color: #475569; }
    table { width: 100%; border-collapse: collapse; } th, td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; color: #475569; }
    .n { text-align: right; white-space: nowrap; } .m { color: #64748b; } .neg { color: #b91c1c; } .pos { color: #047857; }
    .w td { color: #b45309; font-size: 10px; border-bottom: 1px solid #e2e8f0; }
    .totals { margin-top: 16px; width: 50%; margin-left: auto; } .totals td { border: none; padding: 3px 6px; } .totals:not(.bycountry) tr:last-child td { font-weight: 700; border-top: 1px solid #0f172a; }
    .note { margin-top: 18px; font-size: 9px; color: #64748b; }
  </style></head><body>
    <h1>Informe fiscal ${r.year}</h1>
    <p>Ganancias y pérdidas patrimoniales por transmisión de acciones y dividendos · Generado por ${esc(APP_NAME)} el ${new Date().toLocaleDateString('es-ES')}</p>
    <table><thead><tr><th>Venta</th><th>Valor</th><th class="n">Acciones</th><th>Lotes (FIFO)</th><th class="n">Transmisión</th><th class="n">Adquisición</th><th class="n">Resultado</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7">No hay ventas en este año.</td></tr>'}</tbody></table>
    <table class="totals">
      <tr><td>Total valor de transmisión</td><td class="n">${eur(r.totals.transmissionEur)}</td></tr>
      <tr><td>Total valor de adquisición</td><td class="n">${eur(r.totals.acquisitionEur)}</td></tr>
      <tr><td>Ganancias</td><td class="n">${eur(r.totals.gainsEur)}</td></tr>
      <tr><td>Pérdidas</td><td class="n">${eur(r.totals.lossesEur)}</td></tr>
      <tr><td>Saldo neto</td><td class="n">${eur(r.totals.netEur)}</td></tr>
    </table>
    ${r.incomplete ? `<p class="note">⚠ ${r.incomplete} venta(s) sin tipo de cambio BCE no están sumadas en los totales.</p>` : ''}
    <h2>Dividendos</h2>
    <p>Rendimientos del capital mobiliario cobrados en ${r.year}</p>
    <table><thead><tr><th>Cobro</th><th>Valor</th><th>País</th><th class="n">Bruto</th><th class="n">Ret. origen</th><th class="n">Ret. española</th><th class="n">Neto</th></tr></thead>
    <tbody>${r.dividends.map((d) => `
      <tr>
        <td>${dmy(d.date)}</td>
        <td><b>${esc(d.ticker)}</b><br><span class="m">${esc([d.name, d.isin].filter(Boolean).join(' · '))}</span></td>
        <td>${esc(countryName(d.country))}</td>
        <td class="n">${d.gross === null ? '—' : eur(d.gross)}</td>
        <td class="n">${d.gross === null ? '—' : eur(d.withholdingOrigin)}</td>
        <td class="n">${d.gross === null ? '—' : eur(d.withholdingSpain)}</td>
        <td class="n">${eur(d.net)}</td>
      </tr>
      ${d.warnings.length ? `<tr class="w"><td colspan="7">⚠ ${d.warnings.map(esc).join(' ')}</td></tr>` : ''}`).join('') || '<tr><td colspan="7">No hay dividendos en este año.</td></tr>'}</tbody></table>
    <table class="totals">
      <tr><td>Total bruto</td><td class="n">${eur(r.dividendTotals.gross)}</td></tr>
      <tr><td>Total retención en origen</td><td class="n">${eur(r.dividendTotals.withholdingOrigin)}</td></tr>
      <tr><td>Total retención española</td><td class="n">${eur(r.dividendTotals.withholdingSpain)}</td></tr>
      <tr><td>Total neto</td><td class="n">${eur(r.dividendTotals.net)}</td></tr>
    </table>
    ${r.dividendTotals.byCountry.length ? `<table class="totals bycountry"><tr><td><b>Por país</b></td><td class="n">Bruto</td><td class="n">Ret. origen</td></tr>${r.dividendTotals.byCountry.map((c) => `<tr><td>${esc(countryName(c.country))}</td><td class="n">${eur(c.gross)}</td><td class="n">${eur(c.withholdingOrigin)}</td></tr>`).join('')}</table>` : ''}
    ${r.dividendTotals.pending ? `<p class="note">⚠ ${r.dividendTotals.pending} dividendo(s) sin bruto o en otra divisa no están sumados en los totales.</p>` : ''}
    <p class="note">El país es el del ISIN; en ADR y certificados similares puede no ser el que aplicó la retención. La app no calcula el impuesto ni el límite de la deducción por doble imposición.</p>
    <p class="note">Importes en euros con el tipo de referencia del BCE de la fecha de cada compra y de cada venta. Comisiones incluidas: restan del valor de transmisión y suman al de adquisición. Las devoluciones de prima restan del valor de adquisición de las acciones que había al cobrarlas. Los lotes se asignan en orden FIFO. Este informe es una ayuda para preparar la declaración; revísalo antes de usarlo.</p>
  </body></html>`
}

async function toPdf(html: string): Promise<Buffer> {
  const win = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } })
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    return await win.webContents.printToPDF({ pageSize: 'A4', landscape: true, printBackground: true, margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 } })
  } finally {
    win.destroy()
  }
}

export function registerTaxIpc(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle('tax:export', async (_e, year: number, format: 'csv' | 'pdf'): Promise<ExportResult> => {
    if (!Number.isInteger(year) || (format !== 'csv' && format !== 'pdf')) return { ok: false, error: 'Petición no válida.' }
    const list = listPositions()
    if (!list.ok) return { ok: false, error: list.error }
    const report = taxReport(list.data.positions, year)
    const win = getWindow()
    const options: Electron.SaveDialogOptions = {
      title: `Guardar informe fiscal ${year}`,
      defaultPath: join(getPaths().dataDir ?? '', `informe-fiscal-${year}.${format}`),
      filters: format === 'csv' ? [{ name: 'CSV', extensions: ['csv'] }] : [{ name: 'PDF', extensions: ['pdf'] }]
    }
    const res = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (res.canceled || !res.filePath) return { ok: false, cancelled: true }
    try {
      if (format === 'csv') writeFileSync(res.filePath, toCsv(report), 'utf8')
      else writeFileSync(res.filePath, await toPdf(toHtml(report)))
      return { ok: true, path: res.filePath }
    } catch (err) {
      return { ok: false, error: `No se pudo guardar: ${err instanceof Error ? err.message : String(err)}` }
    }
  })
}
