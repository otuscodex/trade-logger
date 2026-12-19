import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { listPositions, parsePositionsFile, replacePositions } from './positions'
import { readSettings, writeAllSettings } from './settings'
import { getPaths } from './workspace'
import type { BackupFile, FileActionResult, InspectResult, RestoreResult } from '../shared/backup'
import { lotsInFifoOrder, roundQuantity, soldQuantity, splitLabel, type PositionsFile } from '../shared/positions'

const stamp = (): string => new Date().toISOString().slice(0, 10)
const dmy = (iso: string): string => iso.split('-').reverse().join('/')
const num = (n: number | null): string =>
  n === null ? '' : n.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 6, useGrouping: false })

// Un CSV con una fila por compra (lote), venta, dividendo, devolución de prima y split, para abrir en Excel en español.
// En las compras, cuántas acciones se han vendido y cuántas quedan; en las ventas, de qué lotes salen.
function toCsv(data: PositionsFile): string {
  const cell = (v: string): string => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const rows: string[][] = [[
    'Tipo', 'Fecha', 'Ticker', 'Nombre', 'ISIN', 'Bolsa', 'Divisa', 'Acciones', 'Precio', 'Comisión',
    'Comisión venta prevista', 'Tipo BCE', 'Lote', 'Vendidas', 'Quedan', 'Lotes de la venta',
    'Bruto', 'Retención origen', 'Retención española', 'Neto', 'Split'
  ]]
  for (const p of data.positions) {
    for (const l of lotsInFifoOrder(p)) {
      const sold = soldQuantity(p, l.id)
      rows.push(['Compra', dmy(l.date), p.ticker, p.name, p.isin ?? '', p.exchange, p.currency, num(l.quantity), num(l.price), num(l.fee),
        num(l.expectedSellFee), num(l.eurRate), l.id, num(sold), num(roundQuantity(l.quantity - sold)), ''])
    }
    for (const s of [...p.sales].sort((a, b) => a.date.localeCompare(b.date))) {
      const from = s.parts
        .map((part) => {
          const lot = p.lots.find((l) => l.id === part.lotId)
          return `${lot ? dmy(lot.date) : part.lotId} × ${num(part.quantity)}`
        })
        .join(', ')
      rows.push(['Venta', dmy(s.date), p.ticker, p.name, p.isin ?? '', p.exchange, p.currency, num(s.quantity), num(s.price), num(s.fee),
        '', num(s.eurRate), '', '', '', from])
    }
    for (const d of p.dividends) {
      rows.push(['Dividendo', dmy(d.date), p.ticker, p.name, p.isin ?? '', p.exchange, p.currency, '', '', '',
        '', '', '', '', '', '', num(d.gross), d.gross === null ? '' : num(d.withholdingOrigin),
        d.gross === null ? '' : num(d.withholdingSpain), num(d.net)])
    }
    for (const c of p.capitalReturns) {
      rows.push(['Devolución de prima', dmy(c.date), p.ticker, p.name, p.isin ?? '', p.exchange, p.currency, '', '', '',
        '', '', '', '', '', '', '', '', '', num(c.amount), ''])
    }
    for (const sp of p.splits) {
      rows.push(['Split', dmy(sp.date), p.ticker, p.name, p.isin ?? '', p.exchange, p.currency, '', '', '',
        '', '', '', '', '', '', '', '', '', '', splitLabel(sp)])
    }
  }
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}

async function askSave(win: BrowserWindow | null, title: string, name: string, ext: string): Promise<string | null> {
  const options: Electron.SaveDialogOptions = {
    title,
    defaultPath: join(getPaths().dataDir ?? app.getPath('documents'), name),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
  }
  const r = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
  return r.canceled || !r.filePath ? null : r.filePath
}

// Copia elegida y comprobada, pendiente de que el usuario confirme la restauración.
// La interfaz nunca envía rutas: solo confirma la que el proceso principal ya leyó.
let pending: BackupFile | null = null

export function registerBackupIpc(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle('data:export-csv', async (): Promise<FileActionResult> => {
    const list = listPositions()
    if (!list.ok) return { ok: false, error: list.error }
    const path = await askSave(getWindow(), 'Exportar lotes y ventas', `trade-logger-operaciones-${stamp()}.csv`, 'csv')
    if (!path) return { ok: false, cancelled: true }
    try {
      writeFileSync(path, toCsv(list.data), 'utf8')
      return { ok: true, path }
    } catch (err) {
      return { ok: false, error: `No se pudo guardar: ${err instanceof Error ? err.message : String(err)}` }
    }
  })

  ipcMain.handle('backup:create', async (): Promise<FileActionResult> => {
    const list = listPositions()
    if (!list.ok) return { ok: false, error: list.error }
    const path = await askSave(getWindow(), 'Guardar copia de seguridad', `trade-logger-copia-${stamp()}.json`, 'json')
    if (!path) return { ok: false, cancelled: true }
    const backup: BackupFile = {
      format: 'trade-logger-backup',
      version: 1,
      createdAt: new Date().toISOString(),
      appVersion: app.getVersion(),
      positions: list.data,
      settings: readSettings()
    }
    try {
      writeFileSync(path, JSON.stringify(backup, null, 2), 'utf8')
      return { ok: true, path }
    } catch (err) {
      return { ok: false, error: `No se pudo guardar: ${err instanceof Error ? err.message : String(err)}` }
    }
  })

  ipcMain.handle('backup:inspect', async (): Promise<InspectResult> => {
    pending = null
    const win = getWindow()
    const options: Electron.OpenDialogOptions = {
      title: 'Elegir copia de seguridad',
      defaultPath: getPaths().dataDir ?? app.getPath('documents'),
      filters: [{ name: 'Copia de Trade Logger', extensions: ['json'] }],
      properties: ['openFile']
    }
    const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (r.canceled || r.filePaths.length === 0) return { ok: false, cancelled: true }
    let parsed: BackupFile
    try {
      parsed = JSON.parse(readFileSync(r.filePaths[0], 'utf8')) as BackupFile
    } catch {
      return { ok: false, error: 'El fichero no es un JSON válido.' }
    }
    // Las copias anteriores a la 0.1.25 llevan las posiciones en el formato 1; se convierten aquí.
    const positions = parsed?.format === 'trade-logger-backup' && parsed.version === 1 ? parsePositionsFile(parsed.positions) : null
    if (!positions) {
      return { ok: false, error: 'El fichero no es una copia de seguridad de Trade Logger que esta versión entienda.' }
    }
    pending = { ...parsed, positions }
    const p = positions
    return {
      ok: true,
      summary: {
        createdAt: String(parsed.createdAt ?? ''),
        appVersion: String(parsed.appVersion ?? ''),
        positions: p.positions.length,
        lots: p.positions.reduce((t, x) => t + x.lots.length, 0),
        sales: p.positions.reduce((t, x) => t + x.sales.length, 0),
        history: p.history.length
      }
    }
  })

  ipcMain.handle('backup:restore', (): RestoreResult => {
    if (!pending) return { ok: false, error: 'No hay ninguna copia elegida.' }
    try {
      const previous = replacePositions(pending.positions)
      if (pending.settings) writeAllSettings(pending.settings)
      pending = null
      return { ok: true, previous }
    } catch (err) {
      return { ok: false, error: `No se pudo restaurar: ${err instanceof Error ? err.message : String(err)}` }
    }
  })

  ipcMain.handle('backup:cancel', () => {
    pending = null
  })
}
