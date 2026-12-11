import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora, paraInput } from '../util'

export const COLUNAS = [
  { k: 'ideia', nome: 'Ideias', dica: 'Sugestões para conversarmos', cor: '#A78BFA' },
  { k: 'planejado', nome: 'Planejado', dica: 'Combinado, aguardando gravação', cor: '#60A5FA' },
  { k: 'producao', nome: 'Em produção', dica: 'Gravando, editando ou ajustando', cor: '#FBBF24' },
  { k: 'aprovacao', nome: 'Aprovação', dica: 'Aguardando o seu retorno', cor: '#F472B6' },
  { k: 'entregue', nome: 'Entregue', dica: 'Pronto, com link', cor: '#34D399' },
]
const NOME_COL = Object.fromEntries(COLUNAS.map((c) => [c.k, c.nome]))
const hojeISO = () => new Date().toISOString().slice(0, 10)
const mesTexto = (m) => (m ? new Date(m + 'T12:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : '')
const quando = (d) => `${new Date(d).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} ${dataCurta(d)} às ${hora(d)}`
const inp = { border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px', background: 'var(--soft)', color: 'var(--ink)', width: '100%', boxSizing: 'border-box', font: 'inherit' }

/* ───────────── Campanhas: abas por mês, estratégia, próximas datas e quadro ───────────── */
export default function Campanhas({ clienteId, modo, somenteLeitura }) {
  // modo: 'equipe' (gestão completa) ou 'cliente'; somenteLeitura = prévia do que o cliente vê
  const equipe = modo === 'equipe'
  const campanhas = useDados(() => supabase.from('cliente_campanhas').select('*').eq('cliente_id', clienteId).order('mes', { ascending: false, nullsFirst: false }).order('criado_em', { ascending: false }), ['cliente_campanhas'], [clienteId]).dados
  const cardsTodos = useDados(() => supabase.from('cliente_cards').select('*, cliente_card_notas(count)').eq('cliente_id', clienteId).order('criado_em'), ['cliente_cards', 'cliente_card_notas'], [clienteId]).dados
  const cli = (useDados(() => supabase.from('clientes').select('id,marcas').eq('id', clienteId), ['clientes'], [clienteId]).dados || [])[0]
  const marcas = cli?.marcas || []
  const [marca, setMarca] = useState('')
  const [sel, setSel] = useState(null)
  const [editando, setEditando] = useState(null)
  const visiveis = (campanhas || []).filter((c) => equipe || c.visivel_cliente)
  const atual = visiveis.find((c) => c.id === sel) || visiveis.find((c) => c.status === 'ativa') || visiveis[0]
  const daCampanha = (cardsTodos || []).filter((c) => (equipe || c.visivel_cliente) && c.campanha_id === atual?.id)
  const cards = daCampanha.filter((c) => !marca || c.marca === marca || !c.marca)

  if (!campanhas || !cardsTodos) return <div className="vazio">Carregando…</div>
  return (
    <div className="pt-campanhas">
      <div className="pt-abas">
        {visiveis.map((c) => (
          <button key={c.id} className={'pt-aba ' + (atual?.id === c.id ? 'on' : '')} onClick={() => setSel(c.id)}>
            <span>{c.titulo}</span>
            {equipe && !c.visivel_cliente && <i title="Oculta para o cliente">🙈</i>}
            <small>{c.status === 'ativa' ? 'em andamento' : c.status === 'planejando' ? 'planejando' : 'encerrada'}</small>
          </button>
        ))}
        {equipe && !somenteLeitura && <button className="pt-aba nova" onClick={() => setEditando({})}>+ Nova campanha</button>}
      </div>

      {!atual && (
        <div className="card pt-vazio">
          <b>{equipe ? 'Nenhuma campanha ainda' : 'Em breve por aqui'}</b>
          <div className="sub">{equipe ? 'Crie a campanha do mês (ex.: Dezembro) para começar a montar o quadro do cliente.' : 'Assim que a primeira campanha for criada, ela aparece aqui.'}</div>
          {equipe && !somenteLeitura && <button className="btn" style={{ marginTop: 12 }} onClick={() => setEditando({})}>+ Criar campanha</button>}
        </div>
      )}

      {atual && <>
        <Estrategia campanha={atual} modo={modo} somenteLeitura={somenteLeitura} onEditar={() => setEditando(atual)} />
        <Resumo cards={cards} />
        {marcas.length > 1 && (
          <div className="pt-marcas">
            <button className={!marca ? 'on' : ''} onClick={() => setMarca('')}>Todas as marcas</button>
            {marcas.map((m) => <button key={m} className={marca === m ? 'on' : ''} onClick={() => setMarca(m)}>{m} <small>{daCampanha.filter((c) => c.marca === m).length}</small></button>)}
          </div>
        )}
        <Quadro cards={cards} campanha={atual} clienteId={clienteId} modo={modo} somenteLeitura={somenteLeitura} marcas={marcas} />
      </>}
      {editando && <CampanhaModal campanha={editando} clienteId={clienteId} onFechar={(novoId) => { setEditando(null); if (novoId) setSel(novoId) }} />}
    </div>
  )
}

function Estrategia({ campanha, modo, somenteLeitura, onEditar }) {
  const equipe = modo === 'equipe'
  const [aberto, setAberto] = useState(() => typeof window === 'undefined' || window.innerWidth > 700)
  const [conversa, setConversa] = useState(false)
  return (
    <section className="card pt-estrategia">
      <div className="pt-estr-topo">
        <div>
          <div className="pt-rotulo">{campanha.mes ? mesTexto(campanha.mes) : 'Campanha'}</div>
          <h2>{campanha.titulo}</h2>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {equipe && !somenteLeitura && <button className="btn sec peq" onClick={onEditar}>✏️ Editar campanha</button>}
          <button className="btn sec peq" onClick={() => setAberto(!aberto)}>{aberto ? 'Recolher' : 'Ver estratégia'}</button>
        </div>
      </div>
      {aberto && <>
        {campanha.combinado && <div className="pt-combinado"><div className="pt-rotulo">O que foi combinado</div><div className="pt-texto">{campanha.combinado}</div></div>}
        <div className="pt-colunas2">
          <div>
            <div className="pt-rotulo">Estratégia do mês</div>
            <div className="pt-texto">{campanha.estrategia || <span className="sub">{equipe ? 'Ainda sem estratégia. Clique em “Editar campanha” e conte o que pensamos para este mês.' : 'Em preparação pela equipe.'}</span>}</div>
          </div>
          <div>
            <div className="pt-rotulo">Metas</div>
            <div className="pt-texto">{campanha.metas || <span className="sub">—</span>}</div>
          </div>
        </div>
        <button className="btn sec peq" style={{ marginTop: 14 }} onClick={() => setConversa(!conversa)}>{conversa ? 'Esconder conversa' : (equipe ? '💬 Conversa sobre a estratégia' : '💬 Opinar sobre a estratégia')}</button>
        {conversa && <div style={{ marginTop: 10 }}><Conversa tabela="campanha_notas" fk="campanha_id" id={campanha.id} modo={modo} somenteLeitura={somenteLeitura}
          dica={equipe ? 'Responda ou escreva uma nota para o cliente…' : 'Gostou? Prefere outro caminho? Escreva aqui, a equipe recebe um aviso.'} /></div>}
      </>}
    </section>
  )
}

function Resumo({ cards }) {
  const itens = cards.filter((c) => c.coluna !== 'ideia')
  const entregues = itens.filter((c) => c.coluna === 'entregue').length
  const pct = itens.length ? Math.round((entregues / itens.length) * 100) : 0
  const hoje = hojeISO()
  const datas = []
  cards.filter((c) => c.coluna !== 'ideia').forEach((c) => {
    if (c.gravacao_em && new Date(c.gravacao_em) >= new Date(Date.now() - 3600000)) datas.push({ q: new Date(c.gravacao_em), tipo: '🎬 Gravação', t: c.titulo })
    if (c.entrega_prevista && c.coluna !== 'entregue' && c.entrega_prevista >= hoje) datas.push({ q: new Date(c.entrega_prevista + 'T12:00'), tipo: '📦 Entrega prevista', t: c.titulo, dia: true })
  })
  datas.sort((a, b) => a.q - b.q)
  const esperando = cards.filter((c) => c.coluna === 'aprovacao').length
  return (
    <div className="pt-resumo">
      <div className="card pt-progresso">
        <div className="pt-rotulo">Andamento da campanha</div>
        <div className="pt-pct">{pct}<small>%</small></div>
        <div className="pt-barra"><i style={{ width: pct + '%' }} /></div>
        <div className="sub">{entregues} de {itens.length} {itens.length === 1 ? 'item entregue' : 'itens entregues'}</div>
        {!!esperando && <div className="pill p-amb" style={{ marginTop: 8 }}>{esperando} aguardando aprovação</div>}
      </div>
      <div className="card pt-proximas">
        <div className="pt-rotulo">Próximas datas</div>
        {!datas.length && <div className="sub" style={{ marginTop: 8 }}>Sem datas marcadas por enquanto.</div>}
        {datas.slice(0, 5).map((d, i) => (
          <div key={i} className="pt-data">
            <span className="pt-data-tipo">{d.tipo}</span>
            <b>{d.t}</b>
            <span className="sub">{d.dia ? `${new Date(d.q).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')} ${dataCurta(d.q)}` : quando(d.q)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ───────────── Quadro (kanban) ───────────── */
function Quadro({ cards, campanha, clienteId, modo, somenteLeitura, marcas = [] }) {
  const equipe = modo === 'equipe' && !somenteLeitura
  const [aberto, setAberto] = useState(null)
  const [arrastando, setArrastando] = useState(null)
  const [sobre, setSobre] = useState(null)

  async function mover(card, coluna) {
    if (!equipe || card.coluna === coluna) return
    const dados = { coluna }
    if (coluna === 'entregue') dados.entregue_em = new Date().toISOString()
    await supabase.from('cliente_cards').update(dados).eq('id', card.id)
  }

  return (
    <>
      <div className="qd-quadro">
        {COLUNAS.map((col) => {
          const lista = cards.filter((c) => c.coluna === col.k)
          const podeNovo = (equipe) || (modo === 'cliente' && !somenteLeitura && col.k === 'ideia')
          return (
            <div key={col.k} className={'qd-col ' + (sobre === col.k ? 'sobre' : '')}
              onDragOver={(e) => { if (equipe) { e.preventDefault(); setSobre(col.k) } }}
              onDragLeave={() => setSobre(null)}
              onDrop={(e) => { e.preventDefault(); setSobre(null); if (arrastando) mover(arrastando, col.k); setArrastando(null) }}>
              <div className="qd-col-topo" style={{ '--cor': col.cor }}>
                <i />
                <b>{col.nome}</b>
                <span className="qd-conta">{lista.length}</span>
              </div>
              <div className="qd-dica">{col.k === 'aprovacao' && modo === 'cliente' ? 'Precisa do seu retorno' : col.dica}</div>
              <div className="qd-lista">
                {lista.map((c) => (
                  <Cartao key={c.id} c={c} equipe={equipe} modo={modo} onAbrir={() => setAberto(c)}
                    onDragStart={() => setArrastando(c)} onDragEnd={() => { setArrastando(null); setSobre(null) }} />
                ))}
                {!lista.length && <div className="qd-vazio">{col.k === 'ideia' && modo === 'cliente' ? 'Tem uma ideia? Adicione abaixo.' : 'Nada por aqui'}</div>}
              </div>
              {podeNovo && <button className="qd-novo" onClick={() => setAberto({ _novo: true, coluna: col.k, campanha_id: campanha.id, cliente_id: clienteId })}>+ {col.k === 'ideia' && modo === 'cliente' ? 'Sugerir ideia' : 'Adicionar'}</button>}
            </div>
          )
        })}
      </div>
      {aberto && <CartaoModal card={aberto} modo={modo} somenteLeitura={somenteLeitura} marcas={marcas} onFechar={() => setAberto(null)} />}
    </>
  )
}

function Cartao({ c, equipe, modo, onAbrir, onDragStart, onDragEnd }) {
  const atrasado = c.entrega_prevista && c.coluna !== 'entregue' && c.entrega_prevista < hojeISO()
  const notas = c.cliente_card_notas?.[0]?.count || 0
  return (
    <div className={'qd-card ' + (c.coluna === 'aprovacao' && modo === 'cliente' ? 'atencao' : '')} draggable={equipe} onDragStart={onDragStart} onDragEnd={onDragEnd}
      onClick={onAbrir} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onAbrir() }}>
      {c.marca && <div className="qd-marca">{c.marca}</div>}
      <div className="qd-titulo">{c.titulo}</div>
      {c.descricao && <div className="qd-desc">{c.descricao}</div>}
      <div className="qd-chips">
        {c.origem === 'cliente' && <span className="pill p-blu">{modo === 'cliente' ? 'Sua ideia' : 'Ideia do cliente'}</span>}
        {equipe && !c.visivel_cliente && <span className="pill p-gry">🙈 oculto</span>}
        {c.gravacao_em && c.coluna !== 'entregue' && <span className="pill p-gry">🎬 {dataCurta(c.gravacao_em)} · {hora(c.gravacao_em)}</span>}
        {c.entrega_prevista && c.coluna !== 'entregue' && <span className={'pill ' + (atrasado ? 'p-red' : 'p-gry')}>📦 {dataCurta(c.entrega_prevista + 'T12:00')}</span>}
        {c.coluna === 'entregue' && c.entregue_em && <span className="pill p-grn">✓ {dataCurta(c.entregue_em)}</span>}
        {notas > 0 && <span className="pill p-gry">💬 {notas}</span>}
      </div>
      {c.link && (c.coluna === 'entregue' || c.coluna === 'aprovacao') && (
        <a className="qd-link" href={c.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>▶ Abrir material</a>
      )}
    </div>
  )
}

/* ───────────── Janela do cartão ───────────── */
function CartaoModal({ card, modo, somenteLeitura, marcas = [], onFechar }) {
  const { gestao } = useSessao()
  const equipe = modo === 'equipe' && !somenteLeitura
  const novo = !!card._novo
  const [f, setF] = useState({
    titulo: card.titulo || '', descricao: card.descricao || '', coluna: card.coluna || 'planejado', link: card.link || '',
    entrega_prevista: card.entrega_prevista || '', gravacao_em: card.gravacao_em ? paraInput(card.gravacao_em) : '', gravacao_fim: card.gravacao_fim ? paraInput(card.gravacao_fim) : '',
    visivel_cliente: card.visivel_cliente ?? true, marca: card.marca || '',
  })
  const [erro, setErro] = useState('')
  const [decisao, setDecisao] = useState(null) // 'ajuste' | 'aprovar'
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function salvar(e) {
    e.preventDefault(); setErro(''); setOcupado(true)
    let r
    if (modo === 'cliente') {
      r = await supabase.from('cliente_cards').insert({ cliente_id: card.cliente_id, campanha_id: card.campanha_id, titulo: f.titulo.trim(), descricao: f.descricao.trim() || null, coluna: 'ideia', origem: 'cliente', marca: f.marca || null })
    } else {
      const dados = {
        titulo: f.titulo.trim(), descricao: f.descricao.trim() || null, coluna: f.coluna, link: f.link.trim() || null, visivel_cliente: f.visivel_cliente, marca: f.marca || null,
        entrega_prevista: f.entrega_prevista || null,
        gravacao_em: f.gravacao_em ? new Date(f.gravacao_em).toISOString() : null,
        gravacao_fim: f.gravacao_fim ? new Date(f.gravacao_fim).toISOString() : null,
      }
      if (f.coluna === 'entregue' && card.coluna !== 'entregue') dados.entregue_em = new Date().toISOString()
      r = novo
        ? await supabase.from('cliente_cards').insert({ ...dados, cliente_id: card.cliente_id, campanha_id: card.campanha_id })
        : await supabase.from('cliente_cards').update(dados).eq('id', card.id)
    }
    setOcupado(false)
    if (r.error) { setErro(r.error.message); return }
    onFechar()
  }

  async function apagar() {
    if (!window.confirm(`Apagar o cartão “${card.titulo}”? O agendamento e a tarefa criados por ele continuam existindo.`)) return
    const r = await supabase.from('cliente_cards').delete().eq('id', card.id)
    if (r.error) setErro(r.error.message); else onFechar()
  }

  async function decidir(tipo) {
    setErro(''); setOcupado(true)
    const r = await supabase.rpc('cliente_decidir', { p_card: card.id, p_decisao: tipo, p_comentario: texto.trim() || null })
    setOcupado(false)
    if (r.error) { setErro(r.error.message); return }
    onFechar()
  }

  const ro = modo === 'cliente' && !novo // cliente só lê cartões existentes
  const podeAjustar = modo === 'cliente' && !somenteLeitura && ['aprovacao', 'entregue'].includes(card.coluna)

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal qd-modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <div className="qd-modal-topo">
          <div>
            <div className="pt-rotulo">{novo ? (modo === 'cliente' ? 'Nova ideia' : 'Novo cartão') : NOME_COL[card.coluna]}</div>
            <h2>{novo ? (modo === 'cliente' ? 'Sugerir uma ideia' : 'Novo cartão') : card.titulo}</h2>
          </div>
          <button type="button" className="btn sec peq" onClick={onFechar}>Fechar</button>
        </div>

        {ro && <>
          {card.marca && <div className="qd-marca">{card.marca}</div>}
          {card.descricao && <div className="pt-texto">{card.descricao}</div>}
          <div className="qd-chips">
            {card.gravacao_em && <span className="pill p-gry">🎬 Gravação · {quando(card.gravacao_em)}</span>}
            {card.entrega_prevista && card.coluna !== 'entregue' && <span className="pill p-gry">📦 Entrega prevista · {dataCurta(card.entrega_prevista + 'T12:00')}</span>}
            {card.entregue_em && card.coluna === 'entregue' && <span className="pill p-grn">✓ Entregue em {dataCurta(card.entregue_em)}</span>}
          </div>
          {card.link && <a className="btn" style={{ textAlign: 'center', textDecoration: 'none' }} href={card.link} target="_blank" rel="noreferrer">▶ Abrir material</a>}
          {card.coluna === 'aprovacao' && !somenteLeitura && !decisao && (
            <div className="qd-decide">
              <div><b>Este material precisa do seu retorno.</b><div className="sub">Aprove ou diga exatamente o que ajustar.</div></div>
              <div className="acoes"><button type="button" className="btn sec" onClick={() => setDecisao('ajuste')}>✏️ Pedir ajuste</button><button type="button" className="btn" onClick={() => setDecisao('aprovar')}>✅ Aprovar</button></div>
            </div>
          )}
          {card.coluna === 'entregue' && podeAjustar && !decisao && (
            <button type="button" className="btn sec" onClick={() => setDecisao('ajuste')}>✏️ Pedir correção neste material</button>
          )}
          {decisao && (
            <div className="qd-decide col">
              <label className="campo">{decisao === 'ajuste' ? 'O que precisa ser corrigido? (ex.: trocar a fonte do título aos 0:12)' : 'Algum comentário? (opcional)'}
                <textarea autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} />
              </label>
              <div className="acoes">
                <button type="button" className="btn sec" onClick={() => { setDecisao(null); setTexto('') }}>Voltar</button>
                <button type="button" className="btn" disabled={ocupado || (decisao === 'ajuste' && !texto.trim())} onClick={() => decidir(decisao)}>{decisao === 'ajuste' ? 'Enviar para a equipe' : 'Confirmar aprovação'}</button>
              </div>
              {decisao === 'ajuste' && <div className="sub">A equipe recebe isso como uma demanda urgente e devolve o material atualizado aqui.</div>}
            </div>
          )}
        </>}

        {!ro && (
          <div className="form">
            <label className="campo" style={{ gridColumn: '1 / -1' }}>Título<input required autoFocus value={f.titulo} onChange={muda('titulo')} placeholder={modo === 'cliente' ? 'Ex.: Vídeo de bastidores da equipe' : 'Ex.: Vídeo de Natal'} /></label>
            {marcas.length > 0 && <label className="campo" style={{ gridColumn: '1 / -1' }}>Marca<select value={f.marca} onChange={muda('marca')}><option value="">{marcas.length > 1 ? 'Todas / grupo' : '—'}</option>{marcas.map((m) => <option key={m}>{m}</option>)}</select></label>}
            <label className="campo" style={{ gridColumn: '1 / -1' }}>{modo === 'cliente' ? 'Conte a ideia' : 'Descrição'}<textarea value={f.descricao} onChange={muda('descricao')} /></label>
            {modo === 'equipe' && <>
              <label className="campo">Coluna<select value={f.coluna} onChange={muda('coluna')}>{COLUNAS.map((c) => <option key={c.k} value={c.k}>{c.nome}</option>)}</select></label>
              <label className="campo">Entrega prevista<input type="date" value={f.entrega_prevista} onChange={muda('entrega_prevista')} /></label>
              <label className="campo">Gravação · início<input type="datetime-local" value={f.gravacao_em} onChange={muda('gravacao_em')} /></label>
              <label className="campo">Gravação · fim (opcional)<input type="datetime-local" value={f.gravacao_fim} onChange={muda('gravacao_fim')} /></label>
              <label className="campo" style={{ gridColumn: '1 / -1' }}>Link do material (Drive, YouTube…)<input type="url" value={f.link} onChange={muda('link')} placeholder="https://" /></label>
              <label style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={f.visivel_cliente} onChange={(e) => setF({ ...f, visivel_cliente: e.target.checked })} /> Mostrar este cartão ao cliente</label>
              <div className="sub" style={{ gridColumn: '1 / -1' }}>
                {card.job_id ? <>📅 Já está na <Link to="/agendamentos">agenda</Link>. Mudar a data aqui atualiza o agendamento.</> : 'Ao salvar com data de gravação, o cartão cria o agendamento na agenda sozinho.'}
                {' '}Com entrega prevista, uma tarefa “Enviar ao cliente” entra na pós-produção; quando ela for concluída, o cartão vai para Entregue com o link.
              </div>
            </>}
          </div>
        )}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        {!ro && <div className="acoes">
          {!novo && modo === 'equipe' && gestao && <button type="button" className="btn sec" style={{ marginRight: 'auto' }} onClick={apagar}>Apagar</button>}
          <button type="button" className="btn sec" onClick={onFechar}>Cancelar</button>
          <button className="btn" disabled={ocupado}>{modo === 'cliente' ? 'Enviar ideia' : 'Salvar'}</button>
        </div>}

        {!novo && <>
          <div className="pt-rotulo" style={{ marginTop: 4 }}>Conversa</div>
          <Conversa tabela="cliente_card_notas" fk="card_id" id={card.id} modo={modo} somenteLeitura={somenteLeitura} dica={modo === 'cliente' ? 'Escreva um comentário para a equipe…' : 'Responder ao cliente…'} />
        </>}
      </form>
    </div>
  )
}

/* ───────────── Conversa (notas) ───────────── */
function Conversa({ tabela, fk, id, modo, somenteLeitura, dica }) {
  const equipe = modo === 'equipe' && !somenteLeitura
  const notas = useDados(() => supabase.from(tabela).select(equipe || somenteLeitura ? '*, autor:autor(nome)' : '*').eq(fk, id).order('criado_em'), [tabela], [id]).dados || []
  const [txt, setTxt] = useState('')
  const [interna, setInterna] = useState(false)
  const [erro, setErro] = useState('')
  const lista = modo === 'cliente' ? notas.filter((n) => !n.interna) : notas // o banco já esconde; aqui é uma segunda trava

  async function enviar(e) {
    e.preventDefault(); e.stopPropagation()
    if (!txt.trim()) return
    setErro('')
    const r = await supabase.from(tabela).insert({ [fk]: id, texto: txt.trim(), interna: equipe ? interna : false })
    if (r.error) { setErro(r.error.message); return }
    setTxt('')
  }
  const quem = (n) => (modo === 'cliente' ? (n.do_cliente ? 'Você' : 'Equipe Solaira') : (n.autor?.nome || (n.do_cliente ? 'Cliente' : 'Equipe')))
  return (
    <div className="qd-conversa" onClick={(e) => e.stopPropagation()}>
      {!lista.length && <div className="sub">Nenhuma mensagem ainda.</div>}
      {lista.map((n) => (
        <div key={n.id} className={'qd-msg ' + (n.do_cliente ? 'cli' : 'eq') + (n.interna ? ' interna' : '')}>
          <div className="qd-msg-topo"><b>{quem(n)}</b>{n.interna && <span className="pill p-amb">interna · só equipe</span>}<span className="sub">{dataCurta(n.criado_em)} às {hora(n.criado_em)}</span></div>
          <div className="qd-msg-texto">{n.texto}</div>
        </div>
      ))}
      {!somenteLeitura && (
        <div className="qd-escrever">
          <textarea value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={dica} rows={2} />
          <div className="qd-escrever-baixo">
            {equipe ? <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={interna} onChange={(e) => setInterna(e.target.checked)} /> Nota interna (o cliente não vê)</label> : <span />}
            <button type="button" className="btn peq" disabled={!txt.trim()} onClick={enviar}>Enviar</button>
          </div>
          {erro && <div className="pill p-red" style={{ whiteSpace: 'normal' }}>{erro}</div>}
        </div>
      )}
    </div>
  )
}

/* ───────────── Editar / criar campanha ───────────── */
function CampanhaModal({ campanha, clienteId, onFechar }) {
  const hoje = new Date()
  const [f, setF] = useState({
    titulo: campanha.titulo || '', mes: campanha.mes ? campanha.mes.slice(0, 7) : `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`,
    estrategia: campanha.estrategia || '', metas: campanha.metas || '', combinado: campanha.combinado || '', status: campanha.status || 'ativa', visivel_cliente: campanha.visivel_cliente ?? true,
  })
  const [erro, setErro] = useState('')
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault(); setErro('')
    const dados = { titulo: f.titulo.trim(), mes: f.mes ? f.mes + '-01' : null, estrategia: f.estrategia.trim() || null, metas: f.metas.trim() || null, combinado: f.combinado.trim() || null, status: f.status, visivel_cliente: f.visivel_cliente }
    const r = campanha.id
      ? await supabase.from('cliente_campanhas').update(dados).eq('id', campanha.id).select().single()
      : await supabase.from('cliente_campanhas').insert({ ...dados, cliente_id: clienteId }).select().single()
    if (r.error) { setErro(r.error.message); return }
    onFechar(r.data?.id)
  }
  const sugestao = f.mes ? new Date(f.mes + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long' }) : ''
  return (
    <div className="modal-fundo" onClick={() => onFechar()}>
      <form className="modal" style={{ width: 'min(720px, 100%)' }} onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>{campanha.id ? 'Editar campanha' : 'Nova campanha'}</h2>
        <div className="form">
          <label className="campo">Mês<input type="month" value={f.mes} onChange={muda('mes')} /></label>
          <label className="campo">Nome da campanha<input required value={f.titulo} onChange={muda('titulo')} placeholder={sugestao ? `Campanha de ${sugestao}` : ''} /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>O que foi combinado (opcional, o cliente vê)<textarea value={f.combinado} onChange={muda('combinado')} placeholder="Ex.: O pacote de novembro virou um vídeo para TV; as gravações passaram para dezembro." /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Estratégia do mês (o que pensamos para este cliente)<textarea style={{ minHeight: 110 }} value={f.estrategia} onChange={muda('estrategia')} placeholder="Ex.: Dezembro é Natal. Vamos gravar um vídeo sobre a data, um sobre segurança elétrica…" /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Metas<textarea value={f.metas} onChange={muda('metas')} placeholder="Ex.: 4 vídeos curtos, 1 institucional, 12 fotos" /></label>
          <label className="campo">Situação<select value={f.status} onChange={muda('status')}><option value="planejando">Planejando</option><option value="ativa">Em andamento</option><option value="encerrada">Encerrada</option></select></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={f.visivel_cliente} onChange={(e) => setF({ ...f, visivel_cliente: e.target.checked })} /> Mostrar ao cliente</label>
        </div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={() => onFechar()}>Cancelar</button><button className="btn">Salvar</button></div>
      </form>
    </div>
  )
}
