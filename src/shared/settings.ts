// Ajustes de la app, guardados en settings.json dentro de la carpeta de datos.
export type AppSettings = {
  schemaVersion: 1
  devMode: boolean
}

export const DEFAULT_SETTINGS: AppSettings = { schemaVersion: 1, devMode: false }

export type SettingsPatch = Partial<Omit<AppSettings, 'schemaVersion'>>
