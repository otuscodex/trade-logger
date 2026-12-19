// Ajustes de la app, guardados en settings.json dentro de la carpeta de datos.
export type Theme = 'light' | 'dark' | 'system'
export const THEMES: Theme[] = ['light', 'dark', 'system']

export type AppSettings = {
  schemaVersion: 1
  devMode: boolean
  theme: Theme
  defaultFee: number | null // comisión por orden que se propone al comprar y vender, en euros; null = sin comisión fija
}

export const DEFAULT_SETTINGS: AppSettings = { schemaVersion: 1, devMode: false, theme: 'system', defaultFee: null }

export const isValidFee = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1000

export type SettingsPatch = Partial<Omit<AppSettings, 'schemaVersion'>>
