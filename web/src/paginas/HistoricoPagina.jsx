import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { LinhaHistorico } from '../componentes/Historico'

const FILTROS = [['', 'Tudo'], ['cartoes', 'Cartões'], ['checklist_itens', 'Checklist'], ['tarefas', 'Tarefas'], ['jobs', 'Agendamentos'], ['equipamentos', 'Equipamentos'], ['orcamentos', 'Orçamentos']]

export default function HistoricoPagina() {
  const [tabela, setTabela] = useState('')
  const [quem, setQuem] = useState('')
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor').order('nome'), ['perfis']).dados || []
  const lista = useDados(() => {
    let q = supabase.from('historico').select('*').order('quando', { ascending: false }).limit(200)
    if (tabela) q = q.eq('tabela', tabela)
    if (quem) q = q.eq('quem', quem)
    return q
  }, ['historico'], [tabela, quem]).dados || []
  return (
    <>
      <div className="topo">
        <div><div className="sub">Tudo o que foi feito no sistema, por quem e quando</div><h1>Histórico</h1></div>
        <select value={quem} onChange={(e) => setQuem(e.target.value)} aria-label="Filtrar por pessoa" style={{ background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 10, padding: '9px 12px' }}>
          <option value="">Todas as pessoas</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {FILTROS.map(([k, v]) => <button key={k} className={'btn peq ' + (tabela === k ? '' : 'sec')} onClick={() => setTabela(k)}>{v}</button>)}
      </div>
      <div className="card">
        {!lista.length && <div className="vazio">Nada registrado ainda. A partir de agora, cada mudança aparece aqui.</div>}
        {lista.map((h) => <LinhaHistorico key={h.id} h={h} pessoas={pessoas} mostrarTipo />)}
      </div>
    </>
  )
}
