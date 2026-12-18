// Histórico de cierres diarios de un valor, para el gráfico de evolución.
export interface HistoryPoint {
  date: string // AAAA-MM-DD
  close: number // en la divisa de la posición (ya normalizada: peniques → libras, etc.)
}

export type HistoryResult = { ok: true; currency: string; points: HistoryPoint[] } | { ok: false; error: string }
