import { app, BrowserWindow, ipcMain, nativeTheme, screen, shell } from 'electron'
import { join } from 'node:path'
import { appendFileSync, mkdirSync } from 'node:fs'
import { autoUpdater } from 'electron-updater'
import { registerWorkspaceIpc } from './workspace'
import { registerPositionsIpc } from './positions'
import { registerPricesIpc } from './prices'
import { registerAssistantIpc } from './assistant'
import { applyTheme, registerSettingsIpc } from './settings'
import { registerDevIpc } from './dev'
import { registerTaxIpc } from './tax'
import { registerBackupIpc } from './backup'
import { registerImportIpc } from './importer'
import { registerMarketsIpc } from './markets'
import { registerSecuritySearchIpc } from './securitySearch'
import { registerPriceSourceIpc } from './priceSource'
import { APP_NAME, IS_BETA } from '../shared/edition'

// La Beta usa su propio %APPDATA%\Trade Logger Beta, separado de la app normal.
app.setName(APP_NAME)
app.setPath('userData', join(app.getPath('appData'), APP_NAME))

export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'dev' }
  | { state: 'checking' }
  | { state: 'none' }
  | { state: 'available'; version: string }
  | { state: 'downloading'; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'error' }

let mainWindow: BrowserWindow | null = null
let lastStatus: UpdateStatus = { state: 'idle' }

// Guarda los detalles técnicos en %APPDATA%\Trade Logger\logs\updater.log
function logUpdaterError(err: unknown): void {
  const detail = err instanceof Error ? (err.stack ?? err.message) : String(err)
  console.error('[updater]', detail)
  try {
    const dir = join(app.getPath('userData'), 'logs')
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, 'updater.log'), `${new Date().toISOString()} ${detail}\n`)
  } catch {
    // Si no se puede escribir el log, no hacemos nada más.
  }
}

function reportError(err: unknown): void {
  logUpdaterError(err)
  sendStatus({ state: 'error' })
}

function sendStatus(status: UpdateStatus): void {
  lastStatus = status
  mainWindow?.webContents.send('update:status', status)
}

// Tamaño de ventana proporcional al monitor (en píxeles lógicos, ya con el escalado de
// Windows aplicado): ~75 % del área útil. En un 4K al 150 % sale ~1920×1080.
function initialWindowSize(): { width: number; height: number } {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  return {
    width: Math.max(1024, Math.min(Math.round(width * 0.75), 1920)),
    height: Math.max(700, Math.min(Math.round(height * 0.8), 1200))
  }
}

function createWindow(): void {
  const size = initialWindowSize()
  mainWindow = new BrowserWindow({
    ...size,
    minWidth: 900,
    minHeight: 640,
    center: true,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b1220' : '#f8fafc', // = --background de styles.css
    title: APP_NAME,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // La ventana nunca navega fuera de la app ni abre ventanas nuevas.
  mainWindow.webContents.on('will-navigate', (e) => e.preventDefault())
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function setupAutoUpdater(): void {
  if (!app.isPackaged) {
    sendStatus({ state: 'dev' })
    return
  }

  autoUpdater.autoDownload = true
  if (IS_BETA) {
    // La Beta lee beta.yml de su propia release; instala siempre la última beta, aunque
    // tenga un número de versión menor que la instalada.
    autoUpdater.channel = 'beta'
    autoUpdater.allowDowngrade = true
  }
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => sendStatus({ state: 'checking' }))
  autoUpdater.on('update-not-available', () => sendStatus({ state: 'none' }))
  autoUpdater.on('update-available', (info) => sendStatus({ state: 'available', version: info.version }))
  autoUpdater.on('download-progress', (p) =>
    sendStatus({ state: 'downloading', percent: Math.round(p.percent) })
  )
  autoUpdater.on('update-downloaded', (info) => sendStatus({ state: 'ready', version: info.version }))
  autoUpdater.on('error', reportError)

  const check = (): void => {
    autoUpdater.checkForUpdates().catch(reportError)
  }
  check()
  // Vuelve a comprobar cada hora mientras la app esté abierta.
  setInterval(check, 60 * 60 * 1000)
}

ipcMain.handle('app:version', () => app.getVersion())
// Abre en el navegador solo enlaces https (por ejemplo, los de los documentos).
ipcMain.handle('app:open-external', (_e, url: string) => {
  if (typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url)) return shell.openExternal(url)
})
registerWorkspaceIpc(() => mainWindow)
registerPositionsIpc()
registerPricesIpc()
registerAssistantIpc()
registerSettingsIpc()
registerDevIpc()
registerTaxIpc(() => mainWindow)
registerBackupIpc(() => mainWindow)
registerImportIpc(() => mainWindow)
registerSecuritySearchIpc()
registerPriceSourceIpc()
registerMarketsIpc()
ipcMain.handle('update:get-status', () => lastStatus)
ipcMain.handle('update:check', async () => {
  if (!app.isPackaged) return
  await autoUpdater.checkForUpdates().catch(reportError)
})
ipcMain.handle('update:install', () => {
  // isSilent=true: instala sin mostrar el asistente; isForceRunAfter=true: vuelve a abrir la app.
  autoUpdater.quitAndInstall(true, true)
})

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    applyTheme()
    createWindow()
    mainWindow?.webContents.once('did-finish-load', setupAutoUpdater)
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
