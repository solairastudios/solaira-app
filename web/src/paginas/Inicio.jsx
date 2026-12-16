import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { addDias, dataCurta, dataLonga, DIAS, hora, iniciais, mapa } from '../util'
import JobModal, { APOIO } from '../componentes/JobModal'
import Checklist from '../componentes/Checklist'
import { useOnline, ondeOnline } from '../componentes/Online'
import { useBase } from './Agenda'
import { PosCard, usePosProducao } from '../componentes/PosProducao'
import { AlertaOrcamentos } from '../componentes/OrcamentoGestao'
import { Conquistas, Metas } from '../componentes/Conquistas'
import { Concluir, Delegar, NovaDemanda, PedidosParaMim, usePessoas } from '../componentes/Delegar'
import TarefaModal from '../componentes/TarefaModal'
import { ConviteAvisos } from '../componentes/Notificacoes'
import LiberarAcesso from '../componentes/LiberarAcesso'
import PedidosTeatro, { jobDoPedido } from '../componentes/PedidosTeatro'
import PainelDemandas from '../componentes/Demandas'
import { PendenciasAcustica } from '../componentes/TermoAcustica'
import FaturaLocacao from '../componentes/FaturaLocacao'
import Incentivo from '../componentes/Incentivo'
import FecharEvento, { AvisoFechamento } from '../componentes/FecharEvento'

// Fechar o evento fica guardado, mas desligado até a parte financeira estar definida
const FECHAR_EVENTO = false
import { BotaoDespesa } from '../componentes/Despesa'
import EventoModal from '../componentes/EventoModal'
import { BotaoCampo } from '../componentes/Campo'
import { usePolitica, guarda } from './Backups'

export function useAlertas() {
  const cartoes = useDados(() => supabase.from('cartoes').select('*').eq('status', 'sem_backup'), ['cartoes']).dados || []
  const atrasadas = (useDados(() => supabase.from('tarefas').select('*, perfis:responsavel_id(nome), bloqueio:depende_de(status)').in('status', ['a_fazer', 'fazendo', 'aguardando']).lt('prazo', new Date().toISOString()).order('prazo'), ['tarefas']).dados || []).filter((t) => !t.bloqueio || t.bloqueio.status === 'feita')
  const materiais = useDados(() => supabase.from('materiais').select('*, jobs(fim), responsavel:responsavel_id(nome)').in('status', ['pendente', 'nao_definido']), ['materiais']).dados || []
  const fim7 = new Date(Date.now() + 8 * 86400000).toISOString()
  const comEquip = useDados(() => supabase.from('jobs').select('id,titulo,inicio,fim,montagem_inicio,equipamentos').neq('status', 'cancelado').not('equipamentos', 'eq', '{}').gt('fim', new Date().toISOString()).lt('inicio', fim7).order('inicio'), ['jobs'], [fim7.slice(0, 10)]).dados || []
  const equipsLista = useDados(() => supabase.from('equipamentos').select('id,nome,situacao,fora_destino'), ['equipamentos']).dados || []
  const choquesEquip = []
  for (const j of comEquip) for (const id of (j.equipamentos || [])) {
    const e = equipsLista.find((x) => x.id === id); if (!e) continue
    const outro = comEquip.find((k) => k.id !== j.id && (k.equipamentos || []).includes(id) && new Date(k.inicio) < new Date(j.fim) && new Date(k.fim) > new Date(j.montagem_inicio || j.inicio) && new Date(k.inicio) <= new Date(j.inicio))
    if (outro) choquesEquip.push({ link: '/equipamentos', tag: 'EQUIPAMENTO', titulo: `${e.nome} não vai estar em "${j.titulo}"`, sub: `Está reservado para "${outro.titulo}" no mesmo horário · ${dataCurta(j.inicio)} ${hora(j.inicio)}` })
    else if (e.situacao === 'fora' && new Date(j.inicio) - Date.now() < 3 * 86400000) choquesEquip.push({ link: '/equipamentos', tag: 'EQUIPAMENTO', titulo: `${e.nome} está fora do estúdio`, sub: `Precisa voltar antes de "${j.titulo}" · ${dataCurta(j.inicio)} ${hora(j.inicio)}${e.fora_destino ? ' · está em ' + e.fora_destino : ''}` })
  }
  const campo = useDados(() => supabase.from('tarefas').select('id,titulo,descricao,criado_em').eq('categoria', 'campo').neq('status', 'feita').order('criado_em', { ascending: false }), ['tarefas']).dados || []
  const guardaLista = useDados(() => supabase.from('materiais').select('id,titulo,guardar_ate,cliente_avisado_em,apagado_em,jobs(titulo)').not('guardar_ate', 'is', null).is('apagado_em', null), ['materiais']).dados || []
  const polG = usePolitica()
  const guardaAlertas = guardaLista.map((m) => ({ m, g: guarda(m, polG) })).filter((x) => x.g?.avisar || x.g?.liberar)
    const semLocal = materiais.filter((m) => !m.hd && !m.link_drive && (!m.jobs?.fim || new Date(m.jobs.fim) < new Date(Date.now() - 86400000)))
  const alertas = [
    ...campo.map((t) => ({ tarefa: t.id, tag: /^Urgente: /.test(t.titulo) ? 'URGENTE · TODOS' : 'EM CAMPO', titulo: t.titulo.replace(/^(Resolver em campo|Urgente): /, ''), sub: `${t.descricao || ''} · ${hora(t.criado_em)}` })),
    ...choquesEquip,
    ...cartoes.map((c) => ({ link: '/backups', tag: 'NÃO FORMATAR', titulo: `Cartão ${c.numero} com material sem backup${c.conteudo ? ' · ' + c.conteudo : ''}`, sub: 'Bloqueado até o material ir para o HD · informe em Backups e cartões' })),
    ...guardaAlertas.map(({ m, g }) => ({ tag: g.avisar ? 'AVISAR CLIENTE' : 'PODE LIBERAR', titulo: `${m.titulo}${m.jobs?.titulo && !m.titulo.includes(m.jobs.titulo) ? ' · ' + m.jobs.titulo : ''}`, sub: g.avisar ? `${g.txt.replace(' · avisar o cliente', '')} · avise antes de remover do HD/Drive` : 'Cliente já foi avisado e o prazo acabou · registre a remoção em Backups', link: '/backups' })),
    ...materiais.filter((m) => m.status === 'nao_definido').map((m) => ({ tag: 'NÃO SABEMOS ONDE ESTÁ', titulo: m.titulo, sub: 'Material marcado como perdido de vista · quem souber, responda em Backups e cartões', link: '/backups' })),
    ...semLocal.filter((m) => m.status === 'pendente').map((m) => ({ tag: 'ONDE ESTÁ?', titulo: `Informar onde está: ${m.titulo}`, sub: `Qual HD ou link do Drive?${m.responsavel?.nome ? ' · ' + m.responsavel.nome : ''} · responda em Backups e cartões`, link: '/backups' })),
    ...atrasadas.map((t) => ({ tarefa: t.id, tag: 'ATRASADO', titulo: t.titulo, sub: `prazo ${dataCurta(t.prazo)} ${hora(t.prazo)}${t.perfis?.nome ? ' · ' + t.perfis.nome : ''}` })),
  ]
  return { alertas, cartoes, atrasadas, materiais }
}

export default function Inicio() {
  const { perfil, gestao, admin } = useSessao()
  const [aberto, setAberto] = useState(null)
  const [i, setI] = useState(0)
  const hoje0 = new Date(); hoje0.setHours(0, 0, 0, 0)
  const amanha = addDias(hoje0, 1)
  const fim7 = addDias(hoje0, 8)
  const base = useBase()
  const online = useOnline()
  const { alertas, atrasadas } = useAlertas()
  const jobs = useDados(() => supabase.from('jobs').select('*, clientes(nome), espacos(nome,cor,tipo), job_equipe(perfil_id), tarefas!tarefas_job_id_fkey(titulo,prazo,categoria,status)').neq('status', 'cancelado').lt('inicio', fim7.toISOString()).gt('fim', hoje0.toISOString()).order('inicio'), ['jobs', 'tarefas']).dados || []
  const emUso = useDados(() => supabase.from('cartoes').select('numero,status,responsavel:responsavel_id(nome)').neq('status', 'livre').order('numero'), ['cartoes']).dados || []
  const fora = useDados(() => supabase.from('equipamentos').select('nome,fora_destino').eq('situacao', 'fora'), ['equipamentos']).dados || []
  const orcs = useDados(() => gestao ? supabase.from('orcamentos').select('pedido_em').in('status', ['pedido', 'montando']).order('pedido_em') : Promise.resolve({ data: [] }), ['orcamentos'], [gestao]).dados || []
  const minhasTodas = (useDados(() => supabase.from('tarefas').select('*, bloqueio:depende_de(status)').eq('responsavel_id', perfil.id).in('status', ['a_fazer', 'fazendo', 'aguardando']).order('prazo', { nullsFirst: false }), ['tarefas'], [perfil.id]).dados || []).filter((t) => !t.bloqueio || t.bloqueio.status === 'feita')
  const minhas = minhasTodas.slice(0, 5)
  const minhasAtrasadas = minhasTodas.filter((t) => t.prazo && new Date(t.prazo) < new Date()).length
  const minhasHoje = minhasTodas.filter((t) => t.prazo && new Date(t.prazo) < amanha).length
  const pos = usePosProducao().filter((g) => g.aberta)
  const pessoas = usePessoas()
  const [demanda, setDemanda] = useState(false)
  const [tarefa, setTarefa] = useState(null)
  const [pedidoJob, setPedidoJob] = useState(null)
  const [fechando, setFechando] = useState(null)
  const navegar = useNavigate()
  const [evento, setEvento] = useState(null)
  const semDono = useDados(() => gestao ? supabase.from('tarefas').select('*, jobs!tarefas_job_id_fkey(titulo), bloqueio:depende_de(status)').is('responsavel_id', null).neq('status', 'feita').order('prazo', { nullsFirst: false }).limit(20) : Promise.resolve({ data: [] }), ['tarefas'], [gestao]).dados || []
  const semDonoLivres = semDono.filter((t) => !t.bloqueio || t.bloqueio.status === 'feita')

  const ePessoal = (j) => j.tipo === 'pessoal' || j.espacos?.tipo === 'pessoal'
  const trabalho = jobs.filter((j) => !ePessoal(j))
  const grande = (j) => j.destaque || j.equipe_toda || j.espacos?.tipo === 'externo' || ['podcast', 'evento_externo', 'transmissao'].includes(j.tipo)
  const hojeJobs = trabalho.filter((j) => new Date(j.inicio) < amanha).sort((x, y) => grande(y) - grande(x))
  // destaque grande só para quem está escalado (ou quando é equipe toda)
  const escalado = (j) => j.equipe_toda || (j.job_equipe || []).some((e) => e.perfil_id === perfil.id)
  const meus = trabalho.filter(escalado).sort((x, y) => (new Date(x.inicio) < amanha) === (new Date(y.inicio) < amanha) ? grande(y) - grande(x) || new Date(x.inicio) - new Date(y.inicio) : (new Date(y.inicio) < amanha) - (new Date(x.inicio) < amanha))
  const destaque = meus[0]
  const camarim = base.espacos.find((e) => /camarim/i.test(e.nome))
  const camarimOcupado = destaque && camarim && jobs.find((j) => j.id !== destaque.id && j.espaco_id === camarim.id && new Date(j.inicio) < new Date(destaque.fim) && new Date(j.fim) > new Date(destaque.montagem_inicio || destaque.inicio))
  const mostraApoio = !!destaque && (destaque.espacos?.tipo === 'sala' || destaque.apoio?.length > 0)
  const eHoje = destaque && new Date(destaque.inicio) < amanha
  const separar = destaque?.tarefas?.filter((t) => /separar/i.test(t.titulo)).sort((a, b) => a.prazo?.localeCompare(b.prazo))[0]
  const salas = base.espacos.filter((e) => e.tipo === 'sala' && !e.nome.startsWith('Estúdio inteiro'))
  const arrumar = useDados(() => supabase.from('tarefas').select('id,espaco_id,prazo,jobs!tarefas_job_id_fkey(salas_extras),resp:responsavel_id(nome)').not('espaco_id', 'is', null).neq('status', 'feita'), ['tarefas']).dados || []
  const proximos = jobs.filter((j) => new Date(j.inicio) >= amanha).slice(0, 6)
  const onlineLista = base.pessoas.filter((p) => online[p.id])

  const a = alertas[i % Math.max(1, alertas.length)]
  async function excluirAlerta(a) {
    if (!window.confirm(`Excluir esta tarefa?\n\n${a.titulo}\n\nEla some do sistema e não dá para desfazer.`)) return
    const { error } = await supabase.from('tarefas').delete().eq('id', a.tarefa)
    if (error) window.alert('Não foi possível excluir: ' + error.message)
  }
  async function concluir(t) { await supabase.from('tarefas').update({ status: 'feita', concluida_em: new Date().toISOString() }).eq('id', t.id) }
  const DESTINO = { 'Cartões em uso': '/backups', 'Equipamentos fora': '/equipamentos', 'Tarefas atrasadas': '/tarefas', 'Orçamentos esperando': '/orcamentos' }
  const tile = (rot, val, sub, cor) => <div className={'card kpi' + (DESTINO[rot] ? ' kpi-clicavel' : '')} role={DESTINO[rot] ? 'link' : undefined} tabIndex={DESTINO[rot] ? 0 : undefined} onClick={() => DESTINO[rot] && navegar(DESTINO[rot])} onKeyDown={(e) => e.key === 'Enter' && DESTINO[rot] && navegar(DESTINO[rot])}><span>{rot}</span>{typeof val === 'object' ? val : <b style={{ color: cor }}>{val}</b>}<small>{sub}</small></div>

  return (
    <>
      <div className="topo">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, letterSpacing: 5, fontWeight: 600 }}>SOLAIRA STUDIOS</span>
          <span className="sub">{dataLonga()}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {onlineLista.length > 0 && <span className="sub" style={{ fontWeight: 700, letterSpacing: 1 }}>ONLINE</span>}
          {onlineLista.map((p) => <span key={p.id} className="av" title={`${p.nome} · online ${ondeOnline(online[p.id])}`} style={{ background: p.cor || '#6B7280', position: 'relative', width: 30, height: 30, fontSize: 11 }}>{iniciais(p.nome)}<i style={{ position: 'absolute', right: -1, bottom: -1, width: 10, height: 10, borderRadius: '50%', background: '#12B76A', border: '2px solid var(--bg)' }} /></span>)}
          {gestao && <Link className="btn sec" to="/telao" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Modo telão</Link>}
          {gestao && <button className="btn sec" onClick={() => setDemanda(true)}>+ Demanda</button>}
          <BotaoDespesa />
          <button className="btn" onClick={() => setAberto({})}>+ Agendar</button>
        </div>
      </div>

      <Incentivo />
      <PedidosTeatro onCriar={(p) => setPedidoJob(p)} onAbrirJob={async (id) => { const { data } = await supabase.from('jobs').select('*').eq('id', id).maybeSingle(); if (data) setAberto(data) }} />
      <PainelDemandas onAbrirJob={async (id) => { const { data } = await supabase.from('jobs').select('*').eq('id', id).maybeSingle(); if (data) setAberto(data) }} />
      {FECHAR_EVENTO && <AvisoFechamento onAbrir={setFechando} />}
      {admin && <LiberarAcesso />}
      {gestao && <Aprovar onJob={setAberto} admin={admin} />}
      <BotaoCampo grande />
      <ConviteAvisos />
      {gestao && <FaturaLocacao />}
      {gestao && <PendenciasAcustica />}
      <PedidosParaMim />
      <AlertaOrcamentos />
      {a && (
        <div className={'alerta' + (a.link || a.tarefa ? ' alerta-clicavel' : '')} role={a.link || a.tarefa ? 'button' : undefined} tabIndex={a.link || a.tarefa ? 0 : undefined}
          onClick={() => { if (a.tarefa) setTarefa(a.tarefa); else if (a.link) navegar(a.link) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.click() }}>
          <span className="tag">{a.tag}</span>
          <div style={{ flex: 1, minWidth: 200 }}><b style={{ fontSize: 15 }}>{a.titulo}</b><div style={{ fontSize: 13, opacity: .92 }}>{a.sub}</div></div>
          {gestao && a.tarefa && <button type="button" className="btn peq" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }} onClick={(e) => { e.stopPropagation(); excluirAlerta(a) }}>Excluir</button>}
          {(a.link || a.tarefa) && <span className="btn peq" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}>{a.tarefa ? 'Abrir →' : 'Resolver →'}</span>}
          {alertas.length > 1 && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }} onClick={(e) => e.stopPropagation()}>
              <button className="btn peq" style={{ background: '#fff', color: '#B42318', minWidth: 40 }} onClick={() => setI((i - 1 + alertas.length) % alertas.length)} aria-label="Alerta anterior">‹</button>
              <span style={{ fontSize: 13, fontWeight: 700, minWidth: 54, textAlign: 'center' }}>{(i % alertas.length) + 1} de {alertas.length}</span>
              <button className="btn peq" style={{ background: '#fff', color: '#B42318', minWidth: 40 }} onClick={() => setI((i + 1) % alertas.length)} aria-label="Próximo alerta">›</button>
            </span>
          )}
        </div>
      )}

      {destaque ? (
        <div className="card hero" style={{ padding: 0, overflow: 'hidden', borderColor: (destaque.espacos?.cor || '#D9488A') + '66' }}>
          <div style={{ padding: '18px 22px', background: `linear-gradient(120deg, ${(destaque.espacos?.cor || '#D9488A')}24, transparent 60%)` }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="pill" style={{ background: destaque.espacos?.cor || '#D9488A', color: '#fff' }}>{(destaque.espacos?.tipo === 'externo' ? 'EXTERNO' : destaque.espacos?.nome || '').toUpperCase()} · {eHoje ? 'HOJE' : `${DIAS[new Date(destaque.inicio).getDay()]} ${new Date(destaque.inicio).getDate()}`}</span>
              {grande(destaque) && <span className="pill" style={{ background: '#F4F2EE', color: '#0B0C0E' }}>★ DESTAQUE</span>}
              {destaque.equipe_toda && <span className="pill" style={{ background: 'rgba(255,255,255,.1)', color: '#fff' }}>EQUIPE TODA</span>}
              {destaque.status === 'aguardando_aprovacao' && <span className="pill p-amb">AGUARDANDO APROVAÇÃO</span>}
            </div>
            <button onClick={() => setEvento(destaque.id)} style={{ all: 'unset', cursor: 'pointer', display: 'block', fontSize: 'clamp(22px, 2.2vw, 30px)', fontWeight: 700, letterSpacing: -.6, marginTop: 8 }}>{destaque.titulo}</button>
            <div style={{ fontSize: 15, color: 'var(--muted2)', marginTop: 4 }}>{destaque.local_externo ? <a href={mapa(destaque.local_externo)} target="_blank" rel="noreferrer" style={{ color: 'var(--ink)' }}>{destaque.local_externo}</a> : destaque.espacos?.nome}{destaque.clientes?.nome ? ' · ' + destaque.clientes.nome : ''}</div>
            <button type="button" className="btn peq" style={{ marginTop: 10, background: 'rgba(255,255,255,.12)', color: '#fff' }} onClick={() => setEvento(destaque.id)}>Ver tudo sobre o evento →</button>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              {separar && <Hora rot="SEPARAR" h={hora(separar.prazo)} />}
              {destaque.montagem_inicio && <Hora rot="MONTAGEM" h={hora(destaque.montagem_inicio)} />}
              <Hora rot={eHoje ? 'EVENTO' : 'INÍCIO'} h={hora(destaque.inicio)} forte />
              <Hora rot="FIM" h={hora(destaque.fim)} />
            </div>
            {mostraApoio && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 16 }}>
                <span className="sub" style={{ fontWeight: 700, letterSpacing: 1 }}>APOIO</span>
                {destaque.espacos?.tipo === 'sala' && camarim && <span className={'pill ' + (camarimOcupado ? 'p-red' : 'p-grn')}>Camarim {camarimOcupado ? `ocupado · ${camarimOcupado.titulo}` : 'livre'}</span>}
                {(destaque.apoio || []).map((k) => <span key={k} className="pill p-blu">{APOIO[k] || k}</span>)}
                {!destaque.apoio?.length && <button className="pill p-gry" style={{ border: 0, cursor: 'pointer', font: 'inherit', fontSize: 12 }} onClick={() => setAberto(destaque)}>+ café, coffee break…</button>}
              </div>
            )}
            {hojeJobs.filter((j) => j.id !== destaque.id).length > 0 && <div className="sub" style={{ marginTop: 14 }}>Também hoje: {hojeJobs.filter((j) => j.id !== destaque.id).map((j) => <button key={j.id} className="pill p-gry" style={{ border: 0, cursor: 'pointer', font: 'inherit', fontSize: 12, marginRight: 6 }} onClick={() => setEvento(j.id)}>{grande(j) ? '★ ' : ''}{j.titulo} · {hora(j.inicio)}</button>)}</div>}
          </div>
          <div className="hero-lado">
            <Checklist jobId={destaque.id} compacto />
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: '14px 18px' }}>
          <div className="rotulo" style={{ fontSize: 11 }}>HOJE NO ESTÚDIO</div>
          {!hojeJobs.length && <div className="sub" style={{ marginTop: 4 }}>Nada agendado hoje. Você não está escalado em nenhum evento dos próximos dias.</div>}
          {hojeJobs.map((j) => <button key={j.id} className="linha" onClick={() => setEvento(j.id)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', gap: 10, padding: '6px 0', width: '100%' }}><b style={{ width: 48 }}>{hora(j.inicio)}</b><span style={{ flex: 1 }}>{j.titulo}</span><span className="sub">{j.local_externo || j.espacos?.nome}</span></button>)}
        </div>
      )}

      <div className="kpis">
        {tile('Cartões em uso', <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>{emUso.length ? emUso.map((c) => <span key={c.numero} className={'pill ' + (c.status === 'sem_backup' ? 'p-red' : c.status === 'em_uso' ? 'p-amb' : 'p-blu')}>{c.numero}</span>) : <b>0</b>}</div>, emUso.some((c) => c.status === 'sem_backup') ? 'vermelho = não formatar' : 'nenhum sem backup')}
        {tile('Equipamentos fora', fora.length, fora.length ? [...new Set(fora.map((f) => f.fora_destino).filter(Boolean))].join(' · ') || 'fora do estúdio' : 'tudo no estúdio', fora.length ? 'var(--amber-ink)' : undefined)}
        {tile('Tarefas atrasadas', atrasadas.length, atrasadas.length ? atrasadas[0].titulo : 'tudo em dia', atrasadas.length ? 'var(--red-ink)' : undefined)}
        {gestao ? tile('Orçamentos esperando', orcs.length, orcs.length ? `mais antigo há ${Math.floor((Date.now() - new Date(orcs[0].pedido_em)) / 3600000)} h` : 'nenhum esperando', orcs.length ? 'var(--red-ink)' : undefined)
          : tile('Jobs nos próximos dias', trabalho.length, 'sem contar pessoais')}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <div className="card">
          <h2 className="rotulo">No estúdio hoje</h2>
          {salas.map((s) => {
            const js = jobs.filter((j) => (j.espaco_id === s.id || (j.salas_extras || []).includes(s.id)) && new Date(j.inicio) < amanha)
            const pend = arrumar.find((t) => t.espaco_id === s.id || (t.jobs?.salas_extras || []).includes(s.id))
            const deixar = pend && new Date(pend.prazo) - Date.now() < 18 * 3600000 && !js.some((j) => new Date(j.fim) > new Date())
            return <div className="linha" key={s.id} style={{ flexWrap: 'wrap' }}><span style={{ flex: 1 }}>{s.nome}{deixar ? <button type="button" className="pill p-red" style={{ border: 0, marginLeft: 6, cursor: 'pointer', font: 'inherit', fontSize: 11 }} onClick={() => setTarefa(pend.id)}>arrumar · {pend.resp?.nome?.split(' ')[0] || 'sem responsável'}</button> : s.estado_obs ? <span className="sub" style={{ display: 'block', fontSize: 11.5 }}>{s.estado_obs}</span> : null}</span>{js.length ? js.map((j) => <button key={j.id} className={'pill ' + (j.espaco_id === s.id ? 'p-amb' : 'p-gry')} style={{ border: 0, cursor: 'pointer', font: 'inherit', fontSize: 11.5 }} onClick={() => setEvento(j.id)}>{hora(j.inicio)} · {j.titulo}</button>) : <span className="pill p-grn">livre</span>}</div>
          })}
        </div>
        <div className="card">
          <h2 className="rotulo">Próximos dias</h2>
          {!proximos.length && <div className="vazio">Nada agendado nos próximos 7 dias.</div>}
          {proximos.map((j) => {
            const d = new Date(j.inicio)
            return (
              <button key={j.id} className="linha" onClick={() => setEvento(j.id)} style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderTop: '1px solid var(--line2)', width: '100%' }}>
                <b style={{ width: 62, fontSize: 13 }}>{DIAS[d.getDay()]} {d.getDate()}</b>
                <span style={{ flex: 1, color: ePessoal(j) ? 'var(--muted)' : undefined }}>{j.titulo}{ePessoal(j) ? ' · pessoal' : ''}</span>
                {!ePessoal(j) && grande(j) && <span className="pill" style={{ background: '#F4F2EE', color: '#0B0C0E' }}>★</span>}
                {j.equipe_toda && <span className="pill" style={{ background: '#D9488A', color: '#fff' }}>EQUIPE</span>}
              </button>
            )
          })}
        </div>
        <div className="card">
          <h2 className="rotulo">Minhas ordens do dia</h2>
          {!!minhasTodas.length && <div className="sub" style={{ marginBottom: 6 }}>{perfil.nome?.split(' ')[0]}, {minhasHoje ? `${minhasHoje} pra hoje` : 'nada vence hoje'}{minhasAtrasadas ? ` · ${minhasAtrasadas} atrasada${minhasAtrasadas > 1 ? 's' : ''}` : ''}{minhasTodas.length > 5 ? ` · mostrando as 5 mais urgentes de ${minhasTodas.length}` : ''}</div>}
          {!minhas.length && <div className="vazio">Nada pendente com você.</div>}
          {minhas.map((t) => {
            const atrasada = t.prazo && new Date(t.prazo) < new Date()
            return (
              <div className="linha" key={t.id}>
                {t.prazo && <span className={'pill ' + (atrasada ? 'p-red' : new Date(t.prazo) < amanha ? 'p-amb' : 'p-gry')}>{new Date(t.prazo) < amanha && !atrasada ? hora(t.prazo) : atrasada ? 'atrasada' : `${DIAS[new Date(t.prazo).getDay()]} ${new Date(t.prazo).getDate()}`}</span>}
                <button type="button" className="titulo-btn" style={{ flex: 1, fontSize: 13.5 }} onClick={() => setTarefa(t.id)}>{t.titulo}</button>
                <Concluir t={t} />
              </div>
            )
          })}
          <Link to="/tarefas" className="sub" style={{ display: 'block', marginTop: 8 }}>Ver todas as tarefas</Link>
        </div>
      </div>
      {gestao && !!semDonoLivres.length && (
        <div className="card">
          <h2 className="rotulo">Sem responsável · delegue</h2>
          {semDonoLivres.slice(0, 6).map((t) => (
            <div key={t.id} className="linha" style={{ flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: 200, fontSize: 13.5 }}><button type="button" className="titulo-btn" onClick={() => setTarefa(t.id)}>{t.titulo}</button>{t.prazo && new Date(t.prazo) < new Date() && <span className="pill p-red" style={{ marginLeft: 6 }}>atrasada</span>}</span>
              <Delegar t={t} pessoas={pessoas} />
            </div>
          ))}
          {semDonoLivres.length > 6 && <Link to="/tarefas" className="sub">+{semDonoLivres.length - 6} em Tarefas</Link>}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 }}><Metas /><Conquistas /></div>
      {tarefa && <TarefaModal id={tarefa} onFechar={() => setTarefa(null)} />}
      {demanda && <NovaDemanda pessoas={pessoas} onFechar={() => setDemanda(false)} />}
      {!!pos.length && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
            <h2 className="rotulo">Pós-produção</h2>
            <Link to="/pos-producao" className="sub">Ver tudo ({pos.length})</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{pos.slice(0, 3).map((g) => <PosCard key={g.job.id} g={g} compacto />)}</div>
        </div>
      )}
      {evento && <EventoModal id={evento} onFechar={() => setEvento(null)} onEditar={(j) => { setEvento(null); setAberto(jobs.find((x) => x.id === j.id) || j) }} />}
      {aberto && <JobModal job={aberto} {...base} onFechar={() => setAberto(null)} />}
      {pedidoJob && <JobModal job={jobDoPedido(pedidoJob, base.espacos || [])} {...base} aoSalvar={async (salvo) => { await supabase.from('pedidos_teatro').update({ status: 'confirmado', job_id: salvo.id, resposta: 'Confirmado! A equipe será escalada e aparece aqui no portal.' }).eq('id', pedidoJob.id); await supabase.rpc('demandas_do_pedido', { p_pedido: pedidoJob.id }) }} onFechar={() => setPedidoJob(null)} />}
      {FECHAR_EVENTO && fechando && <FecharEvento job={fechando} onFechar={() => setFechando(null)} />}
    </>
  )
}

function Hora({ rot, h, forte }) {
  return (
    <div style={{ background: forte ? '#F4F2EE' : 'rgba(255,255,255,.06)', color: forte ? '#0B0C0E' : undefined, borderRadius: 12, padding: '7px 13px' }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, opacity: forte ? .65 : 1, color: forte ? undefined : 'var(--muted)' }}>{rot}</div>
      <div style={{ fontSize: 20, fontWeight: 800 }}>{h}</div>
    </div>
  )
}

function Aprovar({ onJob, admin }) {
  const pend = (useDados(() => supabase.from('jobs').select('*, espacos(nome), job_equipe(perfil_id)').eq('status', 'aguardando_aprovacao').order('inicio'), ['jobs']).dados || [])
    .filter((j) => admin || (!j.espacos?.nome?.startsWith('Estúdio inteiro') && !(j.aprovacao_motivo || '').startsWith('Depois das 22h')))
  if (!pend.length) return null
  return (
    <div className="alerta" style={{ background: '#B54708' }}>
      <span className="tag" style={{ color: '#B54708' }}>APROVAR</span>
      <div style={{ flex: 1 }}><b>{pend.length} pré-reserva(s) esperando aprovação{pend.some((j) => (j.aprovacao_motivo || '').startsWith('Depois das 22h')) ? ' · inclui horário depois das 22h' : ''}</b><div style={{ fontSize: 13, opacity: .9 }}>{pend.map((j) => `${j.titulo} (${new Date(j.inicio).toLocaleDateString('pt-BR')})`).join(' · ')}</div></div>
      <button className="btn peq" style={{ background: '#fff', color: '#B54708' }} onClick={() => onJob(pend[0])}>Ver</button>
    </div>
  )
}
