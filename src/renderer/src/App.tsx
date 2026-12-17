import { useEffect, useState } from 'react'
import {
  ArrowLeft, ArrowRight, CheckCircle2, Circle, Download, FolderOpen, FolderPlus,
  HardDrive, Loader2, RefreshCw, RotateCw, TriangleAlert
} from 'lucide-react'
import type { UpdateStatus } from '../../main'
import type { Paths } from '../../main/workspace'
import { Badge, Button, Card } from './components/ui'
import logo from './assets/logo.svg'

type StepState = 'ok' | 'pending' | 'warning' | 'busy'

function StepIcon({ state }: { state: StepState }) {
  if (state === 'ok') return <CheckCircle2 className="step-icon ok" size={20} />
  if (state === 'warning') return <TriangleAlert className="step-icon warning" size={20} />
  if (state === 'busy') return <Loader2 className="step-icon busy spin" size={20} />
  return <Circle className="step-icon pending" size={20} />
}

function Step({ n, title, description, state, children }: {
  n: number; title: string; description: string; state: StepState; children: React.ReactNode
}) {
  return (
    <Card className={`step step-${state}`}>
      <div className="step-header">
        <span className="step-number">Paso {n}</span>
        <StepIcon state={state} />
      </div>
      <h3>{title}</h3>
      <p className="muted">{description}</p>
      <div className="step-body">{children}</div>
    </Card>
  )
}

function versionStep(status: UpdateStatus): { state: StepState; text: string; badge: React.ReactNode } {
  switch (status.state) {
    case 'idle':
    case 'checking':
      return { state: 'busy', text: 'Buscando actualizaciones…', badge: <Badge>Comprobando</Badge> }
    case 'none':
      return { state: 'ok', text: 'Tienes la última versión.', badge: <Badge tone="success">Al día</Badge> }
    case 'dev':
      return { state: 'ok', text: 'Modo desarrollo: las actualizaciones automáticas están desactivadas.', badge: <Badge>Desarrollo</Badge> }
    case 'available':
      return { state: 'busy', text: `Hay una versión nueva (${status.version}). Descargando…`, badge: <Badge tone="info">Nueva versión</Badge> }
    case 'downloading':
      return { state: 'busy', text: `Descargando actualización… ${status.percent}%`, badge: <Badge tone="info">{status.percent}%</Badge> }
    case 'ready':
      return { state: 'warning', text: `La versión ${status.version} está descargada. Reinicia para aplicarla.`, badge: <Badge tone="warning">Pendiente de reinicio</Badge> }
    case 'error':
      return { state: 'warning', text: 'No se pudo comprobar si hay actualizaciones. Puedes seguir y lo volveré a intentar más tarde.', badge: <Badge tone="warning">Sin comprobar</Badge> }
  }
}

function Welcome({ onEnter }: { onEnter: () => void }) {
  const api = window.trades
  const [version, setVersion] = useState('…')
  const [status, setStatus] = useState<UpdateStatus>({ state: 'idle' })
  const [paths, setPaths] = useState<Paths | null>(null)

  useEffect(() => {
    api.getVersion().then(setVersion)
    api.getPaths().then(setPaths)
    api.getUpdateStatus().then((s) => setStatus(s as UpdateStatus))
    return api.onUpdateStatus((s) => setStatus(s as UpdateStatus))
  }, [])

  const v = versionStep(status)
  const dataState: StepState = paths?.dataDir ? 'ok' : 'pending'
  // Se puede entrar si hay carpeta de datos y la versión no está a medio actualizar.
  const canEnter = dataState === 'ok' && (v.state === 'ok' || status.state === 'error')
  const checking = ['idle', 'checking', 'available', 'downloading'].includes(status.state)

  return (
    <div className="page">
      <header className="header">
        <img src={logo} alt="" width={40} height={40} />
        <div>
          <h1>Trade Logger</h1>
          <p className="muted">Antes de empezar, revisemos que todo está en orden.</p>
        </div>
      </header>

      <div className="steps">
        <Step n={1} title="Instalación" description="Dónde está instalada la aplicación en este equipo." state="ok">
          <code className="path" title={paths?.installDir}>{paths?.installDir ?? '…'}</code>
          <div className="actions">
            <Button variant="outline" size="sm" onClick={() => api.openPath('install')}>
              <HardDrive size={16} /> Abrir en el Explorador
            </Button>
          </div>
        </Step>

        <Step n={2} title="Versión" description="Qué versión tienes y si hay una más nueva." state={v.state}>
          <div className="version-row">
            <span className="version">v{version}</span>
            {v.badge}
          </div>
          <p className="status-text">{v.text}</p>
          <div className="actions">
            {status.state === 'ready' ? (
              <Button size="sm" onClick={() => api.installUpdate()}>
                <RotateCw size={16} /> Reiniciar y actualizar
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled={checking || status.state === 'dev'} onClick={() => api.checkForUpdates()}>
                {status.state === 'downloading' ? <Download size={16} /> : <RefreshCw size={16} />}
                Buscar actualizaciones
              </Button>
            )}
          </div>
        </Step>

        <Step n={3} title="Carpeta de datos" description="Donde se guardan tus datos y los ajustes de la app." state={dataState}>
          {paths?.dataDir ? (
            <>
              <code className="path" title={paths.dataDir}>{paths.dataDir}</code>
              <div className="actions">
                <Button variant="outline" size="sm" onClick={() => api.openPath('data')}>
                  <FolderOpen size={16} /> Abrir en el Explorador
                </Button>
                <Button variant="ghost" size="sm" onClick={() => api.chooseWorkspace().then(setPaths)}>Cambiar…</Button>
              </div>
            </>
          ) : (
            <>
              <p className="status-text">Aún no has elegido carpeta. Te propongo esta:</p>
              <code className="path" title={paths?.suggestedDataDir}>{paths?.suggestedDataDir ?? '…'}</code>
              <div className="actions">
                <Button size="sm" onClick={() => api.useSuggestedWorkspace().then(setPaths)}>
                  <FolderPlus size={16} /> Usar esta carpeta
                </Button>
                <Button variant="ghost" size="sm" onClick={() => api.chooseWorkspace().then(setPaths)}>Elegir otra…</Button>
              </div>
            </>
          )}
        </Step>
      </div>

      <footer className="footer">
        <p className="muted">{canEnter ? 'Todo listo.' : 'Completa los pasos pendientes para continuar.'}</p>
        <Button size="lg" disabled={!canEnter} onClick={onEnter}>
          Entrar en la app <ArrowRight size={16} />
        </Button>
      </footer>
    </div>
  )
}

function Placeholder({ onBack }: { onBack: () => void }) {
  return (
    <div className="page page-center">
      <Card className="placeholder">
        <img src={logo} alt="" width={48} height={48} />
        <h2>Aquí irá la aplicación</h2>
        <p className="muted">Llegará en las próximas versiones.</p>
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft size={16} /> Volver
        </Button>
      </Card>
    </div>
  )
}

export default function App() {
  const [screen, setScreen] = useState<'welcome' | 'app'>('welcome')
  return screen === 'welcome'
    ? <Welcome onEnter={() => setScreen('app')} />
    : <Placeholder onBack={() => setScreen('welcome')} />
}
