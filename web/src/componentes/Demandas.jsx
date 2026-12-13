import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { usePessoas } from './Delegar'
import { FUNCOES } from '../paginas/Fornecedores'

// O que um evento precisa de gente de fora (ou da equipe) — carregador, eletricista, brigadista, gerador…
export const FUNCOES_DEMANDA = [...new Set([...FUNCOES, 'Representante técnico', 'Gerador', 'Praticável', 'Outros'])]
const STATUS = { a_escalar: ['Falta escalar', 'p-red'], escalado: ['Escalado', 'p-amb'], confirmado: ['✓ Confirmou', 'p-grn'], cancelado: ['Cancelado', 'p-gry'] }
const diaCurto = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '') : ''
const hm = (t) => t ? t.slice(0, 5) : ''
export const horario = (d) => [diaCurto(d.dia), d.inicio ? hm(d.inicio) + (d.fim ? '–' + hm(d.fim) : '') : ''].filter(Boolean).join(' · ')

export function useFornecedores() {
  return useDados(() => supabase.from('fornecedores').select('id,nome,funcoes,whatsapp,ativo').order('nome'), ['fornecedores']).dados || []
}

// Uma linha: a vaga e quem vai cobrir
export function LinhaDemanda({ d, fornecedores, pessoas, semEvento, semDia }) {
  const { gestao } = useSessao()
  const [st, cor] = STATUS[d.status] || STATUS.a_escalar
  const forn = fornecedores.find((f) => f.id === d.fornecedor_id)
  const pes = pessoas.find((p) => p.id === d.perfil_id)
  async function escalar(v) {
    if (v === 'novo') return alert('Cadastre o fornecedor em Pagamentos e despesas › Cadastro e volte aqui para escalar.')
    const [tipo, id] = v ? v.split(':') : ['', '']
    await supabase.from('demandas').update({ fornecedor_id: tipo === 'f' ? id : null, perfil_id: tipo === 'p' ? id : null, status: 'a_escalar' }).eq('id', d.id)
  }
  const valorSel = d.fornecedor_id ? 'f:' + d.fornecedor_id : d.perfil_id ? 'p:' + d.perfil_id : ''
  return <div className="demanda">
    <div className="demanda-quem">
      <b>{d.funcao}{d.vagas > 1 ? ` ${d.vaga}/${d.vagas}` : ''}</b>
      <span className="sub">{[semEvento ? '' : d.jobs?.titulo, semDia ? (d.inicio ? hm(d.inicio) + (d.fim ? '–' + hm(d.fim) : '') : '') : horario(d)].filter(Boolean).join(' · ')}</span>
      {d.obs && <span className="sub">{d.obs}</span>}
    </div>
    <div className="demanda-acao">
      {gestao ? <select value={valorSel} onChange={(e) => escalar(e.target.value)} aria-label={'Quem cobre ' + d.funcao}>
        <option value="">Quem vai?</option>
        <optgroup label="Fornecedores">
          {fornecedores.filter((f) => f.ativo || f.id === d.fornecedor_id).map((f) => <option key={f.id} value={'f:' + f.id}>{f.nome}{f.funcoes?.includes(d.funcao) ? ' ✓' : ''}</option>)}
          <option value="novo">+ cadastrar fornecedor…</option>
        </optgroup>
        <optgroup label="Nossa equipe">{pessoas.map((p) => <option key={p.id} value={'p:' + p.id}>{p.nome}</option>)}</optgroup>
      </select> : <span>{forn?.nome || pes?.nome || '—'}</span>}
      {gestao && d.fornecedor_id && <input className="demanda-valor" type="number" min="0" step="10" inputMode="decimal" placeholder="R$" defaultValue={d.valor ?? ''} aria-label="Valor combinado"
        onBlur={(e) => supabase.from('demandas').update({ valor: e.target.value === '' ? null : Number(e.target.value) }).eq('id', d.id)} />}
      <span className={'pill ' + cor}>{st}</span>
      {gestao && d.status === 'escalado' && <button type="button" className="btn peq" onClick={() => supabase.from('demandas').update({ status: 'confirmado' }).eq('id', d.id)}>✓ Confirmou</button>}
      {gestao && <button type="button" className="link-mini" onClick={() => confirm(`Tirar "${d.funcao}" da lista?`) && supabase.from('demandas').delete().eq('id', d.id)}>✕</button>}
    </div>
    {forn?.whatsapp && <a className="link-mini" href={`https://wa.me/55${forn.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp de {forn.nome.split(' ')[0]}</a>}
  </div>
}

// Bloco dentro do agendamento: tudo que este evento precisa
export function DemandasDoJob({ job }) {
  const { gestao } = useSessao()
  const lista = useDados(() => supabase.from('demandas').select('*').eq('job_id', job.id).neq('status', 'cancelado').order('dia').order('funcao').order('vaga'), ['demandas'], [job.id]).dados || []
  const fornecedores = useFornecedores()
  const pessoas = usePessoas()
  const [novo, setNovo] = useState(null)
  const dia = (job.inicio || '').slice(0, 10)
  async function criar() {
    const n = Math.max(1, Number(novo.vagas) || 1)
    const linhas = Array.from({ length: n }, (_, i) => ({ job_id: job.id, funcao: novo.funcao === 'Outros' ? (novo.obs.trim().split('\n')[0] || 'Outros') : novo.funcao, dia: novo.dia || dia, inicio: novo.inicio || null, fim: novo.fim || null, vaga: i + 1, vagas: n, obs: novo.obs.trim() || null }))
    const r = await supabase.from('demandas').insert(linhas)
    if (r.error) return alert('Não deu para salvar: ' + r.error.message)
    setNovo(null)
  }
  if (!lista.length && !gestao) return null
  const faltam = lista.filter((d) => d.status === 'a_escalar').length
  return <div className="demandas-job">
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <div className="rotulo" style={{ fontSize: 11, flex: 1 }}>FORNECEDORES E APOIO NESTE EVENTO{faltam ? ` · FALTA ESCALAR ${faltam}` : ''}</div>
      {gestao && <button type="button" className="btn sec peq" onClick={() => setNovo({ funcao: 'Carregador', vagas: 1, dia, inicio: '', fim: '', obs: '' })}>+ Precisa de</button>}
    </div>
    {!lista.length && <div className="sub">Nada pedido ainda. Use "+ Precisa de" para anotar carregador, eletricista, brigadista, gerador…</div>}
    {lista.map((d) => <LinhaDemanda key={d.id} d={d} fornecedores={fornecedores} pessoas={pessoas} semEvento />)}
    {novo && <div className="demanda-novo">
      <label className="campo">Do que precisa
        <select value={novo.funcao} onChange={(e) => setNovo({ ...novo, funcao: e.target.value })}>{FUNCOES_DEMANDA.map((f) => <option key={f}>{f}</option>)}</select>
      </label>
      <label className="campo">Quantos<input type="number" min="1" max="30" inputMode="numeric" value={novo.vagas} onChange={(e) => setNovo({ ...novo, vagas: e.target.value })} /></label>
      <label className="campo">Dia<input type="date" value={novo.dia} onChange={(e) => setNovo({ ...novo, dia: e.target.value })} /></label>
      <label className="campo">De<input type="time" value={novo.inicio} onChange={(e) => setNovo({ ...novo, inicio: e.target.value })} /></label>
      <label className="campo">Até<input type="time" value={novo.fim} onChange={(e) => setNovo({ ...novo, fim: e.target.value })} /></label>
      <label className="campo" style={{ flexBasis: '100%' }}>Detalhe (opcional)<input value={novo.obs} onChange={(e) => setNovo({ ...novo, obs: e.target.value })} placeholder="ex.: praticável de 2m, gerador 60kVA" /></label>
      <div className="acoes" style={{ flexBasis: '100%' }}><button type="button" className="btn sec peq" onClick={() => setNovo(null)}>Cancelar</button><button type="button" className="btn peq" onClick={criar}>Anotar</button></div>
    </div>}
  </div>
}

// Painel no início: o que ainda não tem ninguém, nos próximos eventos
export default function PainelDemandas({ onAbrirJob }) {
  const { gestao } = useSessao()
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const lista = useDados(() => supabase.from('demandas').select('*, jobs!demandas_job_id_fkey(id,titulo,inicio,local_externo)').eq('status', 'a_escalar').gte('dia', hoje.toISOString().slice(0, 10)).order('dia').order('funcao').order('vaga'), ['demandas', 'jobs']).dados || []
  const fornecedores = useFornecedores()
  const pessoas = usePessoas()
  if (!gestao || !lista.length) return null
  const grupos = []
  for (const d of lista) {
    const chave = (d.jobs?.id || 'sem') + '|' + d.dia
    const g = grupos.find((x) => x.chave === chave)
    if (g) g.itens.push(d); else grupos.push({ chave, titulo: d.jobs?.titulo || 'Sem evento ligado', dia: d.dia, job: d.jobs, itens: [d] })
  }
  return <div className="card painel-demandas">
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
      <span className="tag-pt" style={{ background: '#B42318' }}>🔧 FALTA ESCALAR</span>
      <b>{lista.length === 1 ? '1 vaga sem ninguém' : `${lista.length} vagas sem ninguém`} nos próximos eventos</b>
    </div>
    {grupos.map((g) => <div key={g.chave} className="demanda-grupo">
      <div className="demanda-cab">
        {g.job ? <button type="button" className="link-mini" onClick={() => onAbrirJob?.(g.job.id)}><b>{g.titulo}</b></button> : <b>{g.titulo}</b>}
        <span className="sub">{diaCurto(g.dia)}{g.job?.local_externo ? ' · ' + g.job.local_externo : ''}</span>
      </div>
      {g.itens.map((d) => <LinhaDemanda key={d.id} d={d} fornecedores={fornecedores} pessoas={pessoas} semEvento semDia />)}
    </div>)}
  </div>
}
