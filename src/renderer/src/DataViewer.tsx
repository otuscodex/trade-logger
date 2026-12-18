import { useEffect, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import type { DataFileView } from '../../shared/dev'
import { Alert, Badge, Button, Card } from './components/ui'
import JsonTree from './components/JsonTree'

// Datos crudos que guarda la app, de solo lectura. La clave de Claude nunca está aquí.
export default function DataViewer() {
  const [files, setFiles] = useState<DataFileView[] | null>(null)
  const [selected, setSelected] = useState(0)
  const load = (): void => {
    setFiles(null)
    window.trades.getDataFiles().then(setFiles)
  }
  useEffect(load, [])

  if (!files) return <Card className="doc-card"><Loader2 size={18} className="spin" /></Card>
  const f = files[selected] ?? files[0]
  return (
    <div className="data-viewer">
      <div className="data-files">
        {files.map((x, i) => (
          <button key={x.file + x.location} className={`subtab ${i === selected ? 'active' : ''}`} onClick={() => setSelected(i)}>
            {x.file}
          </button>
        ))}
        <Button variant="ghost" size="sm" onClick={load}><RefreshCw size={14} /> Recargar</Button>
      </div>
      {f && (
        <Card className="doc-card">
          <div className="data-file-header">
            <h2>{f.file}</h2>
            <span className="muted small">{f.location}</span>
            {f.state === 'ok' ? <Badge tone="success">Leído</Badge> : f.state === 'missing' ? <Badge>No existe aún</Badge> : <Badge tone="warning">No es JSON válido</Badge>}
          </div>
          <p className="muted small">Solo lectura. La clave de Claude no está en estos ficheros: vive en el Administrador de credenciales de Windows.</p>
          {f.state === 'ok' && <JsonTree name={f.file} value={f.data} />}
          {f.state === 'invalid' && <Alert tone="warning">{f.error}</Alert>}
        </Card>
      )}
    </div>
  )
}
