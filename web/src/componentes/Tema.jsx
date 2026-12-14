import { useState } from 'react'
import { aplicarTema, temaAtual } from '../tema'
import Icone from './Icone'

export default function BotaoTema() {
  const [t, setT] = useState(temaAtual())
  const trocar = () => { const n = t === 'claro' ? 'escuro' : 'claro'; aplicarTema(n); setT(n) }
  return <button className="tema-botao" onClick={trocar} aria-label={t === 'claro' ? 'Mudar para tema escuro' : 'Mudar para tema claro'} title={t === 'claro' ? 'Tema escuro' : 'Tema claro'}><Icone nome={t === 'claro' ? 'lua' : 'sol'} /></button>
}
