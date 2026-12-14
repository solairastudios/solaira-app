import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'

const CATS = { recorrente: ['Recorrente', 'p-grn'], esporadico: ['Esporádico', 'p-amb'], avulso: ['Avulso', 'p-gry'] }

export default function Clientes() {
  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState('')
  const [aberto, setAberto] = useState(null)
  const ir = useNavigate()
  const cards = useDados(() => supabase.from('cliente_cards').select('cliente_id, coluna'), ['cliente_cards']).dados || []
  const acessos = useDados(() => supabase.from('cliente_acessos').select('cliente_id'), ['cliente_acessos']).dados || []
  const clientes = useDados(() => supabase.from('clientes').select('*, cliente_contatos(id, nome, cargo, demanda, principal)').order('nome'), ['clientes', 'cliente_contatos']).dados || []
  const lista = clientes.filter((c) => (!cat || (cat === 'teatro' ? !!c.portal_local : c.categoria === cat)) && [c.nome, c.razao_social, ...(c.cliente_contatos || []).map((k) => k.nome)].join(' ').toLowerCase().includes(busca.toLowerCase()))

  const portal = (id) => {
    const meus = cards.filter((x) => x.cliente_id === id)
    const aprov = meus.filter((x) => x.coluna === 'aprovacao').length
    const ideias = meus.filter((x) => x.coluna === 'ideia').length
    const n = acessos.filter((a) => a.cliente_id === id).length
    return (
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {n ? <span className="pill p-grn">🔑 {n} {n === 1 ? 'acesso' : 'acessos'}</span> : <span className="sub">sem acesso</span>}
        {!!meus.length && <span className="pill p-gry">{meus.length} cartões</span>}
        {!!aprov && <span className="pill p-amb">{aprov} em aprovação</span>}
        {!!ideias && <span className="pill p-blu">{ideias} {ideias === 1 ? 'ideia' : 'ideias'}</span>}
      </div>
    )
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">{clientes.length} clientes · empresa, dados da nota e contatos de cada demanda</div><h1>Clientes</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label><span className="sr">Buscar</span><input placeholder="Buscar empresa ou contato…" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px', minHeight: 44 }} /></label>
          <button className="btn" onClick={() => setAberto({})}>+ Novo cliente</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className={'btn peq ' + (cat === '' ? '' : 'sec')} onClick={() => setCat('')}>Todos</button>
        {Object.entries(CATS).map(([k, v]) => <button key={k} className={'btn peq ' + (cat === k ? '' : 'sec')} onClick={() => setCat(k)}>{v[0]} · {clientes.filter((c) => c.categoria === k).length}</button>)}
        {clientes.some((c) => c.portal_local) && <button className={'btn peq ' + (cat === 'teatro' ? '' : 'sec')} onClick={() => setCat('teatro')}>🎭 Teatro · {clientes.filter((c) => c.portal_local).length}</button>}
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        {!lista.length && <div className="vazio">Nenhum cliente aqui.</div>}
        {!!lista.length && (
          <table className="tabela">
            <thead><tr><th>Empresa</th><th>Categoria</th><th>Contatos</th><th>Portal do cliente</th><th>Telefone</th><th></th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.nome}</b>{c.documento && <div className="sub">CNPJ/CPF {c.documento}</div>}</td>
                  <td><span className={'pill ' + (CATS[c.categoria] || CATS.avulso)[1]}>{(CATS[c.categoria] || CATS.avulso)[0]}</span>{c.portal_local && <div style={{ marginTop: 4 }}><span className="pill p-blu">🎭 Teatro</span></div>}</td>
                  <td>{(c.cliente_contatos || []).length ? (c.cliente_contatos || []).map((k) => <div key={k.id} style={{ fontSize: 13 }}><b>{k.nome}</b>{k.cargo ? ` · ${k.cargo}` : ''}{k.demanda ? <span className="sub"> · {k.demanda}</span> : ''}</div>) : <span className="sub">—</span>}</td>
                  <td>{portal(c.id)}</td>
                  <td>{c.telefone || '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}><button className="btn peq" onClick={() => ir('/clientes/' + c.id)}>Abrir portal</button> <button className="btn sec peq" onClick={() => ir('/ver-cliente/' + c.id)} title="Ver o portal como o cliente vê">👁 Ver como</button> <button className="btn sec peq" onClick={() => setAberto(c)}>Cadastro</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {aberto && <ClienteModal c={aberto} onFechar={() => setAberto(null)} />}
    </>
  )
}

export function ClienteModal({ c, onFechar }) {
  const [f, setF] = useState({ nome: c.nome || '', razao_social: c.razao_social || '', documento: c.documento || '', endereco: c.endereco || '', telefone: c.telefone || '', email: c.email || '', categoria: c.categoria || 'recorrente', observacoes: c.observacoes || '', portal_local: c.portal_local || '' })
  const [teatro, setTeatro] = useState(!!c.portal_local)
  const [contatos, setContatos] = useState([])
  const [removidos, setRemovidos] = useState([])
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (c.id) supabase.from('cliente_contatos').select('*').eq('cliente_id', c.id).order('criado_em').then(({ data }) => setContatos(data || []))
  }, [c.id])
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const mudaC = (i, k) => (e) => setContatos(contatos.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    const dados = { ...f, recorrente: f.categoria === 'recorrente', portal_local: teatro ? f.portal_local.trim() : null }
    if (teatro && !dados.portal_local) { setErro('Escreva a palavra que identifica o teatro no local do evento (ex.: franklin).'); return }
    const r = c.id ? await supabase.from('clientes').update(dados).eq('id', c.id).select().single() : await supabase.from('clientes').insert(dados).select().single()
    if (r.error) { setErro(r.error.message); return }
    for (const id of removidos) await supabase.from('cliente_contatos').delete().eq('id', id)
    for (const k of contatos.filter((x) => x.nome?.trim())) {
      const linha = { cliente_id: r.data.id, nome: k.nome, cargo: k.cargo || null, demanda: k.demanda || null, telefone: k.telefone || null, email: k.email || null }
      if (k.id) await supabase.from('cliente_contatos').update(linha).eq('id', k.id)
      else await supabase.from('cliente_contatos').insert(linha)
    }
    onFechar()
  }

  const inp = { border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', width: '100%' }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" style={{ width: 'min(820px, 100%)' }} onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>{c.id ? c.nome : 'Novo cliente'}</h2>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: 'var(--muted)' }}>EMPRESA · DADOS PARA NOTA FISCAL</div>
        <div className="form">
          <label className="campo">Nome (como vocês chamam)<input required value={f.nome} onChange={muda('nome')} placeholder="Ex.: Royal" /></label>
          <label className="campo">Razão social<input value={f.razao_social} onChange={muda('razao_social')} /></label>
          <label className="campo">CNPJ / CPF<input value={f.documento} onChange={muda('documento')} /></label>
          <label className="campo">Categoria<select value={f.categoria} onChange={muda('categoria')}><option value="recorrente">Recorrente</option><option value="esporadico">Esporádico</option><option value="avulso">Avulso</option></select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Endereço<input value={f.endereco} onChange={muda('endereco')} /></label>
          <label className="campo">Telefone da empresa<input value={f.telefone} onChange={muda('telefone')} /></label>
          <label className="campo">E-mail da empresa / financeiro<input type="email" value={f.email} onChange={muda('email')} /></label>
          <label className="campo">Tipo de portal
            <select value={teatro ? 'teatro' : 'cliente'} onChange={(e) => setTeatro(e.target.value === 'teatro')}>
              <option value="cliente">Cliente · campanhas e entregas</option>
              <option value="teatro">Teatro · eventos e pedidos</option>
            </select>
          </label>
          {teatro && <label className="campo">Palavra que identifica o teatro no local do evento
            <input value={f.portal_local} onChange={muda('portal_local')} placeholder="franklin" />
            <span className="sub">O portal mostra todo evento cujo local tenha essa palavra. Ex.: “franklin” pega o Teatro Maestro Franklin.</span>
          </label>}
        </div>

        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: 'var(--muted)', marginTop: 6 }}>CONTATOS · QUEM PEDE CADA DEMANDA</div>
        {contatos.map((k, i) => (
          <div key={k.id || i} className="card" style={{ background: 'var(--soft)', padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
            <input aria-label="Nome do contato" placeholder="Nome (ex.: Silvia)" value={k.nome || ''} onChange={mudaC(i, 'nome')} style={inp} />
            <input aria-label="Cargo" placeholder="Cargo (ex.: gerente de marketing)" value={k.cargo || ''} onChange={mudaC(i, 'cargo')} style={inp} />
            <input aria-label="Demanda" placeholder="Demanda (ex.: vídeos institucionais)" value={k.demanda || ''} onChange={mudaC(i, 'demanda')} style={inp} />
            <input aria-label="Telefone" placeholder="Telefone / WhatsApp" value={k.telefone || ''} onChange={mudaC(i, 'telefone')} style={inp} />
            <input aria-label="E-mail" placeholder="E-mail" value={k.email || ''} onChange={mudaC(i, 'email')} style={inp} />
            <button type="button" className="btn sec peq" onClick={() => { if (k.id) setRemovidos([...removidos, k.id]); setContatos(contatos.filter((_, j) => j !== i)) }}>Remover</button>
          </div>
        ))}
        <button type="button" className="btn sec peq" style={{ alignSelf: 'flex-start' }} onClick={() => setContatos([...contatos, { nome: '' }])}>+ Contato</button>

        <label className="campo">Observações<textarea value={f.observacoes} onChange={muda('observacoes')} /></label>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button className="btn">Salvar</button></div>
      </form>
    </div>
  )
}
