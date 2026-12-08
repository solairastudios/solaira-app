import { useEffect, useRef, useState } from 'react'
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
    cliente_id: orc.cliente_id || '', contato_id: orc.contato_id || '', projeto: orc.projeto || '', descricao: orc.descricao || '', status: orc.status || 'pedido',
    validade: orc.validade || validadePadrao, desconto: orc.desconto || 0,
    evento_data: orc.evento_data || '', evento_local: orc.evento_local || '', prazo_entrega: orc.prazo_entrega || '', observacoes: orc.observacoes || '',
    condicoes: orc.condicoes || '50% de sinal na aprovação e 50% na entrega. PIX ou transferência.',
  })
  const [itens, setItens] = useState(null)
  const [contatos, setContatos] = useState([])
  const [id, setId] = useState(orc.id)
  const [numero, setNumero] = useState(orc.numero)
  const [erro, setErro] = useState('')
  const [ver, setVer] = useState(false)
  const [responsavel, setResponsavel] = useState('')
  useEffect(() => { supabase.from('perfis').select('nome').eq('id', orc.responsavel_id || perfil.id).single().then(({ data }) => setResponsavel(data?.nome || '')) }, [orc.responsavel_id, perfil.id])
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => {
    if (orc.id) supabase.from('orcamento_itens').select('*').eq('orcamento_id', orc.id).order('ordem').then(({ data }) => setItens(data || []))
    else setItens([])
  }, [orc.id])
  useEffect(() => {
    if (!f.cliente_id) { setContatos([]); return }
    supabase.from('cliente_contatos').select('*').eq('cliente_id', f.cliente_id).order('nome').then(({ data }) => setContatos(data || []))
  }, [f.cliente_id])
  if (itens === null) return null

  const subtotal = itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0)
  const total = subtotal - (Number(f.desconto) || 0)
  const cliente = clientes.find((c) => c.id === f.cliente_id)
  const contato = contatos.find((c) => c.id === f.contato_id)

  function addItem(s) {
    setItens([...itens, { descricao: s?.nome || '', detalhe: s?.descricao || '', quantidade: 1, valor_unitario: s?.preco || 0, servico_id: s?.id || null }])
  }
  const mudaItem = (i, k) => (e) => setItens(itens.map((it, j) => (j === i ? { ...it, [k]: e.target.value } : it)))
  const campoTab = { width: '100%', border: '1px solid var(--line)', borderRadius: 8, padding: 8 }

  async function salvar(extra = {}) {
    setErro('')
    if (!f.projeto) { setErro('Dê um nome ao projeto.'); return false }
    const st = extra.status || f.status
    const dados = { ...f, ...extra, cliente_id: f.cliente_id || null, contato_id: f.contato_id || null, desconto: Number(f.desconto) || 0, responsavel_id: orc.responsavel_id || perfil.id, enviado_em: st === 'enviado' && !orc.enviado_em ? new Date().toISOString() : orc.enviado_em || null }
    const r = id ? await supabase.from('orcamentos').update(dados).eq('id', id).select().single() : await supabase.from('orcamentos').insert(dados).select().single()
    if (r.error) { setErro(r.error.message); return false }
    setId(r.data.id); setNumero(r.data.numero)
    if (extra.status) setF((x) => ({ ...x, status: extra.status }))
    await supabase.from('orcamento_itens').delete().eq('orcamento_id', r.data.id)
    if (itens.length) await supabase.from('orcamento_itens').insert(itens.map((it, k) => ({ orcamento_id: r.data.id, servico_id: it.servico_id || null, descricao: it.descricao, detalhe: it.detalhe, quantidade: Number(it.quantidade) || 0, valor_unitario: Number(it.valor_unitario) || 0, ordem: k })))
    return true
  }

  if (ver) return <Visualizar numero={numero} f={f} cliente={cliente} contato={contato} responsavel={responsavel} itens={itens} subtotal={subtotal} total={total} onVoltar={() => setVer(false)}
    onEnviado={() => ['pedido', 'montando'].includes(f.status) && salvar({ status: 'enviado' })} />

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" style={{ width: 'min(900px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <h2>{numero ? `Orçamento ${numero}` : 'Novo orçamento'}</h2>
        <div className="form">
          <label className="campo">Cliente<select value={f.cliente_id} onChange={(e) => setF({ ...f, cliente_id: e.target.value, contato_id: '' })}><option value="">—</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
          <label className="campo">A/C (contato)<select value={f.contato_id} onChange={muda('contato_id')} disabled={!contatos.length}><option value="">{contatos.length ? '—' : 'sem contatos cadastrados'}</option>{contatos.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.cargo ? ` · ${c.cargo}` : ''}</option>)}</select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Projeto<input value={f.projeto} onChange={muda('projeto')} placeholder="Ex.: Cobertura audiovisual · Festa de fim de ano" /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Escopo (o que vamos entregar)<textarea value={f.descricao} onChange={muda('descricao')} rows={6} placeholder={'Use - no começo da linha para tópicos e **texto** para negrito.\n- Captação de imagens para VT de 30 segundos\n- Edição e finalização em Full HD'} /></label>
          <label className="campo">Data do evento / gravação<input value={f.evento_data} onChange={muda('evento_data')} placeholder="Ex.: 12/12/2026, das 16h às 20h" /></label>
          <label className="campo">Local<input value={f.evento_local} onChange={muda('evento_local')} placeholder="Ex.: Teatro Maestro Franklin · Solaira Studios" /></label>
          <label className="campo">Status<select value={f.status} onChange={muda('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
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
                  <td style={{ minWidth: 240 }}><input value={it.descricao} onChange={mudaItem(i, 'descricao')} style={campoTab} aria-label="Serviço" /><input value={it.detalhe || ''} onChange={mudaItem(i, 'detalhe')} placeholder="detalhe (aparece em letra menor)" style={{ ...campoTab, border: 0, fontSize: 12.5, color: 'var(--muted)', background: 'transparent' }} aria-label="Detalhe" /></td>
                  <td><input type="number" min="0" step="1" value={it.quantidade} onChange={mudaItem(i, 'quantidade')} style={{ ...campoTab, width: 70 }} aria-label="Quantidade" /></td>
                  <td><input type="number" min="0" step="0.01" value={it.valor_unitario} onChange={mudaItem(i, 'valor_unitario')} style={{ ...campoTab, width: 110 }} aria-label="Valor unitário" /></td>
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
          <label className="campo">Prazo de entrega<input value={f.prazo_entrega} onChange={muda('prazo_entrega')} placeholder="Ex.: fotos em 7 dias, vídeo em 15 dias" /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Condições de pagamento<textarea value={f.condicoes} onChange={muda('condicoes')} /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Observações (opcional)<textarea value={f.observacoes} onChange={muda('observacoes')} placeholder="Ex.: Valor referente à execução dos serviços descritos, incluindo despesas de envio e impostos." /></label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, fontSize: 15 }}>
          <span>Subtotal <b>{brl(subtotal)}</b></span><span>Total <b style={{ fontSize: 20 }}>{brl(total)}</b></span>
        </div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes">
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          <button className="btn sec" onClick={async () => { if (await salvar()) onFechar() }}>Salvar</button>
          <button className="btn" onClick={async () => { if (await salvar()) setVer(true) }}>Visualizar</button>
        </div>
      </div>
    </div>
  )
}

const dataBR = (d) => d ? new Date(d + 'T12:00').toLocaleDateString('pt-BR') : ''
const nomeArquivo = (numero, cliente) => `Orcamento ${numero || ''} ${cliente || ''}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w .-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf'

function Visualizar({ numero, f, cliente, contato, responsavel, itens, subtotal, total, onVoltar, onEnviado }) {
  const folha = useRef(null)
  const [larg, setLarg] = useState(window.innerWidth)
  const [gerando, setGerando] = useState('')
  useEffect(() => { const r = () => setLarg(window.innerWidth); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r) }, [])
  const escala = gerando ? 1 : Math.min(1, (larg - 24) / 794)
  const arquivo = nomeArquivo(numero, cliente?.nome)

  async function pdf() {
    const html2pdf = (await import('html2pdf.js')).default
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    return html2pdf().set({
      margin: 0, filename: arquivo, image: { type: 'jpeg', quality: 0.96 },
      html2canvas: { scale: 2, backgroundColor: '#ffffff', useCORS: true },
      jsPDF: { unit: 'px', format: [794, 1123], hotfixes: ['px_scaling'] },
      pagebreak: { mode: ['css'], avoid: ['tr', '.evitar'] },
    }).from(folha.current).outputPdf('blob')
  }
  function baixar(blob) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = arquivo; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }
  async function acao(tipo) {
    setGerando(tipo === 'whats' ? 'Preparando para o WhatsApp…' : 'Gerando PDF…')
    try {
      const blob = await pdf()
      if (tipo === 'baixar') { baixar(blob); return }
      const texto = `Olá${contato?.nome ? ', ' + contato.nome.split(' ')[0] : ''}! Segue o orçamento ${numero} · ${f.projeto} da Solaira Studios. Qualquer dúvida, estou à disposição.`
      const file = new File([blob], arquivo, { type: 'application/pdf' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Orçamento ${numero}`, text: texto }).catch(() => {})
      } else {
        baixar(blob)
        let fone = (contato?.telefone || cliente?.telefone || '').replace(/\D/g, '')
        if (fone && !fone.startsWith('55')) fone = '55' + fone
        window.open(`https://wa.me/${fone}?text=${encodeURIComponent(texto + ' (PDF em anexo)')}`, '_blank')
      }
      onEnviado?.()
    } finally { setGerando('') }
  }

  return (
    <div className="modal-fundo" style={{ alignItems: 'flex-start', overflow: 'auto', padding: '0 12px 40px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', width: '100%' }}>
        <div className="previa-barra">
          <button className="btn sec" onClick={onVoltar}>← Editar</button>
          <span className="sub" style={{ flex: 1, minWidth: 120 }}>Prévia do PDF · {arquivo}</span>
          <button className="btn sec" disabled={!!gerando} onClick={() => acao('baixar')}>Baixar PDF</button>
          <button className="btn" disabled={!!gerando} onClick={() => acao('whats')} style={{ background: '#25D366', color: '#05230F' }}>Enviar no WhatsApp</button>
        </div>
        {gerando && <div className="pill p-amb">{gerando}</div>}
        <div style={{ zoom: escala, boxShadow: '0 20px 60px rgba(0,0,0,.5)' }}>
          <div ref={folha}><Folha numero={numero} f={f} cliente={cliente} contato={contato} responsavel={responsavel} itens={itens} subtotal={subtotal} total={total} /></div>
        </div>
      </div>
    </div>
  )
}

const TINTA = '#111214', CINZA = '#6B7280', LINHA = '#E4E4E7'
const rot = { fontSize: 10, fontWeight: 700, letterSpacing: 1.6, color: CINZA }

function negrito(t) {
  return t.split(/\*\*(.+?)\*\*/g).map((x, i) => i % 2 ? <b key={i} style={{ color: TINTA }}>{x}</b> : x)
}
function Texto({ texto }) {
  const blocos = []
  for (const l of (texto || '').split('\n')) {
    const t = l.trim()
    if (!t) { blocos.push({ tipo: 'esp' }); continue }
    if (/^#+\s/.test(t)) blocos.push({ tipo: 'tit', t: t.replace(/^#+\s*/, '') })
    else if (/^[-•*]\s/.test(t)) blocos.push({ tipo: 'item', t: t.replace(/^[-•*]\s*/, '') })
    else blocos.push({ tipo: 'p', t })
  }
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, lineHeight: 1.6, color: '#2A2E35' }}>
    {blocos.map((b, i) => b.tipo === 'esp' ? <div key={i} style={{ height: 4 }} />
      : b.tipo === 'tit' ? <div key={i} style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, color: TINTA, textTransform: 'uppercase', marginTop: 2 }}>{negrito(b.t)}</div>
      : b.tipo === 'item' ? <div key={i} style={{ display: 'flex', gap: 10, paddingLeft: 2 }}><span style={{ width: 5, height: 5, background: TINTA, borderRadius: '50%', marginTop: 8, flex: 'none' }} /><span>{negrito(b.t)}</span></div>
      : <div key={i}>{negrito(b.t)}</div>)}
  </div>
}
function Ondas({ style }) {
  return <svg width="420" height="260" viewBox="0 0 420 260" style={{ position: 'absolute', pointerEvents: 'none', ...style }} aria-hidden="true">
    {Array.from({ length: 16 }, (_, i) => <path key={i} d={`M ${40 + i * 24} -10 C ${150 + i * 18} ${70 + i * 6}, ${260 + i * 8} ${60 + i * 9}, 430 ${150 + i * 9}`} fill="none" stroke="#C9CBD1" strokeWidth="0.8" opacity={0.9 - i * 0.04} />)}
  </svg>
}
function Logo() {
  return <div style={{ textAlign: 'right' }}>
    <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1.4, lineHeight: 1, color: TINTA }}>solaira</div>
    <div style={{ fontSize: 9, letterSpacing: .4, color: '#3F444C', marginTop: 3 }}>produtora audiovisual</div>
  </div>
}

export function Folha({ numero, f, cliente, contato, responsavel, itens, subtotal, total }) {
  const hoje = new Date().toLocaleDateString('pt-BR')
  const doc = cliente?.documento
  const meta = [['Data do orçamento', hoje], ['Válido até', f.validade ? dataBR(f.validade) : '15 dias'], ['Contato Solaira', responsavel || 'Henrique Solaira']]
  return (
    <div style={{ width: 794, minHeight: 1122, background: '#fff', color: TINTA, fontFamily: 'Inter, system-ui, sans-serif', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
      <Ondas style={{ top: 0, right: 0 }} />
      <div style={{ position: 'relative', padding: '40px 52px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ fontSize: 11, lineHeight: 1.6, color: '#3F444C' }}>Rua 16, 272, Vila Santa Cecília · Volta Redonda · RJ<br />CNPJ 09.203.135/0001-29</div>
        <div style={{ marginTop: 34 }}><Logo /></div>
      </div>

      <div style={{ position: 'relative', padding: '34px 52px 0', display: 'flex', flexDirection: 'column', gap: 24, flex: 1 }}>
        <div>
          <div style={rot}>ORÇAMENTO</div>
          <div style={{ fontSize: 30, fontWeight: 300, color: '#55595F', letterSpacing: -.5, marginTop: 2 }}>Nº {numero || '—'}</div>
        </div>

        <div className="evitar" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28 }}>
          <div style={{ fontSize: 12, lineHeight: 1.6, color: '#3F444C' }}>
            <div style={rot}>CLIENTE</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: TINTA, marginTop: 5 }}>{cliente?.razao_social || cliente?.nome || '—'}</div>
            {cliente?.razao_social && cliente.nome && cliente.razao_social !== cliente.nome && <div>{cliente.nome}</div>}
            {cliente?.endereco && <div style={{ whiteSpace: 'pre-line' }}>{cliente.endereco}</div>}
            {doc && <div>{doc.replace(/\D/g, '').length > 11 ? 'CNPJ' : 'CPF'} {doc}</div>}
            {contato && <div style={{ marginTop: 4 }}>A/C <b style={{ color: TINTA }}>{contato.nome}</b>{contato.cargo ? ` · ${contato.cargo}` : ''}</div>}
            {(contato?.email || contato?.telefone) && <div>{[contato.telefone, contato.email].filter(Boolean).join(' · ')}</div>}
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.6, color: '#3F444C' }}>
            <div style={rot}>PROJETO</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: TINTA, marginTop: 5, lineHeight: 1.3 }}>{f.projeto}</div>
            {f.evento_data && <div><b style={{ color: TINTA }}>Data</b> · {f.evento_data}</div>}
            {f.evento_local && <div><b style={{ color: TINTA }}>Local</b> · {f.evento_local}</div>}
          </div>
        </div>

        <div className="evitar" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderTop: `1px solid ${LINHA}`, borderBottom: `1px solid ${LINHA}` }}>
          {meta.map(([t, v], k) => <div key={t} style={{ padding: '11px 0 11px', paddingLeft: k ? 14 : 0, borderLeft: k ? `1px solid ${LINHA}` : 0 }}><div style={{ fontSize: 11, fontWeight: 700 }}>{t}</div><div style={{ fontSize: 12.5, color: '#3F444C' }}>{v}</div></div>)}
        </div>

        {f.descricao && <div className="evitar"><div style={{ ...rot, marginBottom: 8 }}>ESCOPO DO SERVIÇO</div><Texto texto={f.descricao} /></div>}

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead><tr style={{ background: TINTA, color: '#fff' }}>
            {['Descrição', 'Qtd', 'Preço unitário', 'Valor'].map((h, k) => <th key={k} style={{ textAlign: k ? 'right' : 'left', padding: '10px 12px', fontWeight: 500, fontSize: 12 }}>{h}</th>)}
          </tr></thead>
          <tbody>{itens.map((it, i) => (
            <tr key={i} style={{ borderBottom: `1px solid ${LINHA}` }}>
              <td style={{ padding: '12px' }}><div style={{ fontSize: 13, fontWeight: 600 }}>{it.descricao}</div>{it.detalhe && <div style={{ color: CINZA, fontSize: 11.5, marginTop: 2, lineHeight: 1.45 }}>{it.detalhe}</div>}</td>
              <td style={{ textAlign: 'right', verticalAlign: 'top', padding: '12px' }}>{Number(it.quantidade).toLocaleString('pt-BR')}</td>
              <td style={{ textAlign: 'right', verticalAlign: 'top', padding: '12px', whiteSpace: 'nowrap' }}>{brl(it.valor_unitario)}</td>
              <td style={{ textAlign: 'right', verticalAlign: 'top', padding: '12px', fontWeight: 600, whiteSpace: 'nowrap' }}>{brl(it.quantidade * it.valor_unitario)}</td>
            </tr>))}</tbody>
        </table>

        <div className="evitar" style={{ alignSelf: 'flex-end', width: 310, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, marginTop: -8 }}>
          {Number(f.desconto) > 0 && <>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#3F444C', padding: '0 12px' }}><span>Subtotal</span><span>{brl(subtotal)}</span></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#3F444C', padding: '0 12px' }}><span>Desconto</span><span>− {brl(f.desconto)}</span></div>
          </>}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: `1.5px solid ${TINTA}`, padding: '12px' }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.4 }}>INVESTIMENTO TOTAL</span><b style={{ fontSize: 20 }}>{brl(total)}</b>
          </div>
        </div>

        <div className="evitar" style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 12 }}>
          {[['Pagamento', f.condicoes], ['Prazo de entrega', f.prazo_entrega || 'A combinar']].map(([t, v]) => (
            <div key={t} style={{ background: '#F4F4F5', padding: '12px 14px', fontSize: 11.5, lineHeight: 1.5, color: '#3F444C' }}><div style={{ fontSize: 11, fontWeight: 700, color: TINTA }}>{t}</div><div style={{ marginTop: 3, whiteSpace: 'pre-line' }}>{v}</div></div>
          ))}
        </div>
        {f.observacoes && <div className="evitar" style={{ fontSize: 11.5, lineHeight: 1.55, color: '#3F444C', fontStyle: 'italic', whiteSpace: 'pre-line' }}>{f.observacoes}</div>}

        <div className="evitar" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 48, marginTop: 'auto', paddingTop: 30 }}>
          {[['Solaira Produções', responsavel || 'Henrique Solaira'], [cliente?.nome || 'Cliente', 'De acordo · data']].map(([a, b]) => (
            <div key={a} style={{ borderTop: `1px solid ${TINTA}`, paddingTop: 7, fontSize: 11 }}><b>{a}</b><div style={{ color: CINZA }}>{b}</div></div>
          ))}
        </div>
      </div>

      <div style={{ position: 'relative', margin: '24px 52px 0', padding: '12px 0 22px', borderTop: `1px solid ${LINHA}`, display: 'flex', justifyContent: 'space-between', fontSize: 10, color: CINZA }}>
        <span>Solaira Produções Artísticas e Musicais Ltda · adm@solairastudios.com</span>
        <span>solairastudios.com</span>
      </div>
      <Ondas style={{ bottom: -205, left: -60, transform: 'rotate(180deg)', opacity: .6 }} />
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
