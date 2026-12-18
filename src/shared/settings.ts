// Ajustes de la app, guardados en settings.json dentro de la carpeta de datos.
export type Theme = 'light' | 'dark' | 'system'
export const THEMES: Theme[] = ['light', 'dark', 'system']

export type AppSettings = {
  schemaVersion: 1
  devMode: boolean
  theme: Theme
}

export const DEFAULT_SETTINGS: AppSettings = { schemaVersion: 1, devMode: false, theme: 'system' }

export type SettingsPatch = Partial<Omit<AppSettings, 'schemaVersion'>>
