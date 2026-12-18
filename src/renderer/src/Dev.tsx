import { useState } from 'react'
import { Card } from './components/ui'
import Markdown from './components/Markdown'
import { DEV_DOCS } from './docs'

// Pestaña de desarrollo: documentos técnicos del repo, tal como estaban al compilar esta versión.
export default function Dev() {
  const [file, setFile] = useState(DEV_DOCS[0].file)
  const doc = DEV_DOCS.find((d) => d.file === file) ?? DEV_DOCS[0]
  const open = (f: string): void => {
    if (DEV_DOCS.some((d) => d.file === f)) setFile(f)
  }
  return (
    <div className="dev">
      <nav className="subtabs">
        {DEV_DOCS.map((d) => (
          <button key={d.file} className={`subtab ${d.file === doc.file ? 'active' : ''}`} onClick={() => setFile(d.file)}>
            {d.label}
          </button>
        ))}
      </nav>
      <Card className="doc-card">
        <Markdown source={doc.source} onDocLink={open} />
      </Card>
    </div>
  )
}
