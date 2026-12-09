import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, DIAS, iniciais } from '../util'
import { useSessao } from '../sessao'
import { Delegar, usePessoas } from './Delegar'
import TarefaModal from './TarefaModal'

export const VIAS = ['WhatsApp', 'E-mail', 'Link do Drive', 'Pessoalmente', 'Outro']

export const ETAPAS = [['backup', 'Backup'], ['edicao', 'Edição'], ['entrega', 'Entrega']]
const CORES = { ok: '#12B76A', atrasada: '#F04438', aberta: '#F4F2EE', aguardando: '#4A5160', agora: '#FDB022', vazia: '#2A2F38' }

export function usePosProducao() {
  const lista = useDados(() => supabase.from('tarefas')
    .select('*, responsavel:responsavel_id(nome,cor), entregador:entregue_por(nome), bloqueio:depende_de(status), jobs(id,titulo,inicio,fim,clientes(nome))')
    .in('categoria', ETAPAS.map((e) => e[0])).not('job_id', 'is', null).order('prazo', { nullsFirst: false }), ['tarefas', 'jobs']).dados || []
  const porJob = {}
  for (const t of lista) {
    if (!t.jobs) continue
    porJob[t.job_id] ||= { job: t.jobs, tarefas: [] }
    porJob[t.job_id].tarefas.push(t)
  }
  const semana = Date.now() - 7 * 86400000
  return Object.values(porJob)
    .map((g) => ({ ...g, etapas: etapas(g), aberta: g.tarefas.some((t) => t.status !== 'feita') }))
    .filter((g) => g.aberta || g.tarefas.some((t) => new Date(t.concluida_em || 0) > semana))
    .sort((a, b) => (b.aberta - a.aberta) || (proxPrazo(a) - proxPrazo(b)))
}

const travada = (t) => t.bloqueio && t.bloqueio.status !== 'feita'
const proxPrazo = (g) => Math.min(...g.tarefas.filter((t) => t.status !== 'feita' && t.prazo).map((t) => +new Date(t.prazo)), Infinity)

function etapas(g) {
  const agora = new Date()
  const cap = { chave: 'captacao', nome: 'Captação', estado: new Date(g.job.fim) < agora ? 'ok' : new Date(g.job.inicio) < agora ? 'agora' : 'aberta', tarefas: [] }
  return [cap, ...ETAPAS.map(([k, nome]) => {
    const ts = g.tarefas.filter((t) => t.categoria === k)
    const abertas = ts.filter((t) => t.status !== 'feita')
    const estado = !ts.length ? 'vazia' : !abertas.length ? 'ok'
      : abertas.some((t) => !travada(t) && t.prazo && new Date(t.prazo) < agora) ? 'atrasada'
      : abertas.every(travada) ? 'aguardando' : 'aberta'
    return { chave: k, nome, estado, tarefas: ts }
  })]
}

export function Trilha({ etapas: es }) {
  return (
    <div className="trilha">
      {es.map((e, i) => (
        <div key={e.chave} className={'trilha-passo ' + e.estado}>
          {i > 0 && <span className="trilha-linha" style={{ background: es[i - 1].estado === 'ok' ? CORES.ok : 'var(--line)' }} />}
          <span className="trilha-bola" style={{ background: e.estado === 'aberta' || e.estado === 'vazia' ? 'transparent' : CORES[e.estado], borderColor: e.estado === 'vazia' ? 'var(--line)' : CORES[e.estado] }}>{e.estado === 'ok' ? '✓' : e.estado === 'atrasada' ? '!' : ''}</span>
          <small>{e.nome}</small>
        </div>
      ))}
    </div>
  )
}

function agoraDe(g) {
  const atual = g.etapas.find((e) => e.chave !== 'captacao' && e.estado !== 'ok' && e.estado !== 'vazia')
  if (!atual) return { texto: g.aberta ? '' : 'Tudo entregue', tarefas: [] }
  return { texto: atual.nome, tarefas: atual.tarefas.filter((t) => t.status !== 'feita' && !travada(t)) }
}

const quando = (p) => { const d = new Date(p); return `${DIAS[d.getDay()]} ${d.getDate()}` }

function Produtos({ g }) {
  const nomes = [...new Set(g.tarefas.map((t) => t.produto).filter(Boolean))]
  if (!nomes.length) return null
  const agora = new Date()
  const estado = (t) => t.status === 'feita' ? 'ok' : travada(t) ? 'aguardando' : t.prazo && new Date(t.prazo) < agora ? 'atrasada' : 'aberta'
  const rotulo = (t) => {
    const base = t.titulo.replace(/ · .*$/, '').replace(/ do (Infantil|Fundamental|Aftermovie)$/i, '').replace(new RegExp(' do ' + (t.produto || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '')
    return t.categoria === 'entrega' ? base.replace(/^Enviar ao cliente: /, 'enviar ') : base.replace(/^Editar /, 'editar ')
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
      {nomes.map((p) => {
        const ts = g.tarefas.filter((t) => t.produto === p)
        const pronto = ts.every((t) => t.status === 'feita')
        return (
          <div key={p} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <b style={{ minWidth: 92, fontSize: 13 }}>{pronto ? '✓ ' : ''}{p}</b>
            {ts.map((t) => { const e = estado(t); return <span key={t.id} className={'pill ' + ({ ok: 'p-grn', atrasada: 'p-red', aguardando: 'p-gry', aberta: 'p-amb' }[e])} style={{ opacity: e === 'aguardando' ? .6 : 1 }}>{e === 'ok' ? '✓ ' : ''}{rotulo(t)}</span> })}
          </div>
        )
      })}
    </div>
  )
}

export function PosCard({ g, compacto }) {
  const [aberto, setAberto] = useState(false)
  const agora = agoraDe(g)
  const links = g.tarefas.filter((t) => t.categoria === 'entrega' && t.link)
  return (
    <div className="pos-card">
      <button className="pos-cab" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{g.job.titulo}</b>
          <div className="sub">{[g.job.clientes?.nome, dataCurta(g.job.inicio)].filter(Boolean).join(' · ')}</div>
        </div>
        <Trilha etapas={g.etapas} />
      </button>
      <Produtos g={g} />
      {!!agora.tarefas.length && (
        <div className="pos-agora">
          {agora.tarefas.slice(0, compacto ? 2 : 9).map((t) => {
            const atrasada = t.prazo && new Date(t.prazo) < new Date()
            return <span key={t.id} className="pos-item">
              <span className="av" style={{ background: t.responsavel?.cor || '#6B7280', width: 22, height: 22, fontSize: 9.5 }}>{iniciais(t.responsavel?.nome || '?')}</span>
              {t.titulo.replace(/ · .*$/, '')}
              {t.prazo && <span className={'pill ' + (atrasada ? 'p-red' : 'p-gry')}>{atrasada ? 'atrasada' : 'até ' + quando(t.prazo)}</span>}
            </span>
          })}
        </div>
      )}
      {!agora.tarefas.length && agora.texto && <div className="sub" style={{ marginTop: 8 }}>{agora.texto === 'Tudo entregue' ? '✓ Tudo entregue' : `Aguardando etapa anterior`}</div>}
      {!!links.length && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>{links.map((t) => <a key={t.id} className="pill p-grn" href={t.link} target="_blank" rel="noreferrer">{t.titulo.replace(/^Enviar ao cliente: /, '').replace(/ · .*$/, '')} ↗</a>)}</div>}
      {aberto && <Detalhe g={g} />}
    </div>
  )
}

function Detalhe({ g }) {
  const { perfil } = useSessao()
  const [aberta, setAberta] = useState(null)
  const pessoas = usePessoas()
  const [links, setLinks] = useState({})
  const [vias, setVias] = useState({})
  async function feita(t, ok) {
    const link = links[t.id] ?? t.link
    if (ok && t.categoria === 'entrega' && links[t.id] === undefined) { setLinks({ ...links, [t.id]: t.link || '' }); return }
    const via = vias[t.id] || 'WhatsApp'
    await supabase.from('tarefas').update({ status: ok ? 'feita' : 'a_fazer', concluida_em: ok ? new Date().toISOString() : null,
      ...(t.categoria === 'entrega' ? { link: ok ? link || null : t.link, entregue_via: ok ? via : null, entregue_por: ok ? perfil.id : null } : {}) }).eq('id', t.id)
  }
  return (
    <div className="pos-detalhe">
      {aberta && <TarefaModal id={aberta} onFechar={() => setAberta(null)} />}
      {g.etapas.filter((e) => e.tarefas.length).map((e) => (
        <div key={e.chave}>
          <div className="rotulo" style={{ fontSize: 11, margin: '10px 0 4px' }}>{e.nome.toUpperCase()}</div>
          {e.tarefas.map((t) => {
            const pedeLink = t.categoria === 'entrega' && t.status !== 'feita' && links[t.id] !== undefined
            return (
              <div key={t.id} className="linha" style={{ flexWrap: 'wrap' }}>
                <span style={{ flex: 1, minWidth: 180, textDecoration: t.status === 'feita' ? 'line-through' : undefined, color: t.status === 'feita' || travada(t) ? 'var(--muted)' : undefined }}>
                  <button type="button" className="titulo-btn" onClick={() => setAberta(t.id)}>{t.titulo.replace(/ · .*$/, '')}</button> <span className="sub">{t.prazo ? ` · até ${quando(t.prazo)}` : ''}{travada(t) ? ' · libera depois da etapa anterior' : ''}</span>
                </span>
                {pedeLink && <>
                  <select value={vias[t.id] || 'WhatsApp'} onChange={(ev) => setVias({ ...vias, [t.id]: ev.target.value })} aria-label="Como foi entregue" style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 8, background: 'var(--soft)', color: 'var(--ink)' }}>{VIAS.map((v) => <option key={v}>{v}</option>)}</select>
                  <input autoFocus placeholder="Link enviado (opcional)" value={links[t.id]} onChange={(ev) => setLinks({ ...links, [t.id]: ev.target.value })} style={{ flex: 2, minWidth: 180, border: '1px solid var(--line)', borderRadius: 8, padding: 8, background: 'var(--soft)', color: 'var(--ink)' }} />
                </>}
                {t.status !== 'feita' && <Delegar t={t} pessoas={pessoas} compacto />}
                {t.status === 'feita' && t.entregue_via && <span className="sub">entregue por {t.entregador?.nome?.split(' ')[0] || '—'} · {t.entregue_via} · {dataCurta(t.concluida_em)}</span>}
                {t.status === 'feita'
                  ? <button className="btn sec peq" onClick={() => feita(t, false)}>Reabrir</button>
                  : <button className="btn peq" disabled={travada(t)} onClick={() => feita(t, true)}>{t.categoria === 'entrega' ? (pedeLink ? 'Confirmar entrega' : 'Entregue') : 'Feito'}</button>}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
