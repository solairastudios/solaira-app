import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { addDias, inicioSemana, MESES } from '../util'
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
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5, fontWeight: 600, color: '#4A5463' }}>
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
