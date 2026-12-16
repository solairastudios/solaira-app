import { useId } from 'react'

// Data e hora em dois campos, sempre no relógio de 24 h (sem AM/PM).
// Recebe e devolve o mesmo texto do campo antigo: 'AAAA-MM-DDTHH:mm' (via onChange({ target: { value } })).
const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTOS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))

export default function DataHora({ value = '', onChange, required, disabled, max, min, 'aria-label': aria }) {
  const id = useId()
  const [dia = '', resto = ''] = (value || '').split('T')
  const [hh = '', mm = ''] = resto.split(':')
  const minutos = mm && !MINUTOS.includes(mm) ? [...MINUTOS, mm].sort() : MINUTOS
  const emite = (d, h, m) => {
    if (!d) return onChange?.({ target: { value: '' } })
    onChange?.({ target: { value: `${d}T${h || '00'}:${m || '00'}` } })
  }
  return (
    <span className="data-hora" role="group" aria-label={aria}>
      <input type="date" autoComplete="off" required={required} disabled={disabled} value={dia} max={max ? max.slice(0, 10) : undefined} min={min ? min.slice(0, 10) : undefined} aria-label={aria ? aria + ' (dia)' : 'Dia'} onChange={(e) => emite(e.target.value, hh, mm)} />
      <select autoComplete="off" disabled={disabled} value={hh} aria-label={aria ? aria + ' (hora)' : 'Hora'} onChange={(e) => emite(dia, e.target.value, mm)}>
        {!hh && <option value="">--</option>}
        {HORAS.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span aria-hidden="true">:</span>
      <select autoComplete="off" disabled={disabled} value={mm} aria-label={aria ? aria + ' (minutos)' : 'Minutos'} onChange={(e) => emite(dia, hh, e.target.value)}>
        {!mm && <option value="">--</option>}
        {minutos.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </span>
  )
}
