import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'

// Checklist do evento: qualquer pessoa da equipe marca o que já separou
export default function Checklist({ jobId, compacto }) {
  const { perfil } = useSessao()
  const [novo, setNovo] = useState('')
  const itens = useDados(() => supabase.from('checklist_itens').select('*, quem:feito_por(nome)').eq('job_id', jobId).order('ordem').order('criado_em'), ['checklist_itens'], [jobId]).dados || []
  const feitos = itens.filter((i) => i.feito).length
  const grupos = [...new Set(itens.map((i) => i.grupo))]

  async function marcar(i) {
    await supabase.from('checklist_itens').update({ feito: !i.feito, feito_por: !i.feito ? perfil.id : null, feito_em: !i.feito ? new Date().toISOString() : null }).eq('id', i.id)
  }
  async function adicionar(e) {
    e.preventDefault()
    if (!novo.trim()) return
    await supabase.from('checklist_itens').insert({ job_id: jobId, texto: novo.trim(), grupo: 'Outros', ordem: 99 })
    setNovo('')
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h2 style={{ margin: 0 }}>Checklist</h2>
        <span className={'pill ' + (itens.length && feitos === itens.length ? 'p-grn' : 'p-amb')}>{feitos} de {itens.length} separados</span>
      </div>
      {itens.length > 0 && <div style={{ height: 6, background: 'var(--soft)', borderRadius: 3, overflow: 'hidden', marginBottom: 8 }}><div style={{ width: `${(feitos / itens.length) * 100}%`, height: 6, background: '#12B76A' }} /></div>}
      {grupos.map((g) => (
        <div key={g} style={{ marginTop: 8 }}>
          {!compacto && <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: 'var(--muted)', textTransform: 'uppercase' }}>{g}</div>}
          {itens.filter((i) => i.grupo === g).map((i) => (
            <label key={i.id} className={'check' + (i.feito ? ' feito' : '')}>
              <input type="checkbox" checked={i.feito} onChange={() => marcar(i)} />
              <span style={{ flex: 1 }}>{i.texto}</span>
              {i.feito && i.quem?.nome && <small className="sub">{i.quem.nome.split(' ')[0]}</small>}
            </label>
          ))}
        </div>
      ))}
      <form onSubmit={adicionar} style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <label style={{ flex: 1 }}><span className="sr">Novo item</span>
          <input value={novo} onChange={(e) => setNovo(e.target.value)} placeholder="+ adicionar item (ex.: microfone de lapela)" style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px', minHeight: 44 }} />
        </label>
        <button className="btn sec">Adicionar</button>
      </form>
    </div>
  )
}
