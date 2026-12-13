import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import Campanhas, { FUNDOS } from '../componentes/Portal'
import { ClienteModal } from './Clientes'
import PortalTeatro from '../componentes/PortalTeatro'
import { SolicitarTeatro } from '../componentes/SolicitacoesTeatro'

const SITE = 'https://app.solairastudios.com'
const CATS = { recorrente: 'Recorrente', esporadico: 'Esporádico', avulso: 'Avulso' }

export default function ClientePagina() {
  const { id } = useParams()
  const [aba, setAba] = useState('campanhas')
  const [cadastro, setCadastro] = useState(false)
  const { gestao } = useSessao()
  const c = (useDados(() => supabase.from('clientes').select('*').eq('id', id), ['clientes'], [id]).dados || [])[0]
  if (!c) return <div className="vazio">Carregando…</div>
  return (
    <>
      <div className="topo">
        <div>
          <div className="sub"><Link to="/clientes" style={{ color: 'inherit' }}>← Clientes</Link> · {CATS[c.categoria] || 'Cliente'}</div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{c.logo_url && <img src={c.logo_url} alt="" style={{ height: 36, maxWidth: 120, objectFit: 'contain', background: '#fff', borderRadius: 8, padding: 4 }} />}{c.nome}</h1>
          {!!(c.marcas || []).length && <div className="sub">{c.marcas.join(' · ')}</div>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Link className="btn" to={'/ver-cliente/' + c.id} style={{ textDecoration: 'none' }}>👁 Ver como o cliente vê</Link><button className="btn sec" onClick={() => setCadastro(true)}>Cadastro e contatos</button></div>
      </div>
      <div className="seg" style={{ alignSelf: 'flex-start' }}>
        {[['campanhas', c.portal_local ? 'Campanhas' : 'Campanhas e quadro'], ...(c.portal_local && gestao ? [['solicitar', 'Pedir acesso ao teatro']] : []), ['previa', c.portal_local ? 'Como o teatro vê' : 'Como o cliente vê'], ...(gestao ? [['acesso', 'Identidade e acesso']] : [])].map(([k, n]) => (
          <button key={k} className={'btn peq ' + (aba === k ? '' : 'sec')} onClick={() => setAba(k)}>{n}</button>
        ))}
      </div>
      {aba === 'campanhas' && <Campanhas clienteId={id} modo="equipe" />}
      {aba === 'previa' && <>
        <div className="pill p-amb" style={{ whiteSpace: 'normal', padding: '8px 12px', alignSelf: 'flex-start' }}>👁 Prévia: é assim que {c.nome} enxerga. Cartões e notas ocultos não aparecem, e nada aqui é editável.</div>
        <div className="pt-previa">{c.portal_local ? <PortalTeatro clienteId={id} previa /> : <Campanhas clienteId={id} modo="cliente" somenteLeitura />}</div>
      </>}
      {aba === 'solicitar' && gestao && c.portal_local && <SolicitarTeatro clienteId={id} />}
      {aba === 'acesso' && gestao && <Acesso cliente={c} />}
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
  const mensagem = (a) => cliente.portal_local ? `Olá${a.nome ? ', ' + a.nome.split(' ')[0] : ''}! Preparamos o Portal do Teatro na Solaira: ali vocês acompanham os eventos em que a Solaira trabalha no teatro, com horários, equipe e o registro de cada dia, e podem nos chamar para um novo evento em poucos toques.\n\nAcesse ${SITE}, toque em “Sou cliente” e entre com o Google usando o e-mail ${a.email} (ou peça o link de acesso nesse e-mail).` : `Olá${a.nome ? ', ' + a.nome.split(' ')[0] : ''}! Preparamos o seu portal na Solaira Studios, onde você acompanha as campanhas, as datas de gravação e entrega, acessa os materiais e fala direto com a gente.\n\nAcesse ${SITE}, toque em “Sou cliente” e entre com o Google usando o e-mail ${a.email} (ou peça o link de acesso nesse e-mail).`
  const copiar = async (a) => { try { await navigator.clipboard.writeText(mensagem(a)); setCopiado(a.id); setTimeout(() => setCopiado(''), 2000) } catch { window.prompt('Copie a mensagem:', mensagem(a)) } }
  const zap = (a) => 'https://wa.me/?text=' + encodeURIComponent(mensagem(a))
  const sugestoes = contatos.filter((k) => k.email && !acessos.some((a) => a.email.toLowerCase() === k.email.toLowerCase()))

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Identidade cliente={cliente} />
      <TipoPortal cliente={cliente} />
      <section className="card">
        <h2>Quem acessa o portal de {cliente.nome}</h2>
        <div className="sub" style={{ marginBottom: 10 }}>Cada pessoa toca em <b>Sou cliente</b> e entra com o <b>e-mail cadastrado aqui</b> (pelo Google ou por link no e-mail) e vê somente o portal desta empresa. Se o e-mail já tentou entrar antes, o acesso é liberado na hora.</div>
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

function Identidade({ cliente }) {
  const [marcas, setMarcas] = useState((cliente.marcas || []).join(', '))
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState('')
  async function enviarLogo(e) {
    const arq = e.target.files?.[0]
    if (!arq) return
    if (arq.size > 3 * 1024 * 1024) { setMsg('Logo muito grande (máx. 3 MB).'); return }
    setEnviando(true); setMsg('')
    const ext = (arq.name.split('.').pop() || 'png').toLowerCase()
    const caminho = `${cliente.id}/logo-${Date.now()}.${ext}`
    const up = await supabase.storage.from('logos').upload(caminho, arq, { upsert: true, contentType: arq.type })
    if (up.error) { setEnviando(false); setMsg(up.error.message); return }
    const url = supabase.storage.from('logos').getPublicUrl(caminho).data.publicUrl
    const r = await supabase.from('clientes').update({ logo_url: url }).eq('id', cliente.id)
    setEnviando(false); setMsg(r.error ? r.error.message : '✓ Logo atualizada')
  }
  async function salvarMarcas() {
    const lista = marcas.split(',').map((x) => x.trim()).filter(Boolean)
    const r = await supabase.from('clientes').update({ marcas: lista }).eq('id', cliente.id)
    setMsg(r.error ? r.error.message : '✓ Marcas salvas')
  }
  return (
    <section className="card">
      <h2>Identidade no portal</h2>
      <div className="sub" style={{ marginBottom: 12 }}>A logo aparece no topo do portal do cliente. Se o cliente tem mais de uma loja ou marca, liste aqui: cada cartão pode ser de uma marca e o cliente filtra por elas.</div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="qd-logo">{cliente.logo_url ? <img src={cliente.logo_url} alt={'Logo ' + cliente.nome} /> : <span>{cliente.nome.slice(0, 1)}</span>}</div>
        <label className="btn sec peq" style={{ cursor: 'pointer' }}>{enviando ? 'Enviando…' : cliente.logo_url ? 'Trocar logo' : 'Enviar logo'}<input type="file" accept="image/*" hidden onChange={enviarLogo} /></label>
        {cliente.logo_url && <button className="btn sec peq" onClick={() => supabase.from('clientes').update({ logo_url: null }).eq('id', cliente.id)}>Tirar logo</button>}
      </div>
      <div className="qd-add">
        <input aria-label="Marcas" placeholder="Marcas, separadas por vírgula (ex.: Choque Elétrico, Choque Premium)" value={marcas} onChange={(e) => setMarcas(e.target.value)} />
        <button className="btn sec peq" onClick={salvarMarcas}>Salvar marcas</button>
      </div>
      <div className="pt-rotulo" style={{ marginTop: 16 }}>Fundo do quadro</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
        {Object.entries(FUNDOS).map(([k, [nome, bg]]) => (
          <button key={k} className={'tr-fundo-op ' + ((cliente.fundo_quadro || 'azul') === k ? 'on' : '')} style={{ background: bg }} onClick={() => supabase.from('clientes').update({ fundo_quadro: k }).eq('id', cliente.id)}>{nome}</button>
        ))}
      </div>
      {msg && <div className="sub" style={{ marginTop: 8 }}>{msg}</div>}
    </section>
  )
}

function TipoPortal({ cliente }) {
  const [local, setLocal] = useState(cliente.portal_local || 'franklin')
  const teatro = !!cliente.portal_local
  const salvar = (v) => supabase.from('clientes').update({ portal_local: v }).eq('id', cliente.id)
  return <section className="card">
    <h2>Tipo de portal</h2>
    <div className="sub" style={{ marginBottom: 10 }}>Define o que as pessoas autorizadas abaixo enxergam quando entram como cliente.</div>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button className={'btn ' + (!teatro ? '' : 'sec')} onClick={() => salvar(null)}>{!teatro ? '✓ ' : ''}Cliente · campanhas e entregas</button>
      <button className={'btn ' + (teatro ? '' : 'sec')} onClick={() => salvar(local || 'franklin')}>{teatro ? '✓ ' : ''}Teatro · eventos e pedidos</button>
    </div>
    {teatro && <label className="campo" style={{ marginTop: 10, maxWidth: 420 }}>Mostrar os eventos cujo local tem a palavra
      <input value={local} onChange={(e) => setLocal(e.target.value)} onBlur={() => local.trim() && salvar(local.trim())} />
      <span className="sub">Ex.: “franklin” mostra todos os eventos no Teatro Maestro Franklin.</span>
    </label>}
  </section>
}
