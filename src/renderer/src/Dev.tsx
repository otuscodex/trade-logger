import { useState } from 'react'
import { Card } from './components/ui'
import Markdown from './components/Markdown'
import DataViewer from './DataViewer'
import { DEV_DOCS } from './docs'

const DATA = 'datos'

// Pestaña de desarrollo: documentos técnicos del repo (tal como estaban al compilar esta versión)
// y los datos crudos que guarda la app.
export default function Dev() {
  const [tab, setTab] = useState(DEV_DOCS[0].file)
  const doc = DEV_DOCS.find((d) => d.file === tab)
  const open = (f: string): void => {
    if (DEV_DOCS.some((d) => d.file === f)) setTab(f)
  }
  return (
    <div className="dev">
      <nav className="subtabs">
        {DEV_DOCS.map((d) => (
          <button key={d.file} className={`subtab ${d.file === tab ? 'active' : ''}`} onClick={() => setTab(d.file)}>
            {d.label}
          </button>
        ))}
        <button className={`subtab ${tab === DATA ? 'active' : ''}`} onClick={() => setTab(DATA)}>
          Datos guardados
        </button>
      </nav>
      {doc ? (
        <Card className="doc-card">
          <Markdown source={doc.source} onDocLink={open} />
        </Card>
      ) : (
        <DataViewer />
      )}
    </div>
  )
}
