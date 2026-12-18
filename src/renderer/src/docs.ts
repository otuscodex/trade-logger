// Documentos del repo incluidos en la app al compilar: cada versión muestra los suyos.
import changelog from '../../../CHANGELOG.md?raw'
import journal from '../../../docs/journal.md?raw'
import especificacion from '../../../docs/especificacion.md?raw'
import modeloDatos from '../../../docs/modelo-datos.md?raw'

export const CHANGELOG = changelog

// Documentos de la pestaña Dev, por nombre de fichero (así funcionan los enlaces entre ellos).
export const DEV_DOCS: { file: string; label: string; source: string }[] = [
  { file: 'journal.md', label: 'Journal', source: journal },
  { file: 'especificacion.md', label: 'Especificación', source: especificacion },
  { file: 'modelo-datos.md', label: 'Modelo de datos', source: modeloDatos }
]
