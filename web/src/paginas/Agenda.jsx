import { useEffect, useState } from 'react'
import HorariosLivres from '../componentes/HorariosLivres'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { addDias, dataCurta, DIAS, hora, inicioSemana, MESES } from '../util'
import Semana from '../componentes/Semana'
import Mes from '../componentes/Mes'
import DiaAberto from '../componentes/DiaAberto'
import JobModal from '../componentes/JobModal'
import JobParceiro from '../componentes/JobParceiro'
import LembreteParceiro from '../componentes/LembreteParceiro'
import { CompromissoSolaira, RecadosParceiro } from '../componentes/ParceiroExtras'
import { ConviteAvisos } from '../componentes/Notificacoes'
import { useSessao } from '../sessao'

export function useBase() {
  const espacos = useDados(() => supabase.from('espacos').select('*').order('ordem'), ['espacos']).dados || []
  const clientes = useDados(() => supabase.from('clientes').select('id,nome').order('nome'), ['clientes']).dados || []
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor,papel').neq('papel', 'pendente').not('papel', 'in', '(telao,cliente,parceiro)').eq('ativo', true).order('nome'), ['perfis']).dados || []
  return { espacos, clientes, pessoas }
}

// celular: o calendário começa no dia de hoje e as setas andam uma semana por vez
function useCelular() {
  const [cel, setCel] = useState(() => window.innerWidth <= 860)
  useEffect(() => { const m = window.matchMedia('(max-width: 860px)'); const f = () => setCel(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return cel
}
const hojeZero = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }

export default function Agenda() {
  const cel = useCelular()
  const [ancora, setAncora] = useState(hojeZero)
  const [modo, setModoBruto] = useState(() => { try { return localStorage.getItem('agenda-modo') || (window.innerWidth <= 860 ? 'mes' : 'semana') } catch { return 'semana' } })
  const setModo = (m) => { setModoBruto(m); try { localStorage.setItem('agenda-modo', m) } catch {} }
  const [inicio, setInicio] = useState(inicioSemana())
  const [ref, setRef] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const { parceiro, parceriaAte, gestao } = useSessao()
  const [livres, setLivres] = useState(false)
  const [aberto, setAberto] = useState(null)
  const [vendo, setVendo] = useState(null)
  const iniMes = cel ? ancora : inicioSemana(ref)
  const iniSem = cel ? ancora : inicio
  const de = modo === 'mes' ? iniMes : iniSem
  const fim = addDias(de, modo === 'mes' ? 42 : 7)
  const base = useBase()
  const { dados: jobs } = useDados(
    () => parceiro ? supabase.rpc('agenda_ocupacao', { de: de.toISOString(), ate: fim.toISOString() }) : supabase.from('jobs').select('*, job_equipe(perfil_id)').neq('status', 'cancelado').lt('inicio', fim.toISOString()).gt('fim', de.toISOString()).order('inicio'),
    ['jobs'], [de.getTime(), modo, parceiro])
  // marcos da parceria no calendário do parceiro: último dia para agendar e fim da parceria
  const marcos = parceiro && parceriaAte ? (() => {
    const [a, m, d] = parceriaAte.split('-').map(Number)
    return [
      { id: 'marco-ultimo', especial: 'ultimo', titulo: 'Último dia para agendar', inicio: new Date(a, m - 1, d, 8).toISOString(), fim: new Date(a, m - 1, d, 9).toISOString(), meu: true, tipo: 'outro', espaco_id: null, salas_extras: [], equipamentos: [] },
      { id: 'marco-fim', especial: 'fim', titulo: 'Fim da parceria · retire seus equipamentos do estúdio', inicio: new Date(a, m - 1, d + 1, 9).toISOString(), fim: new Date(a, m - 1, d + 1, 18).toISOString(), meu: true, tipo: 'outro', espaco_id: null, salas_extras: [], equipamentos: [] },
    ].filter((x) => new Date(x.inicio) < fim && new Date(x.fim) > de)
  })() : []
  const jobsVis = jobs ? [...jobs, ...marcos] : jobs
  const [marco, setMarco] = useState(null)
  const [dia, setDia] = useState(null)
  const novoEm = (ini) => setAberto({ inicio: ini.toISOString(), fim: new Date(ini.getTime() + 2 * 3600000).toISOString() })
  // parceiro edita os próprios; nos da Solaira só vê horário, salas, equipamentos e o aviso
  const abrir = (j) => { if (j.especial) setMarco(j); else if (!parceiro || j.meu) setAberto(j); else setVendo(j) }

  const ult = addDias(iniSem, 6)
  const titulo = cel ? (modo === 'mes' ? `${dataCurta(ancora)} a ${dataCurta(addDias(ancora, 41))}` : `${ancora.getDate()}${ancora.getMonth() !== ult.getMonth() ? ' de ' + MESES[ancora.getMonth()] : ''} a ${ult.getDate()} de ${MESES[ult.getMonth()]}`) : modo === 'mes' ? `${MESES[ref.getMonth()][0].toUpperCase() + MESES[ref.getMonth()].slice(1)} de ${ref.getFullYear()}` : `${inicio.getDate()}${inicio.getMonth() !== ult.getMonth() ? ' de ' + MESES[inicio.getMonth()] : ''} a ${ult.getDate()} de ${MESES[ult.getMonth()]}`
  const voltar = () => cel ? setAncora(addDias(ancora, -7)) : (modo === 'mes' ? setRef(new Date(ref.getFullYear(), ref.getMonth() - 1, 1)) : setInicio(addDias(inicio, -7)))
  const avancar = () => cel ? setAncora(addDias(ancora, 7)) : (modo === 'mes' ? setRef(new Date(ref.getFullYear(), ref.getMonth() + 1, 1)) : setInicio(addDias(inicio, 7)))
  const irHoje = () => { setAncora(hojeZero()); const d = new Date(); setInicio(inicioSemana(d)); setRef(new Date(d.getFullYear(), d.getMonth(), 1)) }
  const verSemana = (d) => { if (cel) { const x = new Date(d); x.setHours(0, 0, 0, 0); setAncora(x) } setInicio(inicioSemana(d)); setModo('semana') }
  const mudarModo = (m) => { if (cel) return setModo(m); if (m === 'mes') setRef(new Date(inicio.getFullYear(), addDias(inicio, 3).getMonth(), 1)); else if (modo === 'mes') { const h = new Date(); setInicio(inicioSemana(h.getMonth() === ref.getMonth() && h.getFullYear() === ref.getFullYear() ? h : ref)) } setModo(m) }
  // os cartões grandes saem 24h depois que o evento acabou (continuam no calendário)
  const corte = Date.now() - 86400000
  const cartoes = (jobs || []).filter((j) => j.tipo !== 'pessoal' && base.espacos.find((e) => e.id === j.espaco_id)?.tipo !== 'pessoal' && new Date(j.fim) > corte && (!parceiro || j.meu))

  return (
    <>
      {parceiro && <RecadosParceiro />}
      {parceiro && <ConviteAvisos />}
      {parceiro && <LembreteParceiro />}
      <div className="topo">
        <div><div className="sub">Agendamentos do estúdio</div><h1>{titulo}</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div className="seg">{[['semana', 'Semana'], ['mes', 'Mês']].map(([k, n]) => <button key={k} className={'btn peq ' + (modo === k ? '' : 'sec')} onClick={() => mudarModo(k)}>{n}</button>)}</div>
          {!cel && <button className="btn sec" onClick={voltar} aria-label={modo === 'mes' ? 'Mês anterior' : 'Semana anterior'}>‹</button>}
          <button className="btn sec" onClick={irHoje}>Hoje</button>
          {!cel && <button className="btn sec" onClick={avancar} aria-label={modo === 'mes' ? 'Próximo mês' : 'Próxima semana'}>›</button>}
          {gestao && !parceiro && <button className="btn sec" onClick={() => setLivres(true)}>Horários livres</button>}
          <button className="btn" onClick={() => setAberto({})}>+ Agendar</button>
        </div>
      </div>
      {cel && <ListaCelular ancora={ancora} jobs={jobsVis || []} espacos={base.espacos} onJob={abrir} />}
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
        {cel && <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <button className="btn sec" onClick={voltar} aria-label="Semana anterior">‹ Semana</button>
          <b style={{ fontSize: 13.5, textAlign: 'center' }}>{titulo}</b>
          <button className="btn sec" onClick={avancar} aria-label="Próxima semana">Semana ›</button>
        </div>}
        {modo === 'mes' ? <Mes limite={parceiro ? parceriaAte : null} inicio={iniMes} mes={cel ? null : ref.getMonth()} jobs={jobsVis || []} espacos={base.espacos} onJob={abrir} onDia={setDia} onNovo={(ini) => setAberto({ inicio: ini.toISOString(), fim: new Date(ini.getTime() + 2 * 3600000).toISOString() })} /> : <Semana inicio={iniSem} jobs={jobsVis || []} tarefas={[]} espacos={base.espacos} onJob={abrir} onDia={setDia} onNovo={(ini) => setAberto({ inicio: ini.toISOString(), fim: new Date(ini.getTime() + 2 * 3600000).toISOString() })} />}
      </div>
      {marco && <div className="modal-fundo" onClick={() => setMarco(null)}><div className="modal" style={{ width: 'min(440px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="sub">{new Date(marco.inicio).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</div>
        <h2>{marco.especial === 'fim' ? 'Fim da parceria' : 'Último dia para agendar'}</h2>
        <div className="sub" style={{ fontSize: 14 }}>{marco.especial === 'fim' ? 'Neste dia termina a parceria de utilização do espaço. Retire seus equipamentos do estúdio.' : 'Agendamentos são possíveis até este dia.'}</div>
        <div className="acoes"><button className="btn sec" onClick={() => setMarco(null)}>Fechar</button></div>
      </div></div>}
      {dia && <DiaAberto dia={dia} jobs={jobsVis || []} espacos={base.espacos} parceiro={parceiro} onJob={abrir} onNovo={novoEm} onSemana={verSemana} onFechar={() => setDia(null)} />}
      {livres && <HorariosLivres espacos={base.espacos} onFechar={() => setLivres(false)} />}
      {vendo && <CompromissoSolaira j={vendo} espacos={base.espacos} onFechar={() => setVendo(null)} />}
      {aberto && (parceiro ? <JobParceiro job={aberto} espacos={base.espacos} onFechar={() => setAberto(null)} /> : <JobModal job={aberto} {...base} onFechar={() => setAberto(null)} />)}
    </>
  )
}


// Celular: o calendário em cores dá a visão geral; aqui embaixo vem o que está agendado, dia a dia, com hora, nome e local
const DIAS_EXT = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
function ListaCelular({ ancora, jobs, espacos, onJob }) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const dias = Array.from({ length: 7 }, (_, i) => addDias(ancora, i))
  const lista = dias.map((d) => ({
    d, itens: jobs.filter((j) => !j.especial && new Date(j.inicio) >= d && new Date(j.inicio) < addDias(d, 1)).sort((a, b) => new Date(a.inicio) - new Date(b.inicio)),
  })).filter((x) => x.itens.length)
  return (
    <div className="card" aria-label="O que está agendado" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <b>O que está agendado · próximos 7 dias</b>
      {!lista.length && <div className="vazio">Nada agendado neste período.</div>}
      {lista.map(({ d, itens }) => (
        <div key={+d} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="sub" style={{ fontWeight: 700, textTransform: 'capitalize' }}>{+d === +hoje ? 'Hoje' : DIAS_EXT[d.getDay()]} · {dataCurta(d)}</div>
          {itens.map((j) => {
            const esp = espacos.find((e) => e.id === j.espaco_id)
            return (
              <button key={j.id} type="button" className="ev-card" onClick={() => onJob(j)} style={{ borderLeft: `4px solid ${esp?.cor || '#D9488A'}`, padding: '10px 12px' }}>
                <div style={{ minWidth: 0 }}>
                  <b style={{ fontSize: 14.5, whiteSpace: 'normal' }}>{j.titulo}</b>
                  <div className="sub">{j.montagem_inicio && new Date(j.montagem_inicio) < new Date(j.inicio) ? `montagem ${hora(j.montagem_inicio)} · ` : ''}{hora(j.inicio)}–{hora(j.fim)}{(j.local_externo || esp?.nome) ? ` · ${j.local_externo || esp.nome}` : ''}</div>
                </div>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
