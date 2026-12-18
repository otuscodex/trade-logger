import { ipcMain } from 'electron'
import { join } from 'node:path'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { getPaths, SETTINGS_FILE } from './workspace'
import { DEFAULT_SETTINGS, type AppSettings, type SettingsPatch } from '../shared/settings'

// Lee settings.json de la carpeta de datos. Cualquier valor ausente o no válido toma el valor
// por defecto, así un fichero antiguo o editado a mano nunca rompe la app.
export function readSettings(): AppSettings {
  const dir = getPaths().dataDir
  if (!dir) return { ...DEFAULT_SETTINGS }
  try {
    const raw = JSON.parse(readFileSync(join(dir, SETTINGS_FILE), 'utf8')) as Partial<AppSettings>
    return {
      schemaVersion: 1,
      devMode: typeof raw.devMode === 'boolean' ? raw.devMode : DEFAULT_SETTINGS.devMode
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

function writeSettings(settings: AppSettings): void {
  const dir = getPaths().dataDir
  if (!dir) return
  const file = join(dir, SETTINGS_FILE)
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(settings, null, 2), 'utf8')
  renameSync(tmp, file)
}

// Solo acepta las claves y tipos conocidos.
function applyPatch(current: AppSettings, patch: SettingsPatch): AppSettings {
  const next = { ...current }
  if (typeof patch?.devMode === 'boolean') next.devMode = patch.devMode
  return next
}

export function registerSettingsIpc(): void {
  ipcMain.handle('settings:get', () => readSettings())
  ipcMain.handle('settings:set', (_e, patch: SettingsPatch) => {
    const next = applyPatch(readSettings(), patch)
    writeSettings(next)
    return next
  })
}
