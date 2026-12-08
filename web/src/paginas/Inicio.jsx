import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { addDias, dataCurta, dataLonga, hora, iniciais, inicioSemana } from '../util'
import Semana from '../componentes/Semana'
import JobModal from '../componentes/JobModal'
import Hoje from '../componentes/Hoje'
import { useBase } from './Agenda'

export function useAlertas() {
  const cartoes = useDados(() => supabase.from('cartoes').select('*').eq('status', 'sem_backup'), ['cartoes']).dados || []
  const atrasadas = useDados(() => supabase.from('tarefas').select('*, perfis:responsavel_id(nome)').in('status', ['a_fazer', 'fazendo', 'aguardando']).lt('prazo', new Date().toISOString()).order('prazo'), ['tarefas']).dados || []
  const materiais = useDados(() => supabase.from('materiais').select('*').eq('status', 'pendente'), ['materiais']).dados || []
  const alertas = [
    ...cartoes.map((c) => ({ tag: 'NÃO FORMATAR', titulo: `Cartão ${c.numero} com material sem backup${c.conteudo ? ' · ' + c.conteudo : ''}`, sub: 'Bloqueado até cópia no HD + Drive e conferência de uma 2ª pessoa' })),
    ...atrasadas.map((t) => ({ tag: 'ATRASADO', titulo: t.titulo, sub: `prazo ${dataCurta(t.prazo)} ${hora(t.prazo)}${t.perfis?.nome ? ' · ' + t.perfis.nome : ''}` })),
  ]
  return { alertas, cartoes, atrasadas, materiais }
}

export default function Inicio() {
  const { perfil, gestao, admin } = useSessao()
  const [aberto, setAberto] = useState(null)
  const [i, setI] = useState(0)
  const inicio = inicioSemana()
  const fim = addDias(inicio, 7)
  const base = useBase()
  const { alertas, cartoes, atrasadas, materiais } = useAlertas()
  const jobs = useDados(() => supabase.from('jobs').select('*, job_equipe(perfil_id)').neq('status', 'cancelado').lt('inicio', fim.toISOString()).gt('fim', inicio.toISOString()).order('inicio'), ['jobs']).dados || []
  const tarefasSemana = useDados(() => supabase.from('tarefas').select('*').gte('prazo', inicio.toISOString()).lt('prazo', fim.toISOString()), ['tarefas']).dados || []
  const minhas = useDados(() => supabase.from('tarefas').select('*').eq('responsavel_id', perfil.id).in('status', ['a_fazer', 'fazendo', 'aguardando']).order('prazo', { nullsFirst: false }).limit(8), ['tarefas'], [perfil.id]).dados || []

  const a = alertas[i % Math.max(1, alertas.length)]
  const saudacao = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite'

  async function concluir(t) {
    await supabase.from('tarefas').update({ status: 'feita', concluida_em: new Date().toISOString() }).eq('id', t.id)
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">{dataLonga()}</div><h1>{saudacao}, {perfil.nome.split(' ')[0]}</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          {gestao && <Link className="btn sec" to="/telao" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Modo telão</Link>}
          <button className="btn" onClick={() => setAberto({})}>+ Novo job</button>
        </div>
      </div>

      {a && (
        <div className="alerta">
          <span className="tag">{a.tag}</span>
          <div style={{ flex: 1, minWidth: 200 }}><b style={{ fontSize: 15 }}>{a.titulo}</b><div style={{ fontSize: 13, opacity: .92 }}>{a.sub}</div></div>
          {alertas.length > 1 && <button className="btn peq" style={{ background: 'var(--card)', color: '#B42318' }} onClick={() => setI(i + 1)}>{(i % alertas.length) + 1} de {alertas.length} ›</button>}
        </div>
      )}

      {admin && <Aprovar onJob={setAberto} />}
      <Hoje onJob={setAberto} />

      <div className="kpis">
        <div className="card kpi"><span>Jobs na semana</span><b>{jobs.filter((j) => j.tipo !== 'pessoal').length}</b><small>{jobs.filter((j) => j.equipe_toda).length} com a equipe toda</small></div>
        <div className="card kpi"><span>Atrasados</span><b style={{ color: atrasadas.length ? '#D92D20' : undefined }}>{atrasadas.length}</b><small>tarefas fora do prazo</small></div>
        <div className="card kpi"><span>Backups pendentes</span><b style={{ color: materiais.length ? '#B54708' : undefined }}>{materiais.length}</b><small>{cartoes.length} cartões bloqueados</small></div>
        <div className="card kpi"><span>Minhas tarefas</span><b>{minhas.length}</b><small>em aberto</small></div>
      </div>

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div className="card" style={{ flex: '999 1 640px', minWidth: 0 }}>
          <h2>Esta semana</h2>
          <Semana inicio={inicio} jobs={jobs} tarefas={tarefasSemana} espacos={base.espacos} onJob={setAberto} onNovo={(ini) => setAberto({ inicio: ini.toISOString(), fim: new Date(ini.getTime() + 2 * 3600000).toISOString() })} />
        </div>
        <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h2>Minhas ordens do dia</h2>
            {!minhas.length && <div className="vazio">Nada pendente com você.</div>}
            {minhas.map((t) => {
              const atrasada = t.prazo && new Date(t.prazo) < new Date()
              return (
                <div className="linha" key={t.id}>
                  <button className="btn sec peq" onClick={() => concluir(t)} aria-label="Marcar como feita">✓</button>
                  <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 13.5 }}>{t.titulo}</b>{t.prazo && <div className="sub">{dataCurta(t.prazo)} · {hora(t.prazo)}</div>}</div>
                  {atrasada && <span className="pill p-red">atrasado</span>}
                </div>
              )
            })}
            <Link to="/tarefas" className="sub" style={{ display: 'block', marginTop: 8 }}>Ver todas as tarefas</Link>
          </div>
          <div className="card">
            <h2>Cartões de memória</h2>
            {!cartoes.length && <div className="vazio">Nenhum cartão bloqueado. Tudo com backup.</div>}
            {cartoes.map((c) => <div className="linha" key={c.id}><span className="pill p-red">{c.numero}</span><b style={{ fontSize: 13.5, flex: 1 }}>{c.conteudo || 'sem backup'}</b></div>)}
            <Link to="/backups" className="sub" style={{ display: 'block', marginTop: 8 }}>Pegar ou devolver cartão · backups</Link>
          </div>
          <div className="card">
            <h2>Equipe</h2>
            {base.pessoas.map((p) => (
              <div className="linha" key={p.id}><span className="av" style={{ background: p.cor || '#9AA3AF' }}>{iniciais(p.nome)}</span><b style={{ fontSize: 13.5 }}>{p.nome}</b></div>
            ))}
          </div>
        </div>
      </div>
      {aberto && <JobModal job={aberto} {...base} onFechar={() => setAberto(null)} />}
    </>
  )
}

function Aprovar({ onJob }) {
  const pend = useDados(() => supabase.from('jobs').select('*, job_equipe(perfil_id)').eq('status', 'aguardando_aprovacao').order('inicio'), ['jobs']).dados || []
  if (!pend.length) return null
  return (
    <div className="alerta" style={{ background: '#B54708' }}>
      <span className="tag" style={{ color: '#B54708' }}>APROVAR</span>
      <div style={{ flex: 1 }}><b>{pend.length} agendamento(s) com o estúdio inteiro esperando sua aprovação</b><div style={{ fontSize: 13, opacity: .9 }}>{pend.map((j) => `${j.titulo} (${new Date(j.inicio).toLocaleDateString('pt-BR')})`).join(' · ')}</div></div>
      <button className="btn peq" style={{ background: '#fff', color: '#B54708' }} onClick={() => onJob(pend[0])}>Ver</button>
    </div>
  )
}
