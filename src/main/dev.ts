import { app, ipcMain } from 'electron'
import { join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { getPaths, SETTINGS_FILE } from './workspace'
import { POSITIONS_FILE } from './positions'
import { readSettings } from './settings'
import { CACHE_FILE } from './prices'
import type { DataFileView } from '../shared/dev'

function readJson(file: string, location: string): DataFileView {
  const name = file.split(/[\\/]/).pop() ?? file
  if (!existsSync(file)) return { file: name, location, state: 'missing' }
  try {
    return { file: name, location, state: 'ok', data: JSON.parse(readFileSync(file, 'utf8')) }
  } catch (err) {
    return { file: name, location, state: 'invalid', error: err instanceof Error ? err.message : String(err) }
  }
}

// Lee solo los ficheros conocidos de la app, nunca una ruta que venga de la interfaz.
// La clave de Claude no está en ninguno: vive en el Administrador de credenciales.
export function registerDevIpc(): void {
  ipcMain.handle('dev:data-files', (): DataFileView[] => {
    if (!readSettings().devMode) return []
    const dir = getPaths().dataDir
    const files: DataFileView[] = []
    if (dir) {
      for (const f of [POSITIONS_FILE, CACHE_FILE, SETTINGS_FILE]) files.push(readJson(join(dir, f), 'Carpeta de datos'))
    }
    files.push(readJson(join(app.getPath('userData'), 'config.json'), app.getName()))
    return files
  })
}
