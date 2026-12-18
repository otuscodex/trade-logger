import { app, dialog, shell, ipcMain, BrowserWindow } from 'electron'
import { dirname, join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { APP_NAME } from '../shared/edition'

// Estructura de la carpeta de datos del usuario:
//   Trade Logger Data/
//     positions.json    posiciones, lotes y ventas
//     settings.json     ajustes de la app
export const DEFAULT_DATA_FOLDER_NAME = `${APP_NAME} Data`
export const SETTINGS_FILE = 'settings.json'
// Subcarpetas que se crean al preparar la carpeta de datos (de momento, ninguna).
const SUBFOLDERS: string[] = []

export interface Paths {
  installDir: string
  dataDir: string | null
  suggestedDataDir: string
}

interface Config {
  dataDir?: string
}

// En %APPDATA%\Trade Logger\config.json solo se guarda dónde está la carpeta de datos;
// todo lo demás (ajustes incluidos) vive dentro de esa carpeta.
const configFile = (): string => join(app.getPath('userData'), 'config.json')

function readConfig(): Config {
  try {
    return JSON.parse(readFileSync(configFile(), 'utf8')) as Config
  } catch {
    return {}
  }
}

function writeConfig(config: Config): void {
  mkdirSync(dirname(configFile()), { recursive: true })
  writeFileSync(configFile(), JSON.stringify(config, null, 2), 'utf8')
}

// Carpeta real donde está instalada la app. Se deduce del propio ejecutable.
function installDir(): string {
  return app.isPackaged ? dirname(app.getPath('exe')) : app.getAppPath()
}

function currentDataDir(): string | null {
  const dir = readConfig().dataDir
  return dir && existsSync(dir) ? dir : null
}

function suggestedDataDir(): string {
  return join(app.getPath('documents'), DEFAULT_DATA_FOLDER_NAME)
}

export function getPaths(): Paths {
  return { installDir: installDir(), dataDir: currentDataDir(), suggestedDataDir: suggestedDataDir() }
}

function prepareWorkspace(dir: string): void {
  mkdirSync(dir, { recursive: true })
  for (const sub of SUBFOLDERS) mkdirSync(join(dir, sub), { recursive: true })
  const settings = join(dir, SETTINGS_FILE)
  if (!existsSync(settings)) {
    writeFileSync(settings, JSON.stringify({ schemaVersion: 1 }, null, 2), 'utf8')
  }
}

function useDataDir(dir: string): Paths {
  prepareWorkspace(dir)
  writeConfig({ ...readConfig(), dataDir: dir })
  return getPaths()
}

export function registerWorkspaceIpc(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle('paths:get', () => getPaths())
  ipcMain.handle('workspace:use-suggested', () => useDataDir(suggestedDataDir()))

  ipcMain.handle('workspace:choose', async () => {
    const win = getWindow()
    const options: Electron.OpenDialogOptions = {
      title: `Elige la carpeta de datos de ${APP_NAME}`,
      buttonLabel: 'Usar esta carpeta',
      defaultPath: currentDataDir() ?? app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory']
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return getPaths()
    return useDataDir(result.filePaths[0])
  })

  // Solo abre las carpetas que la propia app conoce, nunca una ruta arbitraria.
  ipcMain.handle('paths:open', async (_e, which: 'install' | 'data') => {
    const { installDir: install, dataDir } = getPaths()
    const target = which === 'install' ? install : dataDir
    if (target) await shell.openPath(target)
  })
}
