import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { addDias, DIAS, hora, inicioSemana, MESES } from '../util'
import Semana from '../componentes/Semana'
import JobModal from '../componentes/JobModal'

export function useBase() {
  const espacos = useDados(() => supabase.from('espacos').select('*').order('ordem'), ['espacos']).dados || []
  const clientes = useDados(() => supabase.from('clientes').select('id,nome').order('nome'), ['clientes']).dados || []
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor,papel').neq('papel', 'pendente').neq('papel', 'telao').eq('ativo', true).order('nome'), ['perfis']).dados || []
  return { espacos, clientes, pessoas }
}

export default function Agenda() {
  const [inicio, setInicio] = useState(inicioSemana())
  const [aberto, setAberto] = useState(null)
  const fim = addDias(inicio, 7)
  const base = useBase()
  const { dados: jobs } = useDados(
    () => supabase.from('jobs').select('*, job_equipe(perfil_id)').neq('status', 'cancelado').lt('inicio', fim.toISOString()).gt('fim', inicio.toISOString()).order('inicio'),
    ['jobs'], [inicio.getTime()])
  const { dados: tarefas } = useDados(
    () => supabase.from('tarefas').select('*').gte('prazo', inicio.toISOString()).lt('prazo', fim.toISOString()),
    ['tarefas'], [inicio.getTime()])

  const ult = addDias(inicio, 6)
  const titulo = `${inicio.getDate()}${inicio.getMonth() !== ult.getMonth() ? ' de ' + MESES[inicio.getMonth()] : ''} a ${ult.getDate()} de ${MESES[ult.getMonth()]}`

  return (
    <>
      <div className="topo">
        <div><div className="sub">Agendamentos do estúdio</div><h1>{titulo}</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sec" onClick={() => setInicio(addDias(inicio, -7))} aria-label="Semana anterior">‹</button>
          <button className="btn sec" onClick={() => setInicio(inicioSemana())}>Hoje</button>
          <button className="btn sec" onClick={() => setInicio(addDias(inicio, 7))} aria-label="Próxima semana">›</button>
          <button className="btn" onClick={() => setAberto({})}>+ Novo job</button>
        </div>
      </div>
      <div className="ev-lista">
        {!(jobs || []).filter((j) => j.tipo !== 'pessoal' && base.espacos.find((e) => e.id === j.espaco_id)?.tipo !== 'pessoal').length && <div className="vazio">Nenhum evento nesta semana. Clique num horário do calendário para agendar.</div>}
        {(jobs || []).filter((j) => j.tipo !== 'pessoal' && base.espacos.find((e) => e.id === j.espaco_id)?.tipo !== 'pessoal').map((j) => {
          const d = new Date(j.inicio)
          const esp = base.espacos.find((e) => e.id === j.espaco_id)
          const extras = (j.salas_extras || []).map((x) => base.espacos.find((e) => e.id === x)?.nome).filter(Boolean)
          return (
            <button key={j.id} className="ev-card" onClick={() => setAberto(j)} style={{ borderLeft: `3px solid ${esp?.cor || '#D9488A'}` }}>
              <div className="ev-data"><small>{DIAS[d.getDay()]}</small><b>{d.getDate()}</b></div>
              <div style={{ minWidth: 0 }}>
                <b style={{ fontSize: 15 }}>{j.titulo}</b>
                <div className="sub">{j.montagem_inicio ? `montagem ${hora(j.montagem_inicio)} · ` : ''}{hora(j.inicio)}–{hora(j.fim)}</div>
                <div className="sub">{j.local_externo || esp?.nome}{extras.length ? ` · também usa ${extras.join(' e ')}` : ''}</div>
                {j.equipe_toda && <span className="pill" style={{ background: '#D9488A', color: '#fff', marginTop: 6 }}>EQUIPE TODA</span>}
              </div>
            </button>
          )
        })}
      </div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5, fontWeight: 600, color: 'var(--muted2)' }}>
        {base.espacos.map((e) => <span key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><i style={{ width: 11, height: 11, borderRadius: 3, background: e.cor }} />{e.nome}</span>)}
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><i style={{ width: 11, height: 11, borderRadius: 3, background: '#E8C547' }} />Rotina</span>
      </div>
      <div className="card">
        <Semana inicio={inicio} jobs={jobs || []} tarefas={tarefas || []} espacos={base.espacos} onJob={setAberto} onNovo={(ini) => setAberto({ inicio: ini.toISOString(), fim: new Date(ini.getTime() + 2 * 3600000).toISOString() })} />
      </div>
      {aberto && <JobModal job={aberto} {...base} onFechar={() => setAberto(null)} />}
    </>
  )
}
