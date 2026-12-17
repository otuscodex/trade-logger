import { contextBridge, ipcRenderer } from 'electron'
import type { Paths } from '../main/workspace'

const api = {
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  getUpdateStatus: (): Promise<unknown> => ipcRenderer.invoke('update:get-status'),
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke('update:check'),
  installUpdate: (): Promise<void> => ipcRenderer.invoke('update:install'),
  getPaths: (): Promise<Paths> => ipcRenderer.invoke('paths:get'),
  useSuggestedWorkspace: (): Promise<Paths> => ipcRenderer.invoke('workspace:use-suggested'),
  chooseWorkspace: (): Promise<Paths> => ipcRenderer.invoke('workspace:choose'),
  openPath: (which: 'install' | 'data'): Promise<void> => ipcRenderer.invoke('paths:open', which),
  onUpdateStatus: (cb: (status: unknown) => void): (() => void) => {
    const listener = (_e: unknown, status: unknown): void => cb(status)
    ipcRenderer.on('update:status', listener)
    return () => ipcRenderer.removeListener('update:status', listener)
  }
}

contextBridge.exposeInMainWorld('trades', api)

export type AppApi = typeof api
