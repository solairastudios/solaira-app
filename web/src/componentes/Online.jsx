import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useSessao } from '../sessao'
import { useDados } from '../dados'
import { iniciais } from '../util'

// Quem está com o site aberto agora (presença em tempo real).
// Um único canal compartilhado: abrir o mesmo canal duas vezes derruba o site.
let canal = null, chave = null, estado = {}
const ouvintes = new Set()
function ligar(perfil) {
  if (canal && chave === perfil.id) return
  if (canal) supabase.removeChannel(canal)
  chave = perfil.id
  canal = supabase.channel('online-agora', { config: { presence: { key: perfil.id } } })
  canal.on('presence', { event: 'sync' }, () => { estado = { ...canal.presenceState() }; ouvintes.forEach((f) => f(estado)) })
  canal.subscribe(async (status) => {
    if (status === 'SUBSCRIBED') await canal.track({ nome: perfil.nome, desde: new Date().toISOString() })
  })
}
export function useOnline() {
  const { perfil } = useSessao()
  const [online, setOnline] = useState(estado)
  useEffect(() => {
    if (!perfil) return
    try { ligar(perfil) } catch (e) { console.warn('online', e) }
    ouvintes.add(setOnline); setOnline(estado)
    return () => { ouvintes.delete(setOnline) }
  }, [perfil?.id])
  return online
}

export default function Online() {
  const online = useOnline()
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor,papel').neq('papel', 'pendente').neq('papel', 'telao').eq('ativo', true).order('nome'), ['perfis']).dados || []
  const lista = [...pessoas].sort((a, b) => (online[b.id] ? 1 : 0) - (online[a.id] ? 1 : 0))
  const qtd = pessoas.filter((p) => online[p.id]).length

  return (
    <div className="online">
      <div className="online-tit"><i className="ponto on" />{qtd} online agora</div>
      <div className="online-lista">
        {lista.map((p) => (
          <div key={p.id} className="online-pessoa" title={online[p.id] ? `${p.nome} · online` : `${p.nome} · offline`}>
            <span className="av" style={{ width: 28, height: 28, fontSize: 11, background: p.cor || '#9AA3AF', opacity: online[p.id] ? 1 : .45 }}>{iniciais(p.nome)}</span>
            <span className="online-nome" style={{ color: online[p.id] ? undefined : '#8A919C' }}>{p.nome.split(' ')[0]}</span>
            <i className={'ponto ' + (online[p.id] ? 'on' : '')} />
          </div>
        ))}
      </div>
    </div>
  )
}
