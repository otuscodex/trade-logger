import { useState } from 'react'
import { ArchiveRestore, Database, FileSpreadsheet, FileUp, Loader2, Save } from 'lucide-react'
import type { BackupSummary, FileActionResult } from '../../shared/backup'
import { Alert, Button, Card, Dialog } from './components/ui'

type Busy = 'csv' | 'backup' | 'restore' | null

const n = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

// Exportar a CSV, crear una copia de seguridad y restaurarla. Restaurar siempre pide confirmación
// y guarda antes las posiciones actuales al lado, por si hay que volver atrás.
export default function DataCard({ onRestored, onImport }: { onRestored: () => void; onImport: () => void }) {
  const api = window.trades
  const [busy, setBusy] = useState<Busy>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [confirm, setConfirm] = useState<BackupSummary | null>(null)

  const save = async (kind: Busy, fn: () => Promise<FileActionResult>): Promise<void> => {
    setBusy(kind)
    setMessage(null)
    const r = await fn()
    setBusy(null)
    if (r.ok) setMessage({ tone: 'success', text: `Guardado en ${r.path}` })
    else if (!('cancelled' in r)) setMessage({ tone: 'danger', text: r.error })
  }

  const chooseBackup = async (): Promise<void> => {
    setBusy('restore')
    setMessage(null)
    const r = await api.inspectBackup()
    setBusy(null)
    if (r.ok) setConfirm(r.summary)
    else if (!('cancelled' in r)) setMessage({ tone: 'danger', text: r.error })
  }

  const restore = async (): Promise<void> => {
    const r = await api.restoreBackup()
    setConfirm(null)
    if (r.ok) {
      setMessage({ tone: 'success', text: r.previous ? `Copia restaurada. Tus posiciones anteriores se guardaron en ${r.previous}` : 'Copia restaurada.' })
      onRestored()
    } else {
      setMessage({ tone: 'danger', text: r.error })
    }
  }

  const cancel = (): void => {
    api.cancelBackup()
    setConfirm(null)
  }

  return (
    <Card className="settings-card">
      <div className="settings-header">
        <Database size={20} />
        <div>
          <h2>Tus datos</h2>
          <p className="muted">Exporta tus operaciones o guarda una copia completa para restaurarla después.</p>
        </div>
      </div>
      <div className="actions">
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => save('csv', api.exportCsv)}>
          {busy === 'csv' ? <Loader2 size={14} className="spin" /> : <FileSpreadsheet size={14} />} Exportar lotes y ventas (CSV)
        </Button>
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => save('backup', api.createBackup)}>
          {busy === 'backup' ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Crear copia de seguridad
        </Button>
        <Button variant="ghost" size="sm" disabled={busy !== null} onClick={chooseBackup}>
          {busy === 'restore' ? <Loader2 size={14} className="spin" /> : <ArchiveRestore size={14} />} Restaurar copia…
        </Button>
        <Button variant="ghost" size="sm" disabled={busy !== null} onClick={onImport}>
          <FileUp size={14} /> Importar historial desde Excel…
        </Button>
      </div>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <p className="muted small">La copia incluye posiciones, lotes, ventas, historial y ajustes. Nunca incluye tu clave de Claude.</p>

      {confirm && (
        <Dialog
          title="Restaurar copia de seguridad"
          description={`Copia del ${new Date(confirm.createdAt).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' })}${confirm.appVersion ? `, hecha con la versión ${confirm.appVersion}` : ''}.`}
          onClose={cancel}
          footer={
            <>
              <Button variant="outline" onClick={cancel}>Cancelar</Button>
              <Button variant="destructive" onClick={restore}>Sustituir mis datos</Button>
            </>
          }
        >
          <p>Contiene {n(confirm.positions, 'posición', 'posiciones')}, {n(confirm.lots, 'lote', 'lotes')}, {n(confirm.sales, 'venta', 'ventas')} y {n(confirm.history, 'entrada', 'entradas')} de historial.</p>
          <Alert tone="warning">Sustituirá tus posiciones actuales. Antes se guardará una copia de ellas en la carpeta de datos.</Alert>
        </Dialog>
      )}
    </Card>
  )
}
