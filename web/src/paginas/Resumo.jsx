import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { iniciais } from '../util'
import { Conquistas, Metas, inicioMes } from '../componentes/Conquistas'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

// Resumo do mês por pessoa: a gestão vê todos; cada pessoa vê o seu
export default function Resumo() {
  const { perfil, gestao } = useSessao()
  const [ref, setRef] = useState(inicioMes())
  const ini = ref, fim = new Date(ref.getFullYear(), ref.getMonth() + 1, 1)
  const chave = ini.toISOString().slice(0, 7)
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor,funcao').eq('ativo', true).not('papel', 'in', '(pendente,telao,cliente,parceiro)').order('nome'), ['perfis']).dados || []
  const feitas = useDados(() => supabase.from('tarefas').select('responsavel_id,concluida_por,categoria,prazo,concluida_em').eq('status', 'feita').gte('concluida_em', ini.toISOString()).lt('concluida_em', fim.toISOString()), ['tarefas'], [chave]).dados || []
  const abertas = useDados(() => supabase.from('tarefas').select('responsavel_id,prazo').in('status', ['a_fazer', 'fazendo', 'aguardando']), ['tarefas']).dados || []
  const fechados = useDados(() => gestao ? supabase.from('orcamentos').select('responsavel_id').gte('aprovado_em', ini.toISOString()).lt('aprovado_em', fim.toISOString()) : Promise.resolve({ data: [] }), ['orcamentos'], [chave, gestao]).dados || []

  const quem = (t) => t.concluida_por || t.responsavel_id
  const linhas = pessoas.filter((p) => gestao || p.id === perfil.id).map((p) => {
    const minhas = feitas.filter((t) => quem(t) === p.id)
    const comPrazo = minhas.filter((t) => t.prazo)
    const noPrazo = comPrazo.filter((t) => new Date(t.concluida_em) <= new Date(t.prazo)).length
    return {
      ...p, total: minhas.length,
      pct: comPrazo.length ? Math.round(noPrazo / comPrazo.length * 100) : null,
      entregas: minhas.filter((t) => t.categoria === 'entrega').length,
      backups: minhas.filter((t) => t.categoria === 'backup').length,
      edicoes: minhas.filter((t) => t.categoria === 'edicao').length,
      fechou: fechados.filter((o) => o.responsavel_id === p.id).length,
      pendentes: abertas.filter((t) => t.responsavel_id === p.id).length,
      atrasadas: abertas.filter((t) => t.responsavel_id === p.id && t.prazo && new Date(t.prazo) < new Date()).length,
    }
  }).sort((a, b) => b.total - a.total)
  const mudar = (n) => setRef(new Date(ref.getFullYear(), ref.getMonth() + n, 1))

  return (
    <>
      <div className="topo">
        <div><div className="sub">{gestao ? 'O que cada pessoa fez no mês' : 'O que você fez no mês'}</div><h1>Resumo de {MESES[ref.getMonth()]}</h1></div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn sec" onClick={() => mudar(-1)} aria-label="Mês anterior">‹</button>
          <button className="btn sec" onClick={() => setRef(inicioMes())}>Este mês</button>
          <button className="btn sec" onClick={() => mudar(1)} aria-label="Próximo mês">›</button>
        </div>
      </div>
      <Metas />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 12 }}>
        {linhas.map((p) => (
          <div key={p.id} className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span className="av" style={{ background: p.cor || '#6B7280' }}>{iniciais(p.nome)}</span>
              <div><b>{p.nome}</b><div className="sub">{p.funcao || ''}</div></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              <Num n={p.total} r="tarefas feitas" />
              <Num n={p.pct == null ? '—' : p.pct + '%'} r="no prazo" />
              <Num n={p.entregas} r="entregas" />
              <Num n={p.backups} r="backups" />
              <Num n={p.edicoes} r="edições" />
              {gestao ? <Num n={p.fechou} r="orç. fechados" /> : <Num n={p.pendentes} r="pendentes" />}
            </div>
            <div className="sub" style={{ marginTop: 8 }}>{p.pendentes} pendente{p.pendentes === 1 ? '' : 's'} agora{p.atrasadas ? ` · ${p.atrasadas} atrasada${p.atrasadas > 1 ? 's' : ''}` : ''}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12 }}><Conquistas limite={10} /></div>
    </>
  )
}

function Num({ n, r }) {
  return <div style={{ background: 'var(--soft)', borderRadius: 10, padding: '8px 10px' }}><b style={{ fontSize: 20 }}>{n}</b><div className="sub" style={{ fontSize: 11.5 }}>{r}</div></div>
}
