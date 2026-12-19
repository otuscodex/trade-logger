import { useEffect, useState, type FormEvent } from 'react'
import { Code2, KeyRound, Palette, Loader2, ShieldCheck, Trash2, Coins } from 'lucide-react'
import type { KeyStatus } from '../../shared/assistant'
import type { AppSettings, SettingsPatch } from '../../shared/settings'
import { Alert, Badge, Button, Card, Field, Switch } from './components/ui'
import ThemePicker from './components/ThemePicker'
import DataCard from './DataCard'
import { numberToInput, parseNumber } from './format'

export default function Settings({ settings, onChange, onRestored, onImport }: { settings: AppSettings; onChange: (patch: SettingsPatch) => void; onRestored: () => void; onImport: () => void }) {
  const api = window.trades
  const [status, setStatus] = useState<KeyStatus | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    api.getKeyStatus().then(setStatus)
  }, [])

  const save = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r = await api.saveKey(key)
    setBusy(false)
    if (r.ok) {
      setStatus(r.status)
      setKey('')
      setSaved(true)
      setEditing(false)
    } else {
      setError(r.error)
    }
  }

  const remove = async (): Promise<void> => {
    setStatus(await api.deleteKey())
    setSaved(false)
  }

  const showForm = !status?.saved || editing

  return (
    <div className="settings">
      <Card className="settings-card">
        <div className="settings-header">
          <KeyRound size={20} />
          <div>
            <h2>Clave de Claude</h2>
            <p className="muted">La usa el intérprete para entender lo que escribes.</p>
          </div>
          {status && (status.saved ? <Badge tone="success">Guardada</Badge> : <Badge tone="warning">Sin clave</Badge>)}
        </div>

        {status?.saved && !editing && (
          <div className="settings-row">
            <code className="path">{status.masked}</code>
            <div className="actions">
              <Button variant="outline" size="sm" onClick={() => { setEditing(true); setSaved(false) }}>Reemplazar</Button>
              <Button variant="ghost" size="sm" onClick={remove}><Trash2 size={14} /> Borrar</Button>
            </div>
          </div>
        )}
        {saved && <Alert tone="success">Clave comprobada y guardada.</Alert>}

        {showForm && (
          <form className="settings-form" onSubmit={save}>
            {error && <Alert>{error}</Alert>}
            <Field label="Clave de API de Anthropic" hint="Créala en console.anthropic.com. Te recomiendo una solo para esta app y con límite de gasto mensual.">
              <input
                className="input"
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="sk-ant-…"
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            <div className="actions">
              <Button type="submit" disabled={busy || !key.trim()}>
                {busy ? <Loader2 size={16} className="spin" /> : null} Comprobar y guardar
              </Button>
              {editing && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button>}
            </div>
          </form>
        )}

        <ul className="settings-facts muted small">
          <li><ShieldCheck size={14} /> Se guarda en el Administrador de credenciales de Windows, cifrada con tu usuario. Nunca en ficheros ni en la carpeta de datos.</li>
          <li><ShieldCheck size={14} /> Solo el proceso interno de la app la lee; la interfaz nunca la ve completa.</li>
          <li><ShieldCheck size={14} /> A Anthropic solo se envía la frase y tus posiciones (tickers, ISIN, lotes, fechas, precios y comisiones) y las 5 últimas entradas del historial, para que pueda corregir lo último.</li>
          <li><ShieldCheck size={14} /> Al importar un historial desde Excel, se envía el contenido de las hojas visibles del libro, nunca el nombre ni la ruta del fichero.</li>
        </ul>
      </Card>

      <FeeCard value={settings.defaultFee} onChange={(defaultFee) => onChange({ defaultFee })} />

      <DataCard onRestored={onRestored} onImport={onImport} />

      <Card className="settings-card">
        <div className="settings-header">
          <Palette size={20} />
          <div>
            <h2>Apariencia</h2>
            <p className="muted">Tema claro, oscuro o el mismo que Windows. También lo tienes en la cabecera.</p>
          </div>
          <div className="settings-control">
            <ThemePicker value={settings.theme} onChange={(theme) => onChange({ theme })} showLabels />
          </div>
        </div>
      </Card>

      <Card className="settings-card">
        <div className="settings-header">
          <Code2 size={20} />
          <div>
            <h2>Modo desarrollo</h2>
            <p className="muted">Muestra la pestaña «Dev» con la documentación técnica de la app.</p>
          </div>
          <Switch label="Modo desarrollo" checked={settings.devMode} onChange={(v) => onChange({ devMode: v })} />
        </div>
      </Card>
    </div>
  )
}

// Comisión por orden que se propone en cada compra y venta (se puede cambiar en cada una).
function FeeCard({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [raw, setRaw] = useState(value === null ? '' : numberToInput(value))
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  useEffect(() => setRaw(value === null ? '' : numberToInput(value)), [value])

  const save = (e: FormEvent): void => {
    e.preventDefault()
    if (!raw.trim()) {
      onChange(null)
      setMessage({ tone: 'success', text: 'Sin comisión por defecto: se propondrá la del último lote.' })
      return
    }
    const n = parseNumber(raw)
    if (!(n >= 0) || n > 1000) return setMessage({ tone: 'danger', text: 'Escribe un importe entre 0 y 1.000 €.' })
    onChange(n)
    setMessage({ tone: 'success', text: 'Guardada.' })
  }

  return (
    <Card className="settings-card">
      <div className="settings-header">
        <Coins size={20} />
        <div>
          <h2>Comisión por defecto</h2>
          <p className="muted">La comisión por orden de tu bróker. Se propone al registrar cada compra y venta, y se puede cambiar en cada una (por ejemplo, 0 € en un plan de ahorro).</p>
        </div>
      </div>
      <form className="settings-form settings-inline" onSubmit={save}>
        <Field label="Comisión por orden (€)" hint="Vacío: sin comisión fija; se propone la del último lote.">
          <input className="input" inputMode="decimal" value={raw} onChange={(e) => { setRaw(e.target.value); setMessage(null) }} placeholder="Por ejemplo, 1" />
        </Field>
        <div className="actions"><Button type="submit" variant="outline">Guardar</Button></div>
      </form>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
    </Card>
  )
}
