import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora } from '../util'

// Página do parceiro: pedidos e dúvidas para o estúdio, com as respostas
export default function Parceiro() {
  const { perfil } = useSessao()
  const [novo, setNovo] = useState(false)
  const [aberto, setAberto] = useState(null)
  const lista = useDados(() => supabase.from('tarefas').select('id,titulo,descricao,status,criado_em,concluida_em,nota,responsavel:responsavel_id(nome)').or(`criado_por.eq.${perfil.id},responsavel_id.eq.${perfil.id}`).order('criado_em', { ascending: false }).limit(100), ['tarefas']).dados || []
  return (
    <>
      <div className="topo">
        <div><div className="sub">Pedidos e dúvidas para o estúdio</div><h1>Minhas demandas</h1></div>
        <button className="btn" onClick={() => setNovo(true)}>+ Pedir ou perguntar</button>
      </div>
      <div className="card">
        {!lista.length && <div className="vazio">Nenhuma demanda ainda. Use "+ Pedir ou perguntar" para falar com o estúdio.</div>}
        {lista.map((t) => <div key={t.id} className="linha" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6, padding: '10px 0' }}>
          <button type="button" className="link-btn" style={{ textDecoration: 'none', display: 'flex', gap: 8, alignItems: 'center' }} onClick={() => setAberto(aberto === t.id ? null : t.id)}>
            <span style={{ flex: 1 }}><b>{t.titulo}</b><div className="sub">{dataCurta(t.criado_em)} às {hora(t.criado_em)}{t.responsavel?.nome ? ' · com ' + t.responsavel.nome.split(' ')[0] : ''}</div></span>
            <span className={'pill ' + (t.status === 'feita' ? 'p-grn' : 'p-amb')}>{t.status === 'feita' ? 'Resolvida' : 'Em aberto'}</span>
          </button>
          {aberto === t.id && <Conversa t={t} />}
        </div>)}
      </div>
      {novo && <NovoPedido onFechar={() => setNovo(false)} />}
    </>
  )
}

function Conversa({ t }) {
  const [txt, setTxt] = useState('')
  const notas = useDados(() => supabase.from('tarefa_notas').select('id,texto,criado_em,autor:autor(nome)').eq('tarefa_id', t.id).order('criado_em'), ['tarefa_notas'], [t.id]).dados || []
  async function enviar() {
    if (!txt.trim()) return
    await supabase.from('tarefa_notas').insert({ tarefa_id: t.id, texto: txt.trim() })
    setTxt('')
  }
  return <div className="conclui" style={{ gap: 6 }}>
    {t.descricao && <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{t.descricao}</div>}
    {notas.map((n) => <div key={n.id} className="nota"><b>{n.autor?.nome?.split(' ')[0] || '—'}</b> <span className="sub">{dataCurta(n.criado_em)} {hora(n.criado_em)}</span><div style={{ whiteSpace: 'pre-wrap' }}>{n.texto}</div></div>)}
    {t.status === 'feita' && t.nota && <div className="nota"><b>Resposta</b><div>{t.nota}</div></div>}
    <div style={{ display: 'flex', gap: 6 }}><input style={{ flex: 1 }} className="delegar" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Escrever uma mensagem…" /><button type="button" className="btn peq" onClick={enviar}>Enviar</button></div>
  </div>
}

function NovoPedido({ onFechar }) {
  const gestao = useDados(() => supabase.from('perfis').select('id,nome').in('papel', ['admin', 'financeiro']).eq('ativo', true).order('nome'), ['perfis']).dados || []
  const [f, setF] = useState({ titulo: '', descricao: '', responsavel_id: '' })
  const [erro, setErro] = useState('')
  async function salvar(e) {
    e.preventDefault()
    if (!f.titulo.trim()) return setErro('Escreva o que você precisa.')
    const prazo = new Date(Date.now() + 86400000)
    const { error } = await supabase.from('tarefas').insert({ titulo: f.titulo.trim(), descricao: f.descricao || null, responsavel_id: f.responsavel_id || null, categoria: 'geral', status: 'a_fazer', prioridade: 1, prazo: prazo.toISOString() })
    if (error) return setErro(error.message)
    onFechar()
  }
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
      <h2>Pedir ou perguntar</h2>
      <div className="form">
        <label className="campo" style={{ gridColumn: '1 / -1' }}>O que você precisa<input autoFocus value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: A tocha vai estar no estúdio sexta?" /></label>
        <label className="campo">Para quem<select value={f.responsavel_id} onChange={(e) => setF({ ...f, responsavel_id: e.target.value })}><option value="">Qualquer pessoa da gestão</option>{gestao.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <label className="campo" style={{ gridColumn: '1 / -1' }}>Detalhes (opcional)<textarea value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
      </div>
      {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
      <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn">Enviar</button></div>
    </form>
  </div>
}
