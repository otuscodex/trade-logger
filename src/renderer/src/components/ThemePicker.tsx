import { Monitor, Moon, Sun } from 'lucide-react'
import type { Theme } from '../../../shared/settings'

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Oscuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor }
]

// Selector Claro / Oscuro / Sistema. En la cabecera solo iconos; en Ajustes, con texto.
export default function ThemePicker({ value, onChange, showLabels = false }: { value: Theme; onChange: (t: Theme) => void; showLabels?: boolean }) {
  return (
    <div className="theme-picker" role="radiogroup" aria-label="Tema">
      {OPTIONS.map(({ value: v, label, icon: Icon }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          aria-label={label}
          title={`Tema: ${label}`}
          className={value === v ? 'active' : ''}
          onClick={() => onChange(v)}
        >
          <Icon size={15} />
          {showLabels && label}
        </button>
      ))}
    </div>
  )
}
