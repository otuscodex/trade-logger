// Copia de seguridad: un único fichero JSON con las posiciones y los ajustes.
// Nunca incluye la clave de Claude (está en el Administrador de credenciales) ni la caché de precios.
import type { PositionsFile } from './positions'
import type { AppSettings } from './settings'

export interface BackupFile {
  format: 'trade-logger-backup'
  version: 1
  createdAt: string
  appVersion: string
  positions: PositionsFile
  settings: AppSettings
}

export interface BackupSummary {
  createdAt: string
  appVersion: string
  positions: number
  lots: number
  sales: number
  history: number
}

export type FileActionResult = { ok: true; path: string } | { ok: false; error: string } | { ok: false; cancelled: true }
export type InspectResult = { ok: true; summary: BackupSummary } | { ok: false; error: string } | { ok: false; cancelled: true }
export type RestoreResult = { ok: true; previous: string | null } | { ok: false; error: string }
