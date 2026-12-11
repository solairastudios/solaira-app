import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { addDias, DIAS, hora, inicioSemana, MESES } from '../util'
import Semana from '../componentes/Semana'
import Mes from '../componentes/Mes'
import JobModal from '../componentes/JobModal'
import JobParceiro from '../componentes/JobParceiro'
import { CompromissoSolaira, RecadosParceiro } from '../componentes/ParceiroExtras'
import { useSessao } from '../sessao'

export function useBase() {
  const espacos = useDados(() => supabase.from('espacos').select('*').order('ordem'), ['espacos']).dados || []
  const clientes = useDados(() => supabase.from('clientes').select('id,nome').order('nome'), ['clientes']).dados || []
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor,papel').neq('papel', 'pendente').neq('papel', 'telao').eq('ativo', true).order('nome'), ['perfis']).dados || []
  return { espacos, clientes, pessoas }
}

export default function Agenda() {
  const [modo, setModoBruto] = useState(() => { try { return localStorage.getItem('agenda-modo') || 'semana' } catch { return 'semana' } })
  const setModo = (m) => { setModoBruto(m); try { localStorage.setItem('agenda-modo', m) } catch {} }
  const [inicio, setInicio] = useState(inicioSemana())
  const [ref, setRef] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const { parceiro } = useSessao()
  const [aberto, setAberto] = useState(null)
  const [vendo, setVendo] = useState(null)
  const iniMes = inicioSemana(ref)
  const de = modo === 'mes' ? iniMes : inicio
  const fim = addDias(de, modo === 'mes' ? 42 : 7)
  const base = useBase()
  const { dados: jobs } = useDados(
    () => parceiro ? supabase.rpc('agenda_ocupacao', { de: de.toISOString(), ate: fim.toISOString() }) : supabase.from('jobs').select('*, job_equipe(perfil_id)').neq('status', 'cancelado').lt('inicio', fim.toISOString()).gt('fim', de.toISOString()).order('inicio'),
    ['jobs'], [de.getTime(), modo, parceiro])
  // parceiro edita os próprios; nos da Solaira só vê horário, salas, equipamentos e o aviso
  const abrir = (j) => { if (!parceiro || j.meu) setAberto(j); else setVendo(j) }

  const ult = addDias(inicio, 6)
  const titulo = modo === 'mes' ? `${MESES[ref.getMonth()][0].toUpperCase() + MESES[ref.getMonth()].slice(1)} de ${ref.getFullYear()}` : `${inicio.getDate()}${inicio.getMonth() !== ult.getMonth() ? ' de ' + MESES[inicio.getMonth()] : ''} a ${ult.getDate()} de ${MESES[ult.getMonth()]}`
  const voltar = () => (modo === 'mes' ? setRef(new Date(ref.getFullYear(), ref.getMonth() - 1, 1)) : setInicio(addDias(inicio, -7)))
  const avancar = () => (modo === 'mes' ? setRef(new Date(ref.getFullYear(), ref.getMonth() + 1, 1)) : setInicio(addDias(inicio, 7)))
  const irHoje = () => { const d = new Date(); setInicio(inicioSemana(d)); setRef(new Date(d.getFullYear(), d.getMonth(), 1)) }
  const verSemana = (d) => { setInicio(inicioSemana(d)); setModo('semana') }
  const mudarModo = (m) => { if (m === 'mes') setRef(new Date(inicio.getFullYear(), addDias(inicio, 3).getMonth(), 1)); else if (modo === 'mes') { const h = new Date(); setInicio(inicioSemana(h.getMonth() === ref.getMonth() && h.getFullYear() === ref.getFullYear() ? h : ref)) } setModo(m) }
  // os cartões grandes saem 24h depois que o evento acabou (continuam no calendário)
  const corte = Date.now() - 86400000
  const cartoes = (jobs || []).filter((j) => j.tipo !== 'pessoal' && base.espacos.find((e) => e.id === j.espaco_id)?.tipo !== 'pessoal' && new Date(j.fim) > corte && (!parceiro || j.meu))

  return (
    <>
      {parceiro && <RecadosParceiro />}
      <div className="topo">
        <div><div className="sub">Agendamentos do estúdio</div><h1>{titulo}</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div className="seg">{[['semana', 'Semana'], ['mes', 'Mês']].map(([k, n]) => <button key={k} className={'btn peq ' + (modo === k ? '' : 'sec')} onClick={() => mudarModo(k)}>{n}</button>)}</div>
          <button className="btn sec" onClick={voltar} aria-label={modo === 'mes' ? 'Mês anterior' : 'Semana anterior'}>‹</button>
          <button className="btn sec" onClick={irHoje}>Hoje</button>
          <button className="btn sec" onClick={avancar} aria-label={modo === 'mes' ? 'Próximo mês' : 'Próxima semana'}>›</button>
          <button className="btn" onClick={() => setAberto({})}>+ Agendar</button>
        </div>
      </div>
      <div className="ev-lista">
        {!cartoes.length && <div className="vazio">Nenhum evento {modo === 'mes' ? 'a caminho neste mês' : 'a caminho nesta semana'}. Clique no calendário para agendar.</div>}
        {cartoes.map((j) => {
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
        {base.espacos.filter((e) => !parceiro || e.tipo === 'sala').map((e) => <span key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}><i style={{ width: 11, height: 11, borderRadius: 3, background: e.cor }} />{e.nome}</span>)}
      </div>
      <div className="card">
        {modo === 'mes' ? <Mes inicio={iniMes} mes={ref.getMonth()} jobs={jobs || []} espacos={base.espacos} onJob={abrir} onDia={verSemana} onNovo={(ini) => setAberto({ inicio: ini.toISOString(), fim: new Date(ini.getTime() + 2 * 3600000).toISOString() })} /> : <Semana inicio={inicio} jobs={jobs || []} tarefas={[]} espacos={base.espacos} onJob={abrir} onNovo={(ini) => setAberto({ inicio: ini.toISOString(), fim: new Date(ini.getTime() + 2 * 3600000).toISOString() })} />}
      </div>
      {vendo && <CompromissoSolaira j={vendo} espacos={base.espacos} onFechar={() => setVendo(null)} />}
      {aberto && (parceiro ? <JobParceiro job={aberto} espacos={base.espacos} onFechar={() => setAberto(null)} /> : <JobModal job={aberto} {...base} onFechar={() => setAberto(null)} />)}
    </>
  )
}
