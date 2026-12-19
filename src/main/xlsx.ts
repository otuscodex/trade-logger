import { inflateRawSync } from 'node:zlib'
import type { CellValue, Sheet, SheetCell, SheetRow } from '../shared/importer'

// Lector mínimo de libros .xlsx (Office Open XML), solo para leer valores: textos, números, fechas
// y booleanos de cada celda, con el valor guardado de las fórmulas. No evalúa fórmulas ni lee
// formatos, imágenes o gráficos. Así la app no necesita una librería de Excel completa.

export class XlsxError extends Error {}

const MAX_ENTRY = 50 * 1024 * 1024 // tamaño máximo de un fichero descomprimido del libro
const MAX_CELLS = 200_000
const MAX_TEXT = 1000

// --- ZIP ---

interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  size: number
  offset: number
}

function zipEntries(buf: Buffer): Map<string, ZipEntry> {
  // Fin del directorio central: firma 0x06054b50, en los últimos 64 KB + 22 bytes.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new XlsxError('El fichero no es un libro de Excel (.xlsx).')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  const entries = new Map<string, ZipEntry>()
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new XlsxError('El libro está dañado.')
    const method = buf.readUInt16LE(p + 10)
    const compressedSize = buf.readUInt32LE(p + 20)
    const size = buf.readUInt32LE(p + 24)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const offset = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    if (compressedSize === 0xffffffff || size === 0xffffffff || offset === 0xffffffff) {
      throw new XlsxError('El libro es demasiado grande.')
    }
    entries.set(name, { name, method, compressedSize, size, offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

function readEntry(buf: Buffer, entries: Map<string, ZipEntry>, name: string): string | null {
  const e = entries.get(name)
  if (!e) return null
  if (e.size > MAX_ENTRY) throw new XlsxError('El libro es demasiado grande.')
  if (buf.readUInt32LE(e.offset) !== 0x04034b50) throw new XlsxError('El libro está dañado.')
  const start = e.offset + 30 + buf.readUInt16LE(e.offset + 26) + buf.readUInt16LE(e.offset + 28)
  const data = buf.subarray(start, start + e.compressedSize)
  let xml: string
  if (e.method === 0) xml = data.toString('utf8')
  else if (e.method === 8) xml = inflateRawSync(data, { maxOutputLength: MAX_ENTRY }).toString('utf8')
  else throw new XlsxError('El libro usa una compresión que no se puede leer.')
  // Sin prefijos de espacio de nombres en las etiquetas (<x:row> → <row>), que algunos programas usan.
  return xml.replace(/<(\/?)[A-Za-z_][\w.-]*:(?=[A-Za-z_])/g, '<$1')
}

// --- XML ---

function decode(s: string): string {
  return s
    .replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-fA-F]+);/g, (_m, e: string) => {
      if (e === 'lt') return '<'
      if (e === 'gt') return '>'
      if (e === 'quot') return '"'
      if (e === 'apos') return "'"
      if (e === 'amp') return '&'
      const code = e.startsWith('#x') ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    // Caracteres escapados de Office: _x000D_ y similares.
    .replace(/_x([0-9a-fA-F]{4})_/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)))
}

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(attrs)
  return m ? decode(m[2] ?? m[3] ?? '') : null
}

// Todo el texto de un elemento de texto enriquecido (<si> o <is>), sin las guías fonéticas (<rPh>).
function richText(xml: string): string {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  let out = ''
  for (const m of clean.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) out += decode(m[1] ?? '')
  return out
}

function sharedStrings(xml: string | null): string[] {
  if (!xml) return []
  return [...xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => richText(m[1] ?? ''))
}

// Formatos de número integrados de Excel que son fechas u horas.
const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58])

function isDateFormat(code: string): boolean {
  const bare = code
    .replace(/"[^"]*"/g, '') // texto literal
    .replace(/\\./g, '') // caracteres escapados
    .replace(/\[(?!h\]|m\]|s\]|hh\]|mm\]|ss\])[^\]]*\]/gi, '') // colores, condiciones y monedas, pero no [h]
  return /[dmyhs]/i.test(bare) && !/^general$/i.test(bare.trim())
}

// Para cada estilo de celda (atributo s), si su formato es de fecha.
function dateStyles(xml: string | null): boolean[] {
  if (!xml) return []
  const custom = new Map<number, string>()
  for (const m of xml.matchAll(/<numFmt\b([^>]*?)\/?>/g)) {
    const id = Number(attr(m[1], 'numFmtId'))
    const code = attr(m[1], 'formatCode')
    if (Number.isFinite(id) && code !== null) custom.set(id, code)
  }
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml)
  if (!xfs) return []
  return [...xfs[1].matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)].map((m) => {
    const id = Number(attr(m[1], 'numFmtId') ?? 0)
    const code = custom.get(id)
    return code !== undefined ? isDateFormat(code) : BUILTIN_DATE_FORMATS.has(id)
  })
}

// Número de serie de Excel → AAAA-MM-DD (y la hora, si la tiene).
function serialToDate(serial: number, date1904: boolean): string | null {
  if (!Number.isFinite(serial) || serial < 0 || serial > 2_958_465) return null
  const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)
  const ms = Math.round(serial * 86_400_000)
  const d = new Date(base + ms)
  const iso = d.toISOString()
  return ms % 86_400_000 === 0 ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`
}

function colIndex(col: string): number {
  let n = 0
  for (const ch of col) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

function colName(index: number): string {
  let s = ''
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

// Celdas tapadas por una combinación (todas menos la de arriba a la izquierda): Excel no las muestra.
function mergedHidden(xml: string): (row: number, col: number) => boolean {
  const ranges: [number, number, number, number][] = []
  for (const m of xml.matchAll(/<mergeCell\b([^>]*?)\/?>/g)) {
    const r = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec((attr(m[1], 'ref') ?? '').toUpperCase())
    if (r) ranges.push([Number(r[2]), colIndex(r[1]), Number(r[4]), colIndex(r[3])])
  }
  return (row, col) => ranges.some(([r1, c1, r2, c2]) => row >= r1 && row <= r2 && col >= c1 && col <= c2 && (row !== r1 || col !== c1))
}

function parseSheet(xml: string, strings: string[], dates: boolean[], date1904: boolean, budget: { cells: number }): SheetRow[] {
  const hidden = mergedHidden(xml)
  const data = /<sheetData\b[^>]*?(?:\/>|>([\s\S]*?)<\/sheetData>)/.exec(xml)
  if (!data || !data[1]) return []
  const rows: SheetRow[] = []
  let lastRow = 0
  for (const rm of data[1].matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowNumber = Number(attr(rm[1], 'r')) || lastRow + 1
    lastRow = rowNumber
    const cells: SheetCell[] = []
    let lastCol = 0
    for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(cm[1], 'r')
      const refCol = ref ? /^([A-Z]+)\d*$/.exec(ref.toUpperCase())?.[1] : undefined
      const index = refCol ? colIndex(refCol) : lastCol + 1
      lastCol = index
      if (hidden(rowNumber, index)) continue
      const body = cm[2] ?? ''
      const type = attr(cm[1], 't') ?? 'n'
      const raw = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1]
      let value: CellValue | null = null
      if (type === 'inlineStr') value = richText(/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(body)?.[1] ?? '')
      else if (raw === undefined || raw.trim() === '') value = null
      else if (type === 's') value = strings[Number(raw)] ?? null
      else if (type === 'str') value = decode(raw)
      else if (type === 'b') value = raw.trim() === '1'
      else if (type === 'e') value = null // errores (#N/A, #DIV/0!…) cuentan como vacíos
      else {
        const n = Number(raw)
        if (Number.isFinite(n)) {
          const style = Number(attr(cm[1], 's') ?? 0)
          value = dates[style] ? serialToDate(n, date1904) ?? n : n
        }
      }
      if (typeof value === 'string') {
        value = value.trim()
        if (value.length > MAX_TEXT) value = value.slice(0, MAX_TEXT) + '…'
        if (value === '') value = null
      }
      if (value === null) continue
      if (++budget.cells > MAX_CELLS) throw new XlsxError('El libro tiene demasiadas celdas.')
      cells.push({ col: colName(index), value })
    }
    if (cells.length) rows.push({ row: rowNumber, cells })
  }
  return rows
}

// Lee todas las hojas visibles de un .xlsx, en el orden del libro.
export function readXlsx(buf: Buffer): Sheet[] {
  const entries = zipEntries(buf)
  const workbook = readEntry(buf, entries, 'xl/workbook.xml')
  if (!workbook) throw new XlsxError('El fichero no es un libro de Excel (.xlsx).')
  const rels = readEntry(buf, entries, 'xl/_rels/workbook.xml.rels') ?? ''
  const targets = new Map<string, string>()
  const byType = new Map<string, string>()
  for (const m of rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
    const id = attr(m[1], 'Id')
    const target = attr(m[1], 'Target')
    const type = attr(m[1], 'Type') ?? ''
    if (!id || !target) continue
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`
    targets.set(id, path)
    byType.set(type.slice(type.lastIndexOf('/') + 1), path)
  }
  const pr = /<workbookPr\b([^>]*?)\/?>/.exec(workbook)
  const date1904 = pr ? ['1', 'true'].includes(attr(pr[1], 'date1904') ?? '') : false
  const strings = sharedStrings(readEntry(buf, entries, byType.get('sharedStrings') ?? 'xl/sharedStrings.xml'))
  const dates = dateStyles(readEntry(buf, entries, byType.get('styles') ?? 'xl/styles.xml'))
  const budget = { cells: 0 }
  const sheets: Sheet[] = []
  for (const m of workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
    const name = attr(m[1], 'name') ?? `Hoja ${sheets.length + 1}`
    const state = attr(m[1], 'state')
    if (state === 'hidden' || state === 'veryHidden') continue
    const target = targets.get(attr(m[1], 'r:id') ?? '')
    const xml = target ? readEntry(buf, entries, target) : null
    if (!xml) continue
    sheets.push({ name, rows: parseSheet(xml, strings, dates, date1904, budget) })
  }
  if (sheets.length === 0) throw new XlsxError('El libro no tiene hojas con datos.')
  return sheets
}
