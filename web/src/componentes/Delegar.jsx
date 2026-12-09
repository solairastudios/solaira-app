import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { DIAS, hora, paraInput } from '../util'
import TarefaModal from './TarefaModal'

export function usePessoas() {
  return useDados(() => supabase.from('perfis').select('id,nome,cor,funcao').eq('ativo', true).neq('papel', 'pendente').neq('papel', 'telao').order('nome'), ['perfis']).dados || []
}

// Escolher quem faz. Só a gestão muda; os outros veem o nome.
export function Delegar({ t, pessoas, compacto }) {
  const { perfil, gestao } = useSessao()
  const nome = pessoas.find((p) => p.id === t.responsavel_id)?.nome
  if (!gestao) return <span className="sub">{nome?.split(' ')[0] || 'sem responsável'}</span>
  const desde = t.delegado_em ? `desde ${new Date(t.delegado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : ''
  async function mudar(e) {
    const id = e.target.value || null
    await supabase.from('tarefas').update({ responsavel_id: id, delegado_por: id ? perfil.id : null, delegado_em: id ? new Date().toISOString() : null }).eq('id', t.id)
  }
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
    <select value={t.responsavel_id || ''} onChange={mudar} aria-label="Quem vai fazer" className={'delegar' + (t.responsavel_id ? '' : ' vazio')} style={compacto ? { maxWidth: 130 } : undefined}>
      <option value="">— delegar para —</option>
      {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </select>
    {t.responsavel_id && desde && <span className="sub" style={{ whiteSpace: 'nowrap' }}>{desde}</span>}
    </span>
  )
}

// Concluir registrando o que foi feito (link ou observação), por quem e quando
export function Concluir({ t, rotulo = '✓ Feito' }) {
  const { perfil } = useSessao()
  const [aberto, setAberto] = useState(false)
  const [nota, setNota] = useState(t.link || '')
  async function ok() {
    const link = /^https?:\/\//i.test(nota.trim()) ? nota.trim() : t.link || null
    await supabase.from('tarefas').update({ status: 'feita', concluida_em: new Date().toISOString(), concluida_por: perfil.id, link, nota: link === nota.trim() ? t.nota : nota.trim() || null }).eq('id', t.id)
    setAberto(false)
  }
  if (!aberto) return <button type="button" className="btn sec peq" onClick={() => setAberto(true)}>{rotulo}</button>
  return (
    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', width: '100%', marginTop: 6 }}>
      <input autoFocus value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que foi feito ou o link (opcional)" style={{ flex: 1, minWidth: 180, border: '1px solid var(--line)', borderRadius: 8, padding: 8, background: 'var(--soft)', color: 'var(--ink)' }} />
      <button type="button" className="btn sec peq" onClick={() => setAberto(false)}>Voltar</button>
      <button type="button" className="btn peq" onClick={ok}>Confirmar</button>
    </span>
  )
}

const quando = (p) => { const d = new Date(p); return `${DIAS[d.getDay()]} ${d.getDate()} · ${hora(p)}` }

// Faixa no topo do dashboard: o que a direção pediu para mim
export function PedidosParaMim() {
  const { perfil } = useSessao()
  const [aberta, setAberta] = useState(null)
  const lista = (useDados(() => supabase.from('tarefas').select('*, quem:delegado_por(nome), bloqueio:depende_de(status)').eq('responsavel_id', perfil.id).not('delegado_por', 'is', null).neq('delegado_por', perfil.id).neq('status', 'feita').order('prazo', { nullsFirst: false }), ['tarefas'], [perfil.id]).dados || [])
    .filter((t) => !t.bloqueio || t.bloqueio.status === 'feita')
  if (!lista.length) return null
  return (
    <div className="pedidos">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <span style={{ background: '#F4F2EE', color: '#1A1205', padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800, letterSpacing: .6 }}>PEDIDO DA DIREÇÃO</span>
        <b>{lista.length === 1 ? 'Uma tarefa foi passada para você' : `${lista.length} tarefas foram passadas para você`}</b>
      </div>
      {lista.slice(0, 4).map((t) => (
        <div key={t.id} className="linha" style={{ flexWrap: 'wrap', borderColor: 'rgba(255,255,255,.15)' }}>
          <span style={{ flex: 1, minWidth: 200 }}><button type="button" className="titulo-btn" onClick={() => setAberta(t.id)}><b>{t.titulo}</b></button><div style={{ fontSize: 12.5, opacity: .85 }}>pedido por {t.quem?.nome?.split(' ')[0]}{t.delegado_em ? ` em ${quando(t.delegado_em)}` : ''}{t.prazo ? ` · até ${quando(t.prazo)}` : ''}{t.prazo && new Date(t.prazo) < new Date() ? ' · ATRASADA' : ''}</div></span>
          <button type="button" className="btn peq" style={{ background: '#F4F2EE', color: '#1A1205' }} onClick={() => setAberta(t.id)}>Abrir</button>
        </div>
      ))}
      {aberta && <TarefaModal id={aberta} onFechar={() => setAberta(null)} />}
      {lista.length > 4 && <div style={{ fontSize: 12.5, opacity: .8, marginTop: 4 }}>+{lista.length - 4} em Minhas ordens do dia</div>}
    </div>
  )
}

// Para a gestão: criar uma demanda e já passar para alguém (manutenção, backup, qualquer coisa)
export function NovaDemanda({ pessoas, onFechar }) {
  const { perfil } = useSessao()
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio').neq('status', 'cancelado').neq('tipo', 'pessoal').gte('inicio', new Date(Date.now() - 60 * 86400000).toISOString()).order('inicio', { ascending: false }), ['jobs']).dados || []
  const [f, setF] = useState({ titulo: '', responsavel_id: '', prazo: paraInput(new Date(Date.now() + 86400000)), job_id: '', categoria: 'geral', descricao: '' })
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    await supabase.from('tarefas').insert({ ...f, job_id: f.job_id || null, responsavel_id: f.responsavel_id || null, prazo: f.prazo ? new Date(f.prazo).toISOString() : null, status: 'a_fazer', prioridade: 1, delegado_por: f.responsavel_id ? perfil.id : null, delegado_em: f.responsavel_id ? new Date().toISOString() : null })
    onFechar()
  }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>Nova demanda</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>O que precisa ser feito<input required autoFocus value={f.titulo} onChange={muda('titulo')} placeholder="Ex.: Manutenção do tripé grande" /></label>
          <label className="campo">Para quem<select required value={f.responsavel_id} onChange={muda('responsavel_id')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label className="campo">Até quando<input type="datetime-local" value={f.prazo} onChange={muda('prazo')} /></label>
          <label className="campo">Tipo<select value={f.categoria} onChange={muda('categoria')}><option value="geral">Geral</option><option value="backup">Backup</option><option value="edicao">Edição</option><option value="entrega">Entrega ao cliente</option><option value="manutencao">Manutenção</option><option value="limpeza">Limpeza</option><option value="job">Produção</option></select></label>
          <label className="campo">Ligada a um evento (opcional)<select value={f.job_id} onChange={muda('job_id')}><option value="">—</option>{jobs.map((j) => <option key={j.id} value={j.id}>{new Date(j.inicio).toLocaleDateString('pt-BR')} · {j.titulo}</option>)}</select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Detalhes (opcional)<textarea value={f.descricao} onChange={muda('descricao')} /></label>
        </div>
        <div className="sub">A pessoa vê o pedido em destaque no dashboard dela e, ao concluir, registra o que fez ou o link.</div>
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn">Enviar para a pessoa</button></div>
      </form>
    </div>
  )
}
