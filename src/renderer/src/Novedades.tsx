import { Card } from './components/ui'
import Markdown from './components/Markdown'
import { CHANGELOG } from './docs'

// Qué cambia en cada versión, en lenguaje de usuario (CHANGELOG.md del repo).
export default function Novedades() {
  return (
    <Card className="doc-card">
      <Markdown source={CHANGELOG} />
    </Card>
  )
}
