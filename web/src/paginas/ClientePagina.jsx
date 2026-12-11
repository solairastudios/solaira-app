import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import Campanhas from '../componentes/Portal'
import { ClienteModal } from './Clientes'

const SITE = 'https://app.solairastudios.com'
const CATS = { recorrente: 'Recorrente', esporadico: 'Esporádico', avulso: 'Avulso' }

export default function ClientePagina() {
  const { id } = useParams()
  const [aba, setAba] = useState('campanhas')
  const [cadastro, setCadastro] = useState(false)
  const c = (useDados(() => supabase.from('clientes').select('*').eq('id', id), ['clientes'], [id]).dados || [])[0]
  if (!c) return <div className="vazio">Carregando…</div>
  return (
    <>
      <div className="topo">
        <div>
          <div className="sub"><Link to="/clientes" style={{ color: 'inherit' }}>← Clientes</Link> · {CATS[c.categoria] || 'Cliente'}</div>
          <h1>{c.nome}</h1>
        </div>
        <button className="btn sec" onClick={() => setCadastro(true)}>Cadastro e contatos</button>
      </div>
      <div className="seg" style={{ alignSelf: 'flex-start' }}>
        {[['campanhas', 'Campanhas e quadro'], ['previa', 'Como o cliente vê'], ['acesso', 'Acesso e equipe']].map(([k, n]) => (
          <button key={k} className={'btn peq ' + (aba === k ? '' : 'sec')} onClick={() => setAba(k)}>{n}</button>
        ))}
      </div>
      {aba === 'campanhas' && <Campanhas clienteId={id} modo="equipe" />}
      {aba === 'previa' && <>
        <div className="pill p-amb" style={{ whiteSpace: 'normal', padding: '8px 12px', alignSelf: 'flex-start' }}>👁 Prévia: é assim que {c.nome} enxerga. Cartões e notas ocultos não aparecem, e nada aqui é editável.</div>
        <Campanhas clienteId={id} modo="cliente" somenteLeitura />
      </>}
      {aba === 'acesso' && <Acesso cliente={c} />}
      {cadastro && <ClienteModal c={c} onFechar={() => setCadastro(false)} />}
    </>
  )
}

function Acesso({ cliente }) {
  const acessos = useDados(() => supabase.from('cliente_acessos').select('*').eq('cliente_id', cliente.id).order('criado_em'), ['cliente_acessos'], [cliente.id]).dados || []
  const contatos = useDados(() => supabase.from('cliente_contatos').select('id,nome,email,telefone').eq('cliente_id', cliente.id), ['cliente_contatos'], [cliente.id]).dados || []
  const equipe = useDados(() => supabase.from('portal_equipe').select('*').order('ordem').order('nome'), ['portal_equipe']).dados || []
  const [f, setF] = useState({ nome: '', email: '' })
  const [pe, setPe] = useState({ nome: '', funcao: '' })
  const [erro, setErro] = useState('')
  const [copiado, setCopiado] = useState('')

  async function adicionar(nome, email) {
    setErro('')
    const e = (email || '').trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(e)) { setErro('Digite um e-mail válido (a conta Google do cliente).'); return }
    const r = await supabase.from('cliente_acessos').insert({ cliente_id: cliente.id, email: e, nome: (nome || '').trim() || null })
    if (r.error) { setErro(r.error.code === '23505' ? 'Este e-mail já tem acesso (a este ou a outro cliente).' : r.error.message); return }
    setF({ nome: '', email: '' })
  }
  async function remover(a) {
    if (!window.confirm(`Remover o acesso de ${a.email}? Ele deixa de ver o portal na hora.`)) return
    await supabase.from('cliente_acessos').delete().eq('id', a.id)
  }
  async function addEquipe(e) {
    e.preventDefault()
    if (!pe.nome.trim() || !pe.funcao.trim()) return
    await supabase.from('portal_equipe').insert({ nome: pe.nome.trim(), funcao: pe.funcao.trim(), ordem: equipe.length + 1 })
    setPe({ nome: '', funcao: '' })
  }
  const mensagem = (a) => `Olá${a.nome ? ', ' + a.nome.split(' ')[0] : ''}! Preparamos o seu portal na Solaira Studios, onde você acompanha as campanhas, as datas de gravação e entrega, acessa os materiais e fala direto com a gente.\n\nAcesse ${SITE} e entre com o Google usando o e-mail ${a.email}.`
  const copiar = async (a) => { try { await navigator.clipboard.writeText(mensagem(a)); setCopiado(a.id); setTimeout(() => setCopiado(''), 2000) } catch { window.prompt('Copie a mensagem:', mensagem(a)) } }
  const zap = (a) => 'https://wa.me/?text=' + encodeURIComponent(mensagem(a))
  const sugestoes = contatos.filter((k) => k.email && !acessos.some((a) => a.email.toLowerCase() === k.email.toLowerCase()))

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="card">
        <h2>Quem acessa o portal de {cliente.nome}</h2>
        <div className="sub" style={{ marginBottom: 10 }}>Cada pessoa entra com o <b>Google do e-mail cadastrado aqui</b> e vê somente o portal desta empresa. Se o e-mail já tentou entrar antes, o acesso é liberado na hora.</div>
        {!acessos.length && <div className="vazio">Ninguém tem acesso ainda.</div>}
        {acessos.map((a) => (
          <div key={a.id} className="qd-acesso">
            <div style={{ flex: 1, minWidth: 0 }}><b>{a.nome || a.email}</b>{a.nome && <div className="sub">{a.email}</div>}</div>
            <button className="btn sec peq" onClick={() => copiar(a)}>{copiado === a.id ? '✓ Copiado' : 'Copiar convite'}</button>
            <a className="btn sec peq" style={{ textDecoration: 'none' }} href={zap(a)} target="_blank" rel="noreferrer">WhatsApp</a>
            <button className="btn sec peq" onClick={() => remover(a)}>Remover</button>
          </div>
        ))}
        <form className="qd-add" onSubmit={(e) => { e.preventDefault(); adicionar(f.nome, f.email) }}>
          <input aria-label="Nome" placeholder="Nome (ex.: Silvia)" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          <input aria-label="E-mail Google" type="email" placeholder="E-mail Google do cliente" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <button className="btn peq">+ Dar acesso</button>
        </form>
        {!!sugestoes.length && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          <span className="sub">Dos contatos:</span>
          {sugestoes.map((k) => <button key={k.id} className="btn sec peq" onClick={() => adicionar(k.nome, k.email)}>+ {k.nome} · {k.email}</button>)}
        </div>}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 8 }}>{erro}</div>}
      </section>

      <section className="card">
        <h2>Equipe que aparece no portal</h2>
        <div className="sub" style={{ marginBottom: 10 }}>Vale para todos os clientes. É o que passa a sensação de time por trás do trabalho (ex.: Direção, Fotografia, Edição).</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {equipe.map((p) => (
            <span key={p.id} className="qd-pessoa"><b>{p.nome}</b><small>{p.funcao}</small>
              <button aria-label={'Remover ' + p.nome} onClick={() => supabase.from('portal_equipe').delete().eq('id', p.id)}>×</button></span>
          ))}
          {!equipe.length && <span className="vazio">Ninguém ainda.</span>}
        </div>
        <form className="qd-add" onSubmit={addEquipe}>
          <input aria-label="Nome" placeholder="Nome" value={pe.nome} onChange={(e) => setPe({ ...pe, nome: e.target.value })} />
          <input aria-label="Função" placeholder="Função (ex.: Fotografia)" value={pe.funcao} onChange={(e) => setPe({ ...pe, funcao: e.target.value })} />
          <button className="btn sec peq">+ Adicionar</button>
        </form>
      </section>
    </div>
  )
}
