// Lo que el intérprete devuelve a la interfaz. Nunca se aplica nada sin confirmación.

export type Proposal =
  | {
      kind: 'buy'
      ticker: string
      isin: string | null
      quantity: number | null
      price: number | null
      date: string | null
      fee: number | null
      expectedSellFee: number | null
    }
  | { kind: 'sell'; positionId: string; quantity: number | null; price: number | null; date: string | null; fee: number | null }
  | {
      kind: 'edit-lot'
      positionId: string
      lotId: string
      changes: { date?: string; quantity?: number; price?: number; fee?: number; expectedSellFee?: number }
    }
  | {
      kind: 'dividend'
      positionId: string
      date: string | null
      gross: number | null
      withholdingOrigin: number | null
      withholdingSpain: number | null
      net: number | null
    }
  | { kind: 'split'; positionId: string; date: string | null; from: number | null; to: number | null }
  | { kind: 'capital-return'; positionId: string; date: string | null; amount: number | null }
  | { kind: 'delete-lot'; positionId: string; lotId: string }
  | { kind: 'undo-sale'; positionId: string }
  | { kind: 'add-security'; query: string } // nombre o ISIN del valor a seguir

export type InterpretResult =
  | { ok: true; proposal: Proposal; note: string | null }
  | { ok: false; reason: 'no-key' | 'rejected' | 'error'; message: string }

export type KeyStatus = { saved: boolean; masked: string | null }
export type SaveKeyResult = { ok: true; status: KeyStatus } | { ok: false; error: string }
