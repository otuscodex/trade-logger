import { ipcMain, nativeTheme } from 'electron'
import { join } from 'node:path'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { getPaths, SETTINGS_FILE } from './workspace'
import { DEFAULT_SETTINGS, isValidFee, THEMES, type AppSettings, type SettingsPatch, type Theme } from '../shared/settings'

// Lee settings.json de la carpeta de datos. Cualquier valor ausente o no válido toma el valor
// por defecto, así un fichero antiguo o editado a mano nunca rompe la app.
export function readSettings(): AppSettings {
  const dir = getPaths().dataDir
  if (!dir) return { ...DEFAULT_SETTINGS }
  try {
    const raw = JSON.parse(readFileSync(join(dir, SETTINGS_FILE), 'utf8')) as Partial<AppSettings>
    return {
      schemaVersion: 1,
      devMode: typeof raw.devMode === 'boolean' ? raw.devMode : DEFAULT_SETTINGS.devMode,
      theme: THEMES.includes(raw.theme as Theme) ? (raw.theme as Theme) : DEFAULT_SETTINGS.theme,
      defaultFee: isValidFee(raw.defaultFee) ? raw.defaultFee : DEFAULT_SETTINGS.defaultFee,
      primaryMarkets: raw.primaryMarkets === true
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

// Anota que los valores ya se pasaron a su bolsa principal, para no repetirlo.
export function markPrimaryMarkets(): void {
  writeSettings({ ...readSettings(), primaryMarkets: true })
}

// Solo acepta las claves y tipos conocidos.
function applyPatch(current: AppSettings, patch: SettingsPatch): AppSettings {
  const next = { ...current }
  if (typeof patch?.devMode === 'boolean') next.devMode = patch.devMode
  if (THEMES.includes(patch?.theme as Theme)) next.theme = patch.theme as Theme
  if (patch?.defaultFee === null || isValidFee(patch?.defaultFee)) next.defaultFee = patch.defaultFee as number | null
  return next
}

// El tema lo aplica Electron a toda la app: la interfaz lo lee con prefers-color-scheme y la
// barra de título de Windows lo sigue. «system» sigue al tema de Windows.
export function applyTheme(theme: Theme = readSettings().theme): void {
  nativeTheme.themeSource = theme
}

// Restaura unos ajustes completos (de una copia), validándolos igual que un cambio normal.
export function writeAllSettings(settings: Partial<AppSettings>): void {
  const next = { ...applyPatch({ ...DEFAULT_SETTINGS }, settings), primaryMarkets: settings.primaryMarkets === true }
  writeSettings(next)
  applyTheme(next.theme)
}

export function registerSettingsIpc(): void {
  ipcMain.handle('settings:get', () => readSettings())
  ipcMain.handle('settings:set', (_e, patch: SettingsPatch) => {
    const next = applyPatch(readSettings(), patch)
    writeSettings(next)
    applyTheme(next.theme)
    return next
  })
}
