import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, horasAtras } from '../util'
import { useSessao } from '../sessao'

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const STATUS = { pedido: ['Pedido recebido', 'p-red'], montando: ['Em montagem', 'p-amb'], enviado: ['Enviado', 'p-blu'], aprovado: ['Aprovado', 'p-grn'], recusado: ['Recusado', 'p-gry'] }

export default function Orcamentos() {
  const [aberto, setAberto] = useState(null)
  const [servicosAberto, setServicosAberto] = useState(false)
  const lista = useDados(() => supabase.from('orcamentos').select('*, clientes(nome), orcamento_itens(quantidade, valor_unitario)').order('pedido_em', { ascending: false }), ['orcamentos', 'orcamento_itens']).dados || []

  const total = (o) => (o.orcamento_itens || []).reduce((s, i) => s + i.quantidade * i.valor_unitario, 0) - (Number(o.desconto) || 0)
  const abertos = lista.filter((o) => ['pedido', 'montando'].includes(o.status))

  return (
    <>
      <div className="topo">
        <div><div className="sub">Prioridade: responder rápido quem pediu</div><h1>Orçamentos</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn sec" onClick={() => setServicosAberto(true)}>Tabela de serviços</button>
          <button className="btn" onClick={() => setAberto({})}>+ Novo orçamento</button>
        </div>
      </div>
      {!!abertos.length && <div className="alerta"><span className="tag">RESPONDER</span><b>{abertos.length} orçamento(s) esperando · o mais antigo há {horasAtras(abertos[abertos.length - 1].pedido_em)} h</b></div>}
      <div className="card" style={{ overflowX: 'auto' }}>
        {!lista.length && <div className="vazio">Nenhum orçamento ainda.</div>}
        {!!lista.length && (
          <table className="tabela">
            <thead><tr><th>Nº</th><th>Cliente / projeto</th><th>Status</th><th>Pedido</th><th style={{ textAlign: 'right' }}>Total</th><th></th></tr></thead>
            <tbody>
              {lista.map((o) => (
                <tr key={o.id}>
                  <td><b>{o.numero}</b></td>
                  <td><b>{o.clientes?.nome || '—'}</b><div className="sub">{o.projeto}</div></td>
                  <td><span className={'pill ' + STATUS[o.status][1]}>{STATUS[o.status][0]}</span></td>
                  <td>{dataCurta(o.pedido_em)}{['pedido', 'montando'].includes(o.status) && <div className="sub" style={{ color: '#B42318' }}>há {horasAtras(o.pedido_em)} h</div>}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{brl(total(o))}</td>
                  <td style={{ textAlign: 'right' }}><button className="btn sec peq" onClick={() => setAberto(o)}>Abrir</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {aberto && <Editor orc={aberto} onFechar={() => setAberto(null)} />}
      {servicosAberto && <Servicos onFechar={() => setServicosAberto(false)} />}
    </>
  )
}

function Editor({ orc, onFechar }) {
  const { perfil } = useSessao()
  const clientes = useDados(() => supabase.from('clientes').select('*').order('nome'), ['clientes']).dados || []
  const servicos = useDados(() => supabase.from('servicos').select('*').eq('ativo', true).order('nome'), ['servicos']).dados || []
  const validadePadrao = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
  const [f, setF] = useState({
    cliente_id: orc.cliente_id || '', projeto: orc.projeto || '', descricao: orc.descricao || '', status: orc.status || 'pedido',
    validade: orc.validade || validadePadrao, desconto: orc.desconto || 0,
    condicoes: orc.condicoes || '50% de sinal na aprovação e 50% na entrega. PIX ou transferência.',
  })
  const [itens, setItens] = useState(null)
  const [id, setId] = useState(orc.id)
  const [numero, setNumero] = useState(orc.numero)
  const [erro, setErro] = useState('')
  const [imprimir, setImprimir] = useState(false)
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    if (orc.id) supabase.from('orcamento_itens').select('*').eq('orcamento_id', orc.id).order('ordem').then(({ data }) => setItens(data || []))
    else setItens([])
  }, [orc.id])
  if (itens === null) return null

  const subtotal = itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0)
  const total = subtotal - (Number(f.desconto) || 0)
  const cliente = clientes.find((c) => c.id === f.cliente_id)

  function addItem(s) {
    setItens([...itens, { descricao: s?.nome || '', detalhe: s?.descricao || '', quantidade: 1, valor_unitario: s?.preco || 0, servico_id: s?.id || null }])
  }
  const mudaItem = (i, k) => (e) => setItens(itens.map((it, j) => (j === i ? { ...it, [k]: e.target.value } : it)))

  async function salvar() {
    setErro('')
    if (!f.projeto) { setErro('Dê um nome ao projeto.'); return false }
    const dados = { ...f, cliente_id: f.cliente_id || null, desconto: Number(f.desconto) || 0, responsavel_id: orc.responsavel_id || perfil.id, enviado_em: f.status === 'enviado' && !orc.enviado_em ? new Date().toISOString() : orc.enviado_em || null }
    const r = id ? await supabase.from('orcamentos').update(dados).eq('id', id).select().single() : await supabase.from('orcamentos').insert(dados).select().single()
    if (r.error) { setErro(r.error.message); return false }
    setId(r.data.id); setNumero(r.data.numero)
    await supabase.from('orcamento_itens').delete().eq('orcamento_id', r.data.id)
    if (itens.length) await supabase.from('orcamento_itens').insert(itens.map((it, k) => ({ orcamento_id: r.data.id, servico_id: it.servico_id || null, descricao: it.descricao, detalhe: it.detalhe, quantidade: Number(it.quantidade) || 0, valor_unitario: Number(it.valor_unitario) || 0, ordem: k })))
    return true
  }

  if (imprimir) return <Folha numero={numero} f={f} cliente={cliente} itens={itens} subtotal={subtotal} total={total} onVoltar={() => setImprimir(false)} />

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" style={{ width: 'min(860px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <h2>{numero ? `Orçamento ${numero}` : 'Novo orçamento'}</h2>
        <div className="form">
          <label className="campo">Cliente<select value={f.cliente_id} onChange={muda('cliente_id')}><option value="">—</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
          <label className="campo">Status<select value={f.status} onChange={muda('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Projeto<input value={f.projeto} onChange={muda('projeto')} placeholder="Ex.: Podcast mensal · 4 episódios" /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Descrição curta<input value={f.descricao} onChange={muda('descricao')} placeholder="Ex.: Gravação no Estúdio 2, edição e cortes" /></label>
        </div>

        <div className="campo">Serviços
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {servicos.map((s) => <button key={s.id} type="button" className="btn sec peq" onClick={() => addItem(s)}>+ {s.nome}</button>)}
            <button type="button" className="btn sec peq" onClick={() => addItem()}>+ Item livre</button>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tabela">
            <thead><tr><th>Serviço</th><th>Qtd</th><th>Valor un.</th><th style={{ textAlign: 'right' }}>Total</th><th></th></tr></thead>
            <tbody>
              {itens.map((it, i) => (
                <tr key={i}>
                  <td><input value={it.descricao} onChange={mudaItem(i, 'descricao')} style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 8, padding: 8 }} /><input value={it.detalhe || ''} onChange={mudaItem(i, 'detalhe')} placeholder="detalhe" style={{ width: '100%', border: 0, fontSize: 12.5, color: 'var(--muted)', padding: '4px 8px' }} /></td>
                  <td><input type="number" min="0" step="1" value={it.quantidade} onChange={mudaItem(i, 'quantidade')} style={{ width: 70, border: '1px solid var(--line)', borderRadius: 8, padding: 8 }} /></td>
                  <td><input type="number" min="0" step="0.01" value={it.valor_unitario} onChange={mudaItem(i, 'valor_unitario')} style={{ width: 110, border: '1px solid var(--line)', borderRadius: 8, padding: 8 }} /></td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{brl(it.quantidade * it.valor_unitario)}</td>
                  <td><button className="btn sec peq" onClick={() => setItens(itens.filter((_, j) => j !== i))} aria-label="Remover item">×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!itens.length && <div className="vazio">Adicione serviços acima.</div>}
        </div>

        <div className="form">
          <label className="campo">Desconto (R$)<input type="number" min="0" step="0.01" value={f.desconto} onChange={muda('desconto')} /></label>
          <label className="campo">Válido até<input type="date" value={f.validade} onChange={muda('validade')} /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Condições de pagamento e prazos<textarea value={f.condicoes} onChange={muda('condicoes')} /></label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, fontSize: 15 }}>
          <span>Subtotal <b>{brl(subtotal)}</b></span><span>Total <b style={{ fontSize: 20 }}>{brl(total)}</b></span>
        </div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes">
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          <button className="btn sec" onClick={async () => { if (await salvar()) setImprimir(true) }}>Gerar PDF</button>
          <button className="btn" onClick={async () => { if (await salvar()) onFechar() }}>Salvar</button>
        </div>
      </div>
    </div>
  )
}

function Folha({ numero, f, cliente, itens, subtotal, total, onVoltar }) {
  const hoje = new Date().toLocaleDateString('pt-BR')
  return (
    <div className="modal-fundo" style={{ alignItems: 'flex-start', overflow: 'auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
        <div className="nao-imprimir acoes" style={{ background: '#fff', padding: 10, borderRadius: 14 }}>
          <button className="btn sec" onClick={onVoltar}>Voltar</button>
          <button className="btn" onClick={() => window.print()}>Imprimir / Salvar PDF</button>
        </div>
        <div className="imprimir" style={{ width: 794, minHeight: 1123, background: '#fff', color: '#151A21', fontFamily: 'Inter, sans-serif', display: 'flex', flexDirection: 'column' }}>
          <div style={{ height: 10, background: '#151A21' }} />
          <div style={{ padding: '34px 56px', display: 'flex', flexDirection: 'column', gap: 20, flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ width: 42, height: 42, borderRadius: '50%', border: '1.5px solid #151A21', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>S</span>
                <div><b style={{ fontSize: 17, letterSpacing: 3 }}>SOLAIRA STUDIOS</b><div style={{ fontSize: 12, color: '#5F6B7A' }}>Solaira AudioVisual · Áudio · Vídeo · Foto · Eventos</div></div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 12, color: '#5F6B7A' }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.2, color: '#151A21' }}>ORÇAMENTO</div>
                <b style={{ fontSize: 16, color: '#151A21' }}>Nº {numero}</b><div>Emitido em {hoje}</div>{f.validade && <div>Válido até {new Date(f.validade + 'T12:00').toLocaleDateString('pt-BR')}</div>}
              </div>
            </div>
            <div style={{ background: '#F4F2EE', borderRadius: 16, padding: '20px 22px', display: 'flex', justifyContent: 'space-between', gap: 20 }}>
              <div style={{ flex: 1 }}><div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: '#5F6B7A' }}>PROJETO</div><div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.15 }}>{f.projeto}</div>{f.descricao && <div style={{ fontSize: 13, color: '#4A5463', marginTop: 4 }}>{f.descricao}</div>}</div>
              <div style={{ width: 210, borderLeft: '1px solid #DAD6CE', paddingLeft: 18, fontSize: 13 }}><div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, color: '#5F6B7A' }}>PARA</div><b style={{ fontSize: 15 }}>{cliente?.nome || '—'}</b>{cliente?.contato && <div>A/C {cliente.contato}</div>}{(cliente?.email || cliente?.telefone) && <div style={{ color: '#4A5463' }}>{[cliente.email, cliente.telefone].filter(Boolean).join(' · ')}</div>}</div>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr style={{ borderBottom: '2px solid #151A21', fontSize: 11, letterSpacing: .8, color: '#5F6B7A' }}><th style={{ textAlign: 'left', padding: '8px 0' }}>SERVIÇO</th><th style={{ textAlign: 'right' }}>QTD</th><th style={{ textAlign: 'right' }}>VALOR UN.</th><th style={{ textAlign: 'right' }}>TOTAL</th></tr></thead>
              <tbody>{itens.map((it, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #E6E8EC' }}>
                  <td style={{ padding: '10px 0' }}><b style={{ fontSize: 14 }}>{it.descricao}</b>{it.detalhe && <div style={{ color: '#5F6B7A', fontSize: 12 }}>{it.detalhe}</div>}</td>
                  <td style={{ textAlign: 'right' }}>{Number(it.quantidade)}</td><td style={{ textAlign: 'right' }}>{brl(it.valor_unitario)}</td><td style={{ textAlign: 'right' }}>{brl(it.quantidade * it.valor_unitario)}</td>
                </tr>))}</tbody>
            </table>
            <div style={{ alignSelf: 'flex-end', width: 300, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4A5463' }}><span>Subtotal</span><span>{brl(subtotal)}</span></div>
              {Number(f.desconto) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4A5463' }}><span>Desconto</span><span>− {brl(f.desconto)}</span></div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', background: '#151A21', color: '#fff', borderRadius: 12, padding: '12px 16px' }}><b>Total</b><b style={{ fontSize: 20 }}>{brl(total)}</b></div>
            </div>
            {f.condicoes && <div style={{ border: '1px solid #E6E8EC', borderRadius: 14, padding: '14px 18px', fontSize: 13, lineHeight: 1.5 }}><b>Condições</b><div style={{ color: '#4A5463', whiteSpace: 'pre-line' }}>{f.condicoes}</div></div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto', paddingTop: 30 }}><div style={{ width: 240, borderTop: '1px solid #151A21', textAlign: 'center', fontSize: 12, color: '#5F6B7A', paddingTop: 6 }}>Assinatura do cliente</div></div>
          </div>
          <div style={{ padding: '16px 56px 26px', display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#5F6B7A', borderTop: '1px solid #EEF0F3' }}>
            <span>SOLAIRA PRODUCOES ARTISTICAS E MUSICAIS LTDA · CNPJ 09.203.135/0001-29</span><span>Volta Redonda – RJ · solairastudios.com</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function Servicos({ onFechar }) {
  const servicos = useDados(() => supabase.from('servicos').select('*').order('nome'), ['servicos']).dados || []
  const [novo, setNovo] = useState({ nome: '', descricao: '', preco: '' })
  async function add(e) {
    e.preventDefault()
    await supabase.from('servicos').insert({ ...novo, preco: Number(novo.preco) || 0 })
    setNovo({ nome: '', descricao: '', preco: '' })
  }
  async function muda(s, k, v) { await supabase.from('servicos').update({ [k]: k === 'preco' ? Number(v) || 0 : v }).eq('id', s.id) }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" style={{ width: 'min(760px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <h2>Tabela de serviços</h2>
        <div className="sub">Preços padrão que aparecem ao montar um orçamento.</div>
        <table className="tabela"><thead><tr><th>Serviço</th><th>Detalhe</th><th>Preço (R$)</th><th>Ativo</th></tr></thead>
          <tbody>{servicos.map((s) => (
            <tr key={s.id}>
              <td><input defaultValue={s.nome} onBlur={(e) => muda(s, 'nome', e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 8, width: '100%' }} /></td>
              <td><input defaultValue={s.descricao || ''} onBlur={(e) => muda(s, 'descricao', e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 8, width: '100%' }} /></td>
              <td><input type="number" defaultValue={s.preco} onBlur={(e) => muda(s, 'preco', e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: 8, width: 110 }} /></td>
              <td><input type="checkbox" defaultChecked={s.ativo} onChange={(e) => muda(s, 'ativo', e.target.checked)} aria-label="Serviço ativo" /></td>
            </tr>))}</tbody>
        </table>
        <form className="form" onSubmit={add}>
          <label className="campo">Novo serviço<input required value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} placeholder="Ex.: Locação Estúdio 2 (3h)" /></label>
          <label className="campo">Detalhe<input value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} /></label>
          <label className="campo">Preço (R$)<input type="number" step="0.01" value={novo.preco} onChange={(e) => setNovo({ ...novo, preco: e.target.value })} /></label>
          <button className="btn" style={{ alignSelf: 'end' }}>Adicionar</button>
        </form>
        <div className="acoes"><button className="btn sec" onClick={onFechar}>Fechar</button></div>
      </div>
    </div>
  )
}
