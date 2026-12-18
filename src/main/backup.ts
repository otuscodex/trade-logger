import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isPositionsFile, listPositions, replacePositions } from './positions'
import { readSettings, writeAllSettings } from './settings'
import { getPaths } from './workspace'
import type { BackupFile, FileActionResult, InspectResult, RestoreResult } from '../shared/backup'
import { lotsInFifoOrder, type PositionsFile } from '../shared/positions'

const stamp = (): string => new Date().toISOString().slice(0, 10)
const dmy = (iso: string): string => iso.split('-').reverse().join('/')
const num = (n: number | null): string =>
  n === null ? '' : n.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 6, useGrouping: false })

// Un CSV con una fila por compra (lote) y otra por venta, para abrir en Excel en español.
function toCsv(data: PositionsFile): string {
  const cell = (v: string): string => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const rows: string[][] = [[
    'Tipo', 'Fecha', 'Ticker', 'Nombre', 'Bolsa', 'Divisa', 'Acciones', 'Precio', 'Comisión',
    'Comisión venta prevista', 'Tipo BCE', 'Lote', 'Estado', 'Fecha de venta'
  ]]
  for (const p of data.positions) {
    const saleDate = new Map(p.sales.map((s) => [s.id, s.date]))
    for (const l of lotsInFifoOrder(p)) {
      rows.push(['Compra', dmy(l.date), p.ticker, p.name, p.exchange, p.currency, String(l.quantity), num(l.price), num(l.fee),
        num(l.expectedSellFee), num(l.eurRate), l.id, l.saleId ? 'Vendido' : 'Abierto', l.saleId ? dmy(saleDate.get(l.saleId) ?? '') : ''])
    }
    for (const s of [...p.sales].sort((a, b) => a.date.localeCompare(b.date))) {
      const shares = p.lots.filter((l) => s.lotIds.includes(l.id)).reduce((t, l) => t + l.quantity, 0)
      rows.push(['Venta', dmy(s.date), p.ticker, p.name, p.exchange, p.currency, String(shares), num(s.price), num(s.fee),
        '', num(s.eurRate), s.lotIds.join(' '), '', ''])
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
    if (parsed?.format !== 'trade-logger-backup' || parsed.version !== 1 || !isPositionsFile(parsed.positions)) {
      return { ok: false, error: 'El fichero no es una copia de seguridad de Trade Logger que esta versión entienda.' }
    }
    pending = parsed
    const p = parsed.positions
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
