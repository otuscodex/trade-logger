// Ficheros de datos que la pestaña Dev puede mostrar (solo lectura).
export type DataFileView = {
  file: string
  location: string
  state: 'ok' | 'missing' | 'invalid'
  data?: unknown
  error?: string
}
