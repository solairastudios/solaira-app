import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados, gerarRotinas } from '../dados'
import { dataCurta, horasAtras, hora } from '../util'
import { useSessao } from '../sessao'
import { antecedencia } from '../componentes/JobModal'
import { useSearchParams } from 'react-router-dom'
import { ConversaInterna, Cutucar, MOTIVOS_PERDA } from '../componentes/OrcamentoGestao'

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const STATUS = {
  pedido: ['Solicitação de preço', 'p-red'], montando: ['Em montagem', 'p-amb'], enviado: ['Enviado ao cliente', 'p-blu'],
  aprovado: ['Aprovado', 'p-grn'], concluido: ['Concluído', 'p-gry'], recusado: ['Não aconteceu', 'p-gry'],
}
export const CATEGORIAS_ORC = ['Evento', 'Podcast', 'Gravação de vídeo', 'Foto', 'VT / Publicidade', 'Locação de estúdio', 'Áudio / Mixagem', 'Outro']
const TIPO_DA_CATEGORIA = { Evento: 'gravacao_video', Podcast: 'podcast', 'Gravação de vídeo': 'gravacao_video', Foto: 'foto', 'VT / Publicidade': 'gravacao_video', 'Locação de estúdio': 'locacao', 'Áudio / Mixagem': 'mixagem', Outro: 'outro' }

// Base: Solaira Studios, Rua 16, 272, Vila Santa Cecília, Volta Redonda
const BASE = { lon: -44.1033, lat: -22.5207 }
async function calcularDeslocamento(destino) {
  const g = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&accept-language=pt-BR&q=${encodeURIComponent(destino)}`).then((r) => r.json())
  if (!g?.[0]) return null
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${BASE.lon},${BASE.lat};${g[0].lon},${g[0].lat}?overview=false`).then((x) => x.json())
  const m = r?.routes?.[0]
  if (!m) return null
  return { km: Math.round(m.distance / 1000), min: Math.round(m.duration / 60), onde: g[0].display_name.split(',').slice(0, 3).join(',') }
}

function useCel() {
  const [c, setC] = useState(() => window.matchMedia('(max-width: 860px)').matches)
  useEffect(() => { const m = window.matchMedia('(max-width: 860px)'); const f = () => setC(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return c
}
const MONTAGENS = [[0, 'Sem'], [60, '1h antes'], [120, '2h antes'], [180, '3h antes'], [999, 'Dia todo']]
const PASSOS = ['Quem e quando', 'Serviços e valores', 'Detalhes e envio']

export default function Orcamentos() {
  const [aberto, setAberto] = useState(null)
  const [params, setParams] = useSearchParams()
  const [servicosAberto, setServicosAberto] = useState(false)
  const [filtro, setFiltro] = useState('abertos')
  const [arquivando, setArquivando] = useState(null)
  const [cat, setCat] = useState('')
  const [sel, setSel] = useState([])
  const [lote, setLote] = useState(null)
  const [msgLote, setMsgLote] = useState('')
  const lista = useDados(() => supabase.from('orcamentos').select('*, clientes(nome), pediu:ajuda_pedida_por(nome), orcamento_itens(quantidade, valor_unitario), orcamento_respostas(tipo, nome, mensagem, criado_em)').order('pedido_em', { ascending: false }), ['orcamentos', 'orcamento_itens', 'orcamento_respostas']).dados || []

  const abrirId = params.get('abrir')
  useEffect(() => { if (abrirId && lista.length) { const o = lista.find((x) => x.id === abrirId); if (o) { setAberto(o); setParams({}, { replace: true }) } } }, [abrirId, lista.length])
  const ano = new Date().getFullYear()
  const doAno = lista.filter((o) => new Date(o.pedido_em).getFullYear() === ano)
  const fechados = doAno.filter((o) => ['aprovado', 'concluido'].includes(o.status)).length
  const perdidos = doAno.filter((o) => o.status === 'recusado')
  const decididos = fechados + perdidos.length
  const motivos = Object.entries(perdidos.reduce((m, o) => ({ ...m, [o.motivo_perda || 'Sem motivo registrado']: (m[o.motivo_perda || 'Sem motivo registrado'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])
  const enviados = lista.filter((o) => o.status === 'enviado')
  const total = (o) => (o.orcamento_itens || []).reduce((s, i) => s + i.quantidade * i.valor_unitario, 0) - (Number(o.desconto) || 0)
  const abertos = lista.filter((o) => ['pedido', 'montando'].includes(o.status))
  const GRUPOS = { abertos: ['pedido', 'montando'], enviado: ['enviado'], aprovado: ['aprovado'], concluido: ['concluido'], recusado: ['recusado'], todos: Object.keys(STATUS) }
  const visiveis = lista.filter((o) => GRUPOS[filtro].includes(o.status) && (!cat || o.categoria === cat))
  const somaVis = visiveis.reduce((a, o) => a + total(o), 0)
  const porMotivo = Object.entries(visiveis.reduce((m, o) => { const k = o.motivo_perda || 'Sem motivo registrado'; const x = m[k] || { n: 0, v: 0 }; return { ...m, [k]: { n: x.n + 1, v: x.v + total(o) } } }, {})).sort((a, b) => b[1].v - a[1].v)
  const conta = (g) => lista.filter((o) => GRUPOS[g].includes(o.status)).length
  const marcado = (id) => sel.includes(id)
  const alternar = (id) => setSel(marcado(id) ? sel.filter((x) => x !== id) : [...sel, id])
  const todosVis = visiveis.length > 0 && visiveis.every((o) => marcado(o.id))
  const selecionados = lista.filter((o) => marcado(o.id))
  async function mudarStatus(st) {
    const nomes = { concluido: 'concluídos', enviado: 'enviados' }
    if (!window.confirm(`Marcar ${selecionados.length} orçamento(s) como ${nomes[st]}?`)) return
    const agora = new Date().toISOString()
    let erro = ''
    for (const o of selecionados) {
      const extra = st === 'enviado' && !o.enviado_em ? { enviado_em: agora } : {}
      const r = await supabase.from('orcamentos').update({ status: st, ...extra }).eq('id', o.id)
      if (r.error) erro = r.error.message
    }
    setMsgLote(erro ? 'Alguns não mudaram: ' + erro : `✓ ${selecionados.length} orçamento(s) marcados como ${nomes[st]}.`)
    if (!erro) setSel([])
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">Solicitação de preço → enviado → aprovado → concluído</div><h1>Orçamentos</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn sec" onClick={() => setServicosAberto(true)}>Tabela de serviços</button>
          <button className="btn" onClick={() => setAberto({})}>+ Novo orçamento</button>
        </div>
      </div>
      {!!abertos.length && <button type="button" className="alerta alerta-clicavel" onClick={() => { setFiltro('abertos'); setAberto(abertos[abertos.length - 1]) }} title="Abrir a solicitação mais antiga"><span className="tag">RESPONDER</span><b style={{ flex: 1, textAlign: 'left' }}>{abertos.length} solicitação(ões) de preço esperando · a mais antiga há {horasAtras(abertos[abertos.length - 1].pedido_em)} h</b><span className="alerta-ir">Responder →</span></button>}
      <div className="grade-kpi" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 12 }}>
        <div className="card" style={{ padding: '12px 16px' }}><div className="sub">Fechamento em {ano}</div><b style={{ fontSize: 26 }}>{decididos ? Math.round(fechados / decididos * 100) + '%' : '—'}</b><div className="sub">{fechados} fechados · {perdidos.length} não fecharam · {doAno.length} pedidos</div></div>
        <div className="card" style={{ padding: '12px 16px' }}><div className="sub">Esperando resposta do cliente</div><b style={{ fontSize: 26 }}>{enviados.length}</b><div className="sub">{enviados.filter((o) => !o.ultimo_contato).length} sem nenhum contato depois do envio</div></div>
        <div className="card" style={{ padding: '12px 16px' }}><div className="sub">Por que não fechou</div>{!motivos.length && <div className="sub" style={{ marginTop: 6 }}>Nenhum registrado ainda</div>}{motivos.slice(0, 3).map(([m, n]) => <div key={m} style={{ fontSize: 13.5, marginTop: 4 }}><b>{n}×</b> {m}</div>)}</div>
      </div>
      {filtro === 'enviado' && !!enviados.length && <div className="card" style={{ marginBottom: 12 }}><h2 className="rotulo">Acompanhamento</h2>{enviados.map((o) => <Cutucar key={o.id} o={o} escuro={false} />)}</div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {[['abertos', 'A responder'], ['enviado', 'Enviados'], ['aprovado', 'Aprovados'], ['concluido', 'Concluídos'], ['recusado', 'Não aconteceram'], ['todos', 'Todos']].map(([k, v]) => (
          <button key={k} className={'btn peq ' + (filtro === k ? '' : 'sec')} onClick={() => setFiltro(k)}>{v} <span style={{ opacity: .6 }}>{conta(k)}</span></button>
        ))}
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria" style={{ background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 10, padding: '6px 10px' }}>
          <option value="">Todas as categorias</option>{CATEGORIAS_ORC.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="sub" style={{ marginBottom: 8 }}>{visiveis.length} orçamento{visiveis.length === 1 ? '' : 's'} · {brl(somaVis)}{filtro === 'recusado' ? ' que não aconteceram' : ''}</div>
      {filtro === 'recusado' && !!visiveis.length && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h2 className="rotulo">Por que não aconteceram</h2>
          {porMotivo.map(([m, x]) => (
            <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <span style={{ flex: 1 }}><b>{m}</b></span>
              <span className="sub">{x.n} · {brl(x.v)} · {somaVis ? Math.round(x.v / somaVis * 100) : 0}% do valor</span>
            </div>
          ))}
        </div>
      )}
      {!!sel.length && (
        <div className="lote-barra">
          <b>{sel.length} selecionado(s)</b>
          <button className="btn peq" onClick={() => mudarStatus('concluido')}>✓ Marcar como concluído</button>
          <button className="btn sec peq" onClick={() => mudarStatus('enviado')}>Marcar como enviado</button>
          <button className="btn sec peq" disabled={selecionados.some((o) => !total(o))} title={selecionados.some((o) => !total(o)) ? 'Algum selecionado está sem valor' : ''} onClick={() => setLote(selecionados)}>Baixar PDF dos selecionados</button>
          <button className="btn sec peq" onClick={() => setSel([])}>Limpar seleção</button>
        </div>
      )}
      {msgLote && <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '8px 12px', alignSelf: 'flex-start' }} onClick={() => setMsgLote('')}>{msgLote}</div>}
      <div className="card" style={{ overflowX: 'auto' }}>
        {!visiveis.length && <div className="vazio">Nenhum orçamento aqui.</div>}
        {!!visiveis.length && (
          <table className="tabela">
            <thead><tr><th style={{ width: 36 }}><input type="checkbox" aria-label="Selecionar todos" checked={todosVis} onChange={() => setSel(todosVis ? sel.filter((id) => !visiveis.some((o) => o.id === id)) : [...new Set([...sel, ...visiveis.map((o) => o.id)])])} style={{ width: 18, height: 18, minHeight: 0 }} /></th><th>Nº</th><th>Cliente / proposta</th><th>Categoria</th><th>Status</th><th>Evento</th><th style={{ textAlign: 'right' }}>Total</th><th></th></tr></thead>
            <tbody>
              {visiveis.map((o) => (
                <tr key={o.id} className={'linha-clicavel' + (marcado(o.id) ? ' linha-marcada' : '')} onClick={() => setAberto(o)} title="Toque para abrir e editar">
                  <td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={'Selecionar ' + o.numero} checked={marcado(o.id)} onChange={() => alternar(o.id)} style={{ width: 18, height: 18, minHeight: 0 }} /></td>
                  <td><b>{o.numero}</b></td>
                  <td><b>{o.clientes?.nome || '—'}</b><div className="sub">{o.projeto}</div></td>
                  <td className="sub">{o.categoria || '—'}</td>
                  <td><span className={'pill ' + (STATUS[o.status] || STATUS.pedido)[1]}>{(STATUS[o.status] || STATUS.pedido)[0]}</span>{o.status === 'recusado' && o.motivo_perda && <div className="sub">{o.motivo_perda}{o.perda_obs ? ' · ' + o.perda_obs : ''}</div>}{(() => { const rs = [...(o.orcamento_respostas || [])].sort((a, b) => b.criado_em.localeCompare(a.criado_em)); const r = rs[0]; return <>
                    {r?.tipo === 'aprovou' && <div><span className="pill p-grn" style={{ marginTop: 4 }}>Aprovou e pediu para agendar · {r.nome}</span></div>}
                    {r?.tipo === 'ajuste' && <div><span className="pill p-amb" style={{ marginTop: 4 }}>Pediu ajuste · {r.nome}</span><div className="sub" style={{ whiteSpace: 'normal' }}>{r.mensagem}</div></div>}
                    {o.link_visto_em && !r && <div className="sub">Cliente abriu o link{o.link_visto_vezes > 1 ? ` (${o.link_visto_vezes}x)` : ''} · {new Date(o.link_visto_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>}
                  </> })()}{o.ajuda_status === 'pedida' && <div><span className="pill" style={{ background: '#7C5CFF', color: '#fff', marginTop: 4 }}>precisa da gestão</span></div>}{o.status === 'recusado' && o.motivo_perda && <div className="sub">{o.motivo_perda}</div>}{['pedido', 'montando'].includes(o.status) && <div className="sub" style={{ color: 'var(--red-ink)' }}>há {horasAtras(o.pedido_em)} h</div>}</td>
                  <td className="sub">{o.evento_dia ? dataBR(o.evento_dia) : o.data_a_definir ? 'a definir' : '—'}{o.evento_cidade ? ' · ' + o.evento_cidade : ''}</td>
                  <td style={{ textAlign: 'right', fontWeight: 700 }}>{brl(total(o))}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn peq" disabled={!total(o)} title={total(o) ? 'Gerar o PDF e enviar ao cliente' : 'Adicione um serviço com valor para gerar o PDF'} onClick={(e) => { e.stopPropagation(); setAberto({ ...o, _previa: true }) }}>Enviar</button>{' '}
                    <button className="btn sec peq" onClick={(e) => { e.stopPropagation(); setAberto(o) }}>Editar</button>
                    {o.status !== 'recusado' && <button className="btn sec peq" style={{ marginLeft: 6 }} onClick={(e) => { e.stopPropagation(); setArquivando(o) }} title="Não aconteceu: guardar na aba Não aconteceram com o motivo">Arquivar</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {aberto && <Editor orc={aberto} onFechar={() => setAberto(null)} />}
      {arquivando && <ArquivarOrcamento orc={arquivando} onFechar={() => setArquivando(null)} onFeito={(m) => { setArquivando(null); setMsgLote(m) }} />}
      {lote && <LotePDF orcs={lote} onFim={(ok) => { setLote(null); if (ok) setMsgLote(`✓ PDF com ${ok} orçamento(s) baixado.`) }} />}
      {servicosAberto && <Servicos onFechar={() => setServicosAberto(false)} />}
    </>
  )
}

// Campo de texto que cresce com o conteúdo: tudo o que foi escrito fica à vista
function TextoAuto({ value, onChange, minRows = 3, ...resto }) {
  const ref = useRef(null)
  useEffect(() => { const t = ref.current; if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px' } }, [value])
  return <textarea ref={ref} rows={minRows} value={value} onChange={onChange} style={{ resize: 'vertical', overflow: 'hidden', lineHeight: 1.5 }} {...resto} />
}

function ClienteBusca({ clientes, clienteId, onEscolher }) {
  const atual = clientes.find((c) => c.id === clienteId)
  const [texto, setTexto] = useState(atual?.nome || '')
  const [aberto, setAberto] = useState(false)
  const [novo, setNovo] = useState(null)
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { if (atual && !aberto) setTexto(atual.nome) }, [atual?.nome])
  const t = texto.trim().toLowerCase()
  const achados = clientes.filter((c) => !t || c.nome.toLowerCase().includes(t)).slice(0, 6)
  const exato = clientes.find((c) => c.nome.toLowerCase() === t)
  async function criar() {
    setSalvando(true)
    const { data: c, error } = await supabase.from('clientes').insert({ nome: texto.trim(), telefone: novo.telefone || null, categoria: 'avulso' }).select().single()
    if (!error && c) {
      let contatoId = null
      if (novo.contato) {
        const { data: k } = await supabase.from('cliente_contatos').insert({ cliente_id: c.id, nome: novo.contato, telefone: novo.telefone || null, principal: true }).select().single()
        contatoId = k?.id || null
      }
      onEscolher(c.id, contatoId)
      setNovo(null); setAberto(false)
    }
    setSalvando(false)
  }
  return (
    <div className="campo" style={{ position: 'relative' }}>Cliente
      <input value={texto} placeholder="Digite o nome do cliente" onFocus={() => setAberto(true)} onBlur={() => setTimeout(() => setAberto(false), 150)}
        onChange={(e) => { setTexto(e.target.value); setAberto(true); setNovo(null); if (atual) onEscolher('', '') }} />
      {aberto && !novo && (texto || achados.length > 0) && (
        <div className="busca-lista">
          {achados.map((c) => <button type="button" key={c.id} onMouseDown={() => { setTexto(c.nome); onEscolher(c.id, ''); setAberto(false) }}>{c.nome}</button>)}
          {texto.trim() && !exato && <button type="button" className="busca-novo" onMouseDown={() => setNovo({ contato: '', telefone: '' })}>+ Criar cliente “{texto.trim()}”</button>}
        </div>
      )}
      {novo && (
        <div className="card" style={{ background: 'var(--soft)', padding: 12, display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
          <b style={{ fontSize: 13 }}>Novo cliente: {texto.trim()}</b>
          <input placeholder="Nome do contato (quem pediu)" value={novo.contato} onChange={(e) => setNovo({ ...novo, contato: e.target.value })} />
          <input placeholder="Telefone / WhatsApp" value={novo.telefone} onChange={(e) => setNovo({ ...novo, telefone: e.target.value })} />
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="btn sec peq" onClick={() => setNovo(null)}>Cancelar</button>
            <button type="button" className="btn peq" disabled={salvando} onClick={criar}>{salvando ? 'Criando…' : 'Criar e usar'}</button>
          </div>
          <span className="sub">O resto do cadastro (CNPJ, endereço) pode ser completado depois em Clientes.</span>
        </div>
      )}
    </div>
  )
}

function Agenda({ dia }) {
  const [jobs, setJobs] = useState(null)
  useEffect(() => {
    if (!dia) { setJobs(null); return }
    const i = new Date(dia + 'T00:00'), f = new Date(dia + 'T23:59')
    supabase.from('jobs').select('id,titulo,inicio,fim,tipo,local_externo,espacos(nome,tipo)').neq('status', 'cancelado').lt('inicio', f.toISOString()).gt('fim', i.toISOString()).order('inicio')
      .then(({ data }) => setJobs(data || []))
  }, [dia])
  if (!dia || jobs === null) return null
  if (!jobs.length) return <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '8px 12px' }}>✓ Estamos livres em {dataBR(dia)}</div>
  return (
    <div className="card" style={{ background: 'var(--soft)', padding: '10px 12px' }}>
      <b style={{ fontSize: 13 }}>Já temos {jobs.length} compromisso(s) em {dataBR(dia)}:</b>
      {jobs.map((j) => {
        const pes = j.tipo === 'pessoal' || j.espacos?.tipo === 'pessoal'
        return <div key={j.id} className="sub" style={{ marginTop: 4 }}><b style={{ color: 'var(--ink)' }}>{hora(j.inicio)}–{hora(j.fim)}</b> · {j.titulo}{pes ? ' (pessoal)' : ` · ${j.local_externo || j.espacos?.nome || ''}`}</div>
      })}
      <div className="sub" style={{ marginTop: 6 }}>Dá pra encaixar ou reagendar? Confira antes de confirmar com o cliente.</div>
    </div>
  )
}

// Marca o orçamento como "não aconteceu", com o motivo, para estudar depois
function ArquivarOrcamento({ orc, onFechar, onFeito }) {
  const [motivo, setMotivo] = useState(orc.motivo_perda || MOTIVOS_PERDA[0])
  const [obs, setObs] = useState(orc.perda_obs || '')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  async function arquivar() {
    setSalvando(true); setErro('')
    const r = await supabase.from('orcamentos').update({ status: 'recusado', motivo_perda: motivo, perda_obs: obs.trim() || null, arquivado_em: new Date().toISOString() }).eq('id', orc.id)
    setSalvando(false)
    if (r.error) { setErro(r.error.message); return }
    onFeito(`✓ Orçamento ${orc.numero || ''} arquivado em "Não aconteceram" (${motivo}).`)
  }
  return (
    <div className="modal-fundo" style={{ zIndex: 60 }} onClick={onFechar}>
      <div className="modal" role="dialog" aria-label="Arquivar orçamento" style={{ width: 'min(520px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <h2>Não aconteceu</h2>
        <div className="sub" style={{ whiteSpace: 'normal' }}>{orc.numero ? orc.numero + ' · ' : ''}{orc.projeto || 'Orçamento'}. Vai para a aba "Não aconteceram", junto com o motivo, para a gente estudar depois.</div>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Por que não aconteceu?<select value={motivo} onChange={(e) => setMotivo(e.target.value)}>{MOTIVOS_PERDA.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>O que mais vale lembrar (opcional)<textarea rows={3} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: acharam caro frente ao concorrente, pediam 20% de desconto" /></label>
        </div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes"><button className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn" disabled={salvando} onClick={arquivar}>Arquivar</button></div>
      </div>
    </div>
  )
}

function Editor({ orc, onFechar }) {
  const { perfil } = useSessao()
  const clientes = useDados(() => supabase.from('clientes').select('*').order('nome'), ['clientes']).dados || []
  const servicos = useDados(() => supabase.from('servicos').select('*').eq('ativo', true).order('nome'), ['servicos']).dados || []
  const validadePadrao = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
  const [f, setF] = useState({
    cliente_id: orc.cliente_id || '', contato_id: orc.contato_id || '', projeto: orc.projeto || '', descricao: orc.descricao || '', status: orc.status || 'pedido', categoria: orc.categoria || '',
    validade: orc.validade || validadePadrao, desconto: orc.desconto || 0,
    montagem_min: orc.montagem_min ?? (/podcast/i.test(orc.categoria || '') ? 120 : 60),
    evento_dia: orc.evento_dia || '', evento_inicio: (orc.evento_inicio || '').slice(0, 5), evento_fim: (orc.evento_fim || '').slice(0, 5),
    data_a_definir: !!orc.data_a_definir, local_a_definir: !!orc.local_a_definir, evento_local: orc.evento_local || '', evento_cidade: orc.evento_cidade || '', deslocamento_km: orc.deslocamento_km ?? '',
    evento_data: orc.evento_data || '', prazo_entrega: orc.prazo_entrega || '', observacoes: orc.observacoes || '',
    condicoes: orc.condicoes || '50% de sinal na aprovação e 50% na entrega. PIX ou transferência.',
    motivo_perda: orc.motivo_perda || '',
  })
  const [verDesconto, setVerDesconto] = useState(Number(orc.desconto) > 0)
  const [itens, setItens] = useState(null)
  const [contatos, setContatos] = useState([])
  const [id, setId] = useState(orc.id)
  const [numero, setNumero] = useState(orc.numero)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [ver, setVer] = useState(!!orc._previa)
  const [orcId, setOrcId] = useState(orc.id || null)
  const [passo, setPasso] = useState(1)
  const celular = useCel()
  const [rota, setRota] = useState(null)
  const [calculando, setCalculando] = useState(false)
  const [gerarAoAprovar, setGerarAoAprovar] = useState(true)
  const [responsavel, setResponsavel] = useState('')
  const [arquivandoEd, setArquivandoEd] = useState(false)
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })

  useEffect(() => { supabase.from('perfis').select('nome').eq('id', orc.responsavel_id || perfil.id).single().then(({ data }) => setResponsavel(data?.nome || '')) }, [orc.responsavel_id, perfil.id])
  useEffect(() => {
    if (orc.id) supabase.from('orcamento_itens').select('*').eq('orcamento_id', orc.id).order('ordem').then(({ data }) => setItens(data || []))
    else setItens([])
  }, [orc.id])
  useEffect(() => {
    if (!f.cliente_id) { setContatos([]); return }
    supabase.from('cliente_contatos').select('*').eq('cliente_id', f.cliente_id).order('nome').then(({ data }) => setContatos(data || []))
  }, [f.cliente_id])

  async function calcular(cidade = f.evento_cidade) {
    if (!cidade.trim()) { setRota(null); return }
    setCalculando(true)
    try {
      const r = await calcularDeslocamento([f.evento_local, cidade].filter(Boolean).join(', '))
        || await calcularDeslocamento(cidade + ', RJ')
      setRota(r || false)
      if (r) setF((x) => ({ ...x, deslocamento_km: r.km }))
    } catch { setRota(false) }
    setCalculando(false)
  }
  if (itens === null) return null

  const subtotal = itens.reduce((s, i) => s + Number(i.quantidade) * Number(i.valor_unitario), 0)
  const total = subtotal - (Number(f.desconto) || 0)
  const cliente = clientes.find((c) => c.id === f.cliente_id)
  const contato = contatos.find((c) => c.id === f.contato_id)
  const km = Number(f.deslocamento_km) || 0
  const vaiAprovar = f.status === 'aprovado' && orc.status !== 'aprovado'

  function addItem(s) {
    setItens([...itens, { descricao: s?.nome || '', detalhe: s?.descricao || '', quantidade: 1, valor_unitario: s?.preco || 0, servico_id: s?.id || null }])
  }
  const mudaItem = (i, k) => (e) => setItens(itens.map((it, j) => (j === i ? { ...it, [k]: e.target.value } : it)))
  const campoTab = { width: '100%', border: '1px solid var(--line)', borderRadius: 8, padding: 8 }

  async function criarAgendamento(o) {
    let jobId = o.job_id
    if (!jobId && o.evento_dia) {
      const { data: esp } = await supabase.from('espacos').select('id,tipo,nome').order('ordem')
      const externo = (esp || []).find((e) => e.tipo === 'externo')
      const ini = new Date(`${o.evento_dia}T${(o.evento_inicio || '09:00').slice(0, 5)}`)
      const fim = o.evento_fim ? new Date(`${o.evento_dia}T${o.evento_fim.slice(0, 5)}`) : new Date(ini.getTime() + 3 * 3600000)
      const tipo = TIPO_DA_CATEGORIA[o.categoria] || 'outro'
      const fora = !!o.evento_local && !/solaira|est[uú]dio/i.test(o.evento_local)
      const mm = o.montagem_min
      const min = mm == null ? antecedencia(tipo, fora ? 'externo' : 'sala', false) : mm === 999 ? Math.max(60, Math.round((ini - new Date(`${o.evento_dia}T08:00`)) / 60000)) : mm
      const { data: job } = await supabase.from('jobs').insert({
        titulo: o.projeto, tipo, status: 'confirmado', cliente_id: o.cliente_id, contato_id: o.contato_id,
        espaco_id: fora ? externo?.id || null : null, local_externo: [o.evento_local, o.evento_cidade].filter(Boolean).join(' · ') || null,
        inicio: ini.toISOString(), fim: fim.toISOString(), montagem_inicio: min ? new Date(ini.getTime() - min * 60000).toISOString() : null,
        destaque: fora || ['podcast', 'evento_externo'].includes(tipo),
        observacoes: `Criado a partir do orçamento ${o.numero}.${fora ? '' : ' Definir a sala.'}${km ? ` Deslocamento ~${km} km (ida).` : ''}`,
        necessidades: o.descricao || '',
      }).select().single()
      if (job) {
        jobId = job.id; await supabase.from('orcamentos').update({ job_id: job.id }).eq('id', o.id); await gerarRotinas(job)
        // a data chegou: fecha a tarefa de marcar a data e liga as outras ao agendamento
        await supabase.from('tarefas').update({ status: 'feita', concluida_em: new Date().toISOString(), concluida_por: perfil.id, nota: `Data marcada: ${dataBR(o.evento_dia)}` }).eq('titulo', `Marcar a data com o cliente · ${o.projeto}`).neq('status', 'feita')
        await supabase.from('tarefas').update({ job_id: job.id }).is('job_id', null).in('titulo', [`Contatar o cliente para o briefing · ${o.projeto}`, `Confirmar equipe e equipamentos · ${o.projeto}`, `Confirmar o local com o cliente · ${o.projeto}`])
      }
    }
    return jobId
  }

  async function aoAprovar(o) {
    const tarefas = []
    const amanha = new Date(Date.now() + 86400000); amanha.setHours(12, 0, 0, 0)
    const jobId = await criarAgendamento(o)
    if (!o.evento_local && !o.evento_cidade) tarefas.push({ titulo: `Confirmar o local com o cliente · ${o.projeto}`, categoria: 'job' })
    if (!o.evento_dia) tarefas.push({ titulo: `Marcar a data com o cliente · ${o.projeto}`, categoria: 'job' })
    tarefas.push({ titulo: `Contatar o cliente para o briefing · ${o.projeto}`, categoria: 'job', descricao: `Orçamento ${o.numero} aprovado. Pegar detalhes, roteiro, referências e contatos do dia.` })
    tarefas.push({ titulo: `Confirmar equipe e equipamentos · ${o.projeto}`, categoria: 'job' })
    await supabase.from('tarefas').insert(tarefas.map((t, k) => ({ ...t, job_id: jobId || null, responsavel_id: perfil.id, prazo: new Date(amanha.getTime() + k * 3600000).toISOString(), status: 'a_fazer' })))
    return jobId
  }

  async function reabrir() {
    const r = await supabase.from('orcamentos').update({ status: 'montando', arquivado_em: null }).eq('id', id)
    if (r.error) { setErro(r.error.message); return }
    onFechar()
  }
  async function excluir() {
    if (!window.confirm(`Excluir o orçamento ${numero || ''} de vez? Não dá para desfazer. Se foi um serviço que não aconteceu, use "Não aconteceu · arquivar" para guardar o motivo.`)) return
    await supabase.from('orcamento_itens').delete().eq('orcamento_id', id)
    const r = await supabase.from('orcamentos').delete().eq('id', id)
    if (r.error) { setErro('Não foi possível excluir: ' + r.error.message); return }
    onFechar()
  }
  async function salvar(extra = {}) {
    setErro(''); setAviso('')
    if (!f.projeto) { setErro('Escreva a descrição da proposta.'); return false }
    const st = extra.status || f.status
    const dados = {
      ...f, ...extra, cliente_id: f.cliente_id || null, contato_id: f.contato_id || null, desconto: Number(f.desconto) || 0,
      evento_dia: f.data_a_definir ? null : f.evento_dia || null, evento_inicio: f.data_a_definir ? null : f.evento_inicio || null, evento_fim: f.data_a_definir ? null : f.evento_fim || null,
      evento_local: f.local_a_definir ? null : f.evento_local || null, evento_cidade: f.local_a_definir ? null : f.evento_cidade || null, deslocamento_km: f.deslocamento_km === '' ? null : Number(f.deslocamento_km),
      categoria: f.categoria || null, motivo_perda: f.motivo_perda || null, arquivado_em: st === 'recusado' ? (orc.arquivado_em || new Date().toISOString()) : null, responsavel_id: orc.responsavel_id || perfil.id,
      enviado_em: st === 'enviado' && !orc.enviado_em ? new Date().toISOString() : orc.enviado_em || null,
      aprovado_em: st === 'aprovado' && !orc.aprovado_em ? new Date().toISOString() : orc.aprovado_em || null,
    }
    const r = id ? await supabase.from('orcamentos').update(dados).eq('id', id).select().single() : await supabase.from('orcamentos').insert(dados).select().single()
    if (r.error) { setErro(r.error.message); return false }
    setId(r.data.id); setNumero(r.data.numero)
    if (extra.status) setF((x) => ({ ...x, status: extra.status }))
    await supabase.from('orcamento_itens').delete().eq('orcamento_id', r.data.id)
    if (itens.length) await supabase.from('orcamento_itens').insert(itens.map((it, k) => ({ orcamento_id: r.data.id, servico_id: it.servico_id || null, descricao: it.descricao, detalhe: it.detalhe, quantidade: Number(it.quantidade) || 0, valor_unitario: Number(it.valor_unitario) || 0, ordem: k })))
    if (!vaiAprovar && r.data.status === 'aprovado' && !r.data.job_id && r.data.evento_dia) {
      const jobId = await criarAgendamento(r.data)
      if (jobId) setAviso('Data definida! Criei o agendamento deste orçamento aprovado.')
    }
    if (vaiAprovar && gerarAoAprovar) {
      const jobId = await aoAprovar(r.data)
      setAviso(jobId ? 'Aprovado! Criei o agendamento e as tarefas de briefing.' : 'Aprovado! Criei as tarefas de briefing (sem data ainda, então sem agendamento).')
      orc.status = 'aprovado'
    }
    return r.data.id
  }

  if (ver && itens === null) return <div className="modal-fundo"><div className="pill p-amb">Preparando o PDF…</div></div>
  if (ver) return <Visualizar orcId={orcId} numero={numero} f={f} cliente={cliente} contato={contato} responsavel={responsavel} itens={itens} subtotal={subtotal} total={total} onVoltar={() => setVer(false)}
    onEnviado={() => ['pedido', 'montando'].includes(f.status) && salvar({ status: 'enviado' })} />

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal orc-modal" data-passo={passo} style={{ width: 'min(920px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <h2>{numero ? `Orçamento ${numero}` : 'Novo orçamento'}</h2>
        <div className="so-cel passos" aria-live="polite"><span>Passo {passo} de 3</span> · <b>{PASSOS[passo - 1]}</b><div className="passos-barra"><i style={{ width: `${passo * 33.4}%` }} /></div></div>
        <div className="form">
          <div data-p="1" style={{ display: 'contents' }}><ClienteBusca clientes={clientes} clienteId={f.cliente_id} onEscolher={(c, k) => setF((x) => ({ ...x, cliente_id: c, contato_id: k }))} /></div>
          <label className="campo" data-p="1">A/C (contato)<select value={f.contato_id} onChange={muda('contato_id')} disabled={!contatos.length}><option value="">{contatos.length ? '—' : 'sem contatos cadastrados'}</option>{contatos.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.cargo ? ` · ${c.cargo}` : ''}{c.telefone ? ` · ${c.telefone}` : ''}</option>)}</select></label>
          <label className="campo" data-p="1" style={{ gridColumn: '1 / -1' }}>Descrição da proposta<input value={f.projeto} onChange={muda('projeto')} placeholder="Ex.: Cobertura audiovisual · Festival de dança" /></label>
          <label className="campo" data-p="1">Categoria<select value={f.categoria} onChange={muda('categoria')}><option value="">—</option>{CATEGORIAS_ORC.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="campo" data-p="3">Status<select value={f.status} onChange={muda('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
          {f.status === 'recusado' && <label className="campo" data-p="3" style={{ gridColumn: '1 / -1' }}>Por que não fechou?<select value={f.motivo_perda} onChange={muda('motivo_perda')}><option value="">—</option>{MOTIVOS_PERDA.map((m) => <option key={m}>{m}</option>)}</select></label>}
          {vaiAprovar && <label className="campo" data-p="3" style={{ gridColumn: '1 / -1', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={gerarAoAprovar} onChange={(e) => setGerarAoAprovar(e.target.checked)} style={{ minHeight: 0, width: 18, height: 18 }} />
            <span><b>Ao salvar, criar o agendamento e as tarefas</b> <span className="sub">· contatar o cliente para o briefing, confirmar equipe e equipamentos{f.evento_dia ? '' : ', marcar a data'}</span></span>
          </label>}
          <label className="campo" data-p="3" style={{ gridColumn: '1 / -1' }}>Escopo · o que vamos entregar
            <TextoAuto minRows={5} value={f.descricao} onChange={muda('descricao')} placeholder={'Cole aqui o que vamos entregar. Use - no começo da linha para tópicos e **texto** para negrito.\n- Captação em 2 câmeras do espetáculo inteiro\n- Fotografia com 2 fotógrafas\n- Edição do show completo'} />
          </label>
        </div>

        <div data-p="3" style={{ display: 'contents' }}><ConversaInterna orc={orc} garantirId={() => salvar()} /></div>
        <div className="form">
          <div className="campo" data-p="1">Data do evento
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {f.data_a_definir ? <span className="pill p-amb" style={{ flex: 1, padding: '10px 12px' }}>A definir com o cliente</span> : <input type="date" value={f.evento_dia} onChange={muda('evento_dia')} style={{ flex: 1 }} />}
              <button type="button" className={'btn peq ' + (f.data_a_definir ? '' : 'sec')} onClick={() => setF({ ...f, data_a_definir: !f.data_a_definir })}>A definir</button>
            </div>
          </div>
          {!f.data_a_definir && <div className="campo" data-p="1">Horário
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="time" value={f.evento_inicio} onChange={muda('evento_inicio')} aria-label="Início" /><span className="sub">até</span><input type="time" value={f.evento_fim} onChange={muda('evento_fim')} aria-label="Fim" /></div>
          </div>}
          {!f.data_a_definir && <div className="campo" data-p="1" style={{ gridColumn: '1 / -1' }}>Montagem antes do início
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="radiogroup" aria-label="Montagem antes do início">
              {MONTAGENS.map(([v, n]) => <button type="button" key={v} role="radio" aria-checked={f.montagem_min === v} className={'btn peq ' + (f.montagem_min === v ? '' : 'sec')} onClick={() => setF({ ...f, montagem_min: v })}>{n}</button>)}
            </div>
            <span className="sub">Estúdio costuma ser 1h, podcast 2h. Vira o horário de montagem no agendamento.</span>
          </div>}
          {f.evento_dia && !f.data_a_definir && <div className="campo" data-p="1" style={{ gridColumn: '1 / -1' }}><Agenda dia={f.evento_dia} /></div>}
          <div className="campo" data-p="1">Local / endereço
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {f.local_a_definir ? <span className="pill p-amb" style={{ flex: 1, padding: '10px 12px' }}>A definir com o cliente</span> : <input value={f.evento_local} onChange={muda('evento_local')} placeholder="Ex.: Colégio X, Rua tal, 100 · ou Solaira Studios" style={{ flex: 1 }} />}
              <button type="button" className={'btn peq ' + (f.local_a_definir ? '' : 'sec')} onClick={() => setF({ ...f, local_a_definir: !f.local_a_definir })}>A definir</button>
            </div>
          </div>
          {!f.local_a_definir && <label className="campo" data-p="1">Cidade<input value={f.evento_cidade} onChange={muda('evento_cidade')} onBlur={() => calcular()} placeholder="Ex.: Vassouras" /></label>}
          {!f.local_a_definir && (km > 0 || calculando || (f.evento_cidade && rota === false)) && (
            <div className="campo" data-p="1" style={{ gridColumn: '1 / -1' }}>
              <div className={'pill ' + (km >= 30 ? 'p-amb' : 'p-blu')} style={{ whiteSpace: 'normal', padding: '10px 12px', lineHeight: 1.5 }}>
                {calculando ? 'Calculando o deslocamento a partir do estúdio…' : !km ? 'Não consegui calcular a distância automaticamente. Informe os km abaixo.' : <>
                  <b>Deslocamento: ~{km} km de Volta Redonda até {f.evento_cidade || 'o local'}</b> · {km * 2} km ida e volta{rota?.min ? ` · cerca de ${rota.min >= 60 ? Math.floor(rota.min / 60) + 'h' + String(rota.min % 60).padStart(2, '0') : rota.min + ' min'} de viagem` : ''}. Será informado no orçamento como deslocamento incluso.
                </>}
              </div>
              <span className="sub" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>Distância em km (ida), se quiser ajustar: <input type="number" min="0" value={f.deslocamento_km} onChange={muda('deslocamento_km')} style={{ width: 90 }} aria-label="Quilômetros" /></span>
            </div>
          )}
        </div>

        <div className="campo" data-p="2">Serviços e valores
          {!itens.length && <div style={{ display: 'block', padding: '10px 12px', lineHeight: 1.45, borderRadius: 10, background: 'rgba(247,144,9,.12)', border: '1px solid rgba(247,144,9,.5)', color: 'var(--amber-ink)', fontSize: 13.5, fontWeight: 500 }}>Ainda sem valor. Toque em <b>+ Serviço com valor</b>, escreva o serviço (ex.: "Gravação audiovisual") e o valor. Depois toque em <b>Visualizar</b> para gerar o PDF.</div>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button type="button" className={'btn peq ' + (itens.length ? 'sec' : '')} onClick={() => addItem()}>+ Serviço com valor</button>
            {servicos.map((s) => <button key={s.id} type="button" className="btn sec peq" onClick={() => addItem(s)}>+ {s.nome}</button>)}
          </div>
        </div>
        <div className="so-desk" data-p="2" style={{ overflowX: 'auto' }}>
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
        <div className="so-cel so-cards" data-p="2">
          {itens.map((it, i) => (
            <div key={i} className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label className="campo">Serviço<input value={it.descricao} onChange={mudaItem(i, 'descricao')} aria-label="Serviço" placeholder="Serviço" /></label>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,2fr) auto', gap: 8, alignItems: 'end' }}>
                <label className="campo">Qtd<input type="number" inputMode="numeric" min="0" step="1" value={it.quantidade} onChange={mudaItem(i, 'quantidade')} aria-label="Quantidade" /></label>
                <label className="campo">Valor un. (R$)<input type="number" inputMode="decimal" min="0" step="0.01" value={it.valor_unitario} onChange={mudaItem(i, 'valor_unitario')} aria-label="Valor unitário" /></label>
                <button type="button" className="btn sec" onClick={() => setItens(itens.filter((_, j) => j !== i))} aria-label="Remover item">×</button>
              </div>
              <div style={{ textAlign: 'right', fontWeight: 700 }}>{brl(it.quantidade * it.valor_unitario)}</div>
            </div>
          ))}
        </div>

        <div className="form" data-p="3">
          <label className="campo">Prazo de entrega<input value={f.prazo_entrega} onChange={muda('prazo_entrega')} placeholder="Ex.: fotos em 7 dias, vídeo em 15 dias" /></label>
          <label className="campo">Válido até<input type="date" value={f.validade} onChange={muda('validade')} /></label>
          {verDesconto
            ? <label className="campo">Desconto (R$)<input type="number" min="0" step="0.01" value={f.desconto} onChange={muda('desconto')} /></label>
            : <div className="campo"><span>&nbsp;</span><button type="button" className="link-btn sub" style={{ alignSelf: 'flex-start' }} onClick={() => setVerDesconto(true)}>+ dar desconto (só se o cliente pedir)</button></div>}
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Condições de pagamento<TextoAuto minRows={2} value={f.condicoes} onChange={muda('condicoes')} /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Observações (opcional)<TextoAuto minRows={2} value={f.observacoes} onChange={muda('observacoes')} placeholder="Ex.: Valor referente à execução dos serviços descritos, incluindo despesas de envio e impostos." /></label>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 24, fontSize: 15 }}>
          {Number(f.desconto) > 0 && <span>Subtotal <b>{brl(subtotal)}</b></span>}<span>Total <b style={{ fontSize: 20 }}>{brl(total)}</b></span>
        </div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        {aviso && <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: 8 }}>{aviso}</div>}
        {arquivandoEd && <ArquivarOrcamento orc={{ ...orc, id, numero }} onFechar={() => setArquivandoEd(false)} onFeito={() => { setArquivandoEd(false); onFechar() }} />}
        <div className="so-cel passos-nav" data-p="1">
          <button type="button" className="btn" onClick={() => { setPasso(2); document.querySelector('.orc-modal')?.scrollTo?.(0, 0) }}>Continuar · serviços</button>
        </div>
        <div className="so-cel passos-nav" data-p="2">
          <button type="button" className="btn sec" onClick={() => setPasso(1)}>Voltar</button>
          <button type="button" className="btn" onClick={() => { setPasso(3); document.querySelector('.orc-modal')?.scrollTo?.(0, 0) }}>Continuar · detalhes</button>
        </div>
        <div className="acoes" data-p="3">
          <button type="button" className="btn sec so-cel" onClick={() => setPasso(2)}>← Serviços</button>
          {id && f.status !== 'recusado' && <button className="btn sec" style={{ marginRight: 'auto' }} onClick={() => setArquivandoEd(true)} title="Não aconteceu: guardar na aba Não aconteceram com o motivo">Não aconteceu · arquivar</button>}
          {id && f.status === 'recusado' && <button className="btn sec" style={{ marginRight: 'auto' }} onClick={reabrir}>Reabrir orçamento</button>}
          {id && !orc.job_id && ['pedido', 'montando', 'recusado'].includes(f.status) && <button className="btn sec" onClick={excluir} title="Apagar de vez (só para orçamento feito por engano)">Excluir</button>}
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          <button className="btn sec" onClick={async () => { if (await salvar()) { if (!vaiAprovar) onFechar() } }}>Salvar</button>
          <button className="btn" onClick={async () => { const id = await salvar(); if (id) { setOrcId(id); setVer(true) } }}>Enviar ao cliente</button>
        </div>
      </div>
    </div>
  )
}

const dataBR = (d) => d ? new Date(d + 'T12:00').toLocaleDateString('pt-BR') : ''
const hBR = (t) => t ? t.slice(0, 5).replace(':00', 'h').replace(':', 'h') : ''
function dataEvento(f) {
  if (f.data_a_definir) return 'A definir'
  if (!f.evento_dia) return f.evento_data || ''
  const d = new Date(f.evento_dia + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  return d + (f.evento_inicio ? `, ${f.evento_fim ? 'das ' + hBR(f.evento_inicio) + ' às ' + hBR(f.evento_fim) : 'às ' + hBR(f.evento_inicio)}` : '')
}
const nomeArquivo = (numero, cliente) => `Orcamento ${numero || ''} ${cliente || ''}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w .-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf'

function Visualizar({ orcId, numero, f, cliente, contato, responsavel, itens, subtotal, total, onVoltar, onEnviado }) {
  const folha = useRef(null)
  const [larg, setLarg] = useState(window.innerWidth)
  const [gerando, setGerando] = useState('')
  const [aviso, setAviso] = useState('')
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
  async function link(tipo) {
    setAviso('')
    setGerando('Criando o link…')
    try {
      const { data: token, error } = await supabase.rpc('orcamento_link', { p_orc: orcId })
      if (error || !token) { setAviso('Não consegui criar o link agora. Tente de novo.'); return }
      const url = `${window.location.origin}/orcamento/${token}`
      const texto = `Olá${contato?.nome ? ', ' + contato.nome.split(' ')[0] : ''}! Segue o orçamento ${numero} · ${f.projeto} da Solaira Studios. Você pode ver, baixar o PDF, aprovar ou pedir ajustes por aqui: ${url}`
      if (tipo === 'copiar') {
        try { await navigator.clipboard.writeText(texto); setAviso('Mensagem com o link copiada. É só colar no WhatsApp ou no e-mail.') } catch { setAviso('Link: ' + url) }
      } else {
        let fone = (contato?.telefone || cliente?.telefone || '').replace(/\D/g, '')
        if (fone && !fone.startsWith('55')) fone = '55' + fone
        window.open(`https://wa.me/${fone}?text=${encodeURIComponent(texto)}`, '_blank')
        setAviso('Abri o WhatsApp com a mensagem e o link.')
      }
      onEnviado?.()
    } finally { setGerando('') }
  }
  async function acao(tipo) {
    setGerando(tipo === 'whats' ? 'Preparando para o WhatsApp…' : tipo === 'email' ? 'Preparando o e-mail…' : 'Gerando PDF…')
    try {
      const blob = await pdf()
      if (tipo === 'baixar') { baixar(blob); return }
      const texto = `Olá${contato?.nome ? ', ' + contato.nome.split(' ')[0] : ''}! Segue o orçamento ${numero} · ${f.projeto} da Solaira Studios. Qualquer dúvida, estou à disposição.`
      if (tipo === 'email') {
        baixar(blob)
        const para = contato?.email || cliente?.email || ''
        const corpo = `${texto}\n\n(O PDF ${arquivo} vai em anexo.)\n\n${responsavel || 'Equipe'} · Solaira Studios`
        window.location.href = `mailto:${para}?subject=${encodeURIComponent(`Orçamento ${numero} · ${f.projeto} · Solaira Studios`)}&body=${encodeURIComponent(corpo)}`
        setAviso(`O PDF foi baixado. No e-mail que abriu, anexe o arquivo “${arquivo}” antes de enviar.`)
        onEnviado?.()
        return
      }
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
          <button className="btn" disabled={!!gerando || !orcId} onClick={() => link('whats')} style={{ background: '#25D366', color: '#05230F' }}>Enviar link no WhatsApp</button>
          <button className="btn sec" disabled={!!gerando || !orcId} onClick={() => link('copiar')}>Copiar link</button>
          <button className="btn sec" disabled={!!gerando} onClick={() => acao('whats')}>Enviar PDF no WhatsApp</button>
          <button className="btn sec" disabled={!!gerando} onClick={() => acao('email')}>PDF por e-mail</button>
          <button className="btn sec" disabled={!!gerando} onClick={() => acao('baixar')}>Baixar PDF</button>
        </div>
        {gerando && <div className="pill p-amb">{gerando}</div>}
        {aviso && <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '8px 12px', maxWidth: 794 }}>{aviso}</div>}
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
            {dataEvento(f) && <div><b style={{ color: TINTA }}>Data</b> · {dataEvento(f)}</div>}
            {f.local_a_definir ? <div><b style={{ color: TINTA }}>Local</b> · A definir</div> : (f.evento_local || f.evento_cidade) && <div><b style={{ color: TINTA }}>Local</b> · {[f.evento_local, f.evento_cidade].filter(Boolean).join(' · ')}</div>}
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

        <div className="evitar" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          {[['Pagamento', f.condicoes], ['Prazo de entrega', f.prazo_entrega || 'A combinar'], ...(Number(f.deslocamento_km) >= 5 ? [['Deslocamento', `Incluso · ~${Number(f.deslocamento_km)} km de Volta Redonda até ${f.evento_cidade || 'o local'} (ida e volta ${Number(f.deslocamento_km) * 2} km)`]] : [])].map(([t, v]) => (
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

// Gera um único PDF com vários orçamentos, um por página
function LotePDF({ orcs, onFim }) {
  const area = useRef(null)
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    (async () => {
      const ids = orcs.map((o) => o.id)
      const [it, cl, ct, pf] = await Promise.all([
        supabase.from('orcamento_itens').select('*').in('orcamento_id', ids).order('ordem'),
        supabase.from('clientes').select('*').in('id', orcs.map((o) => o.cliente_id).filter(Boolean)),
        supabase.from('cliente_contatos').select('*').in('id', orcs.map((o) => o.contato_id).filter(Boolean)),
        supabase.from('perfis').select('id,nome').in('id', orcs.map((o) => o.responsavel_id).filter(Boolean)),
      ])
      setDados(orcs.map((o) => {
        const itens = (it.data || []).filter((i) => i.orcamento_id === o.id)
        const subtotal = itens.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0)
        return { o, itens, subtotal, total: subtotal - (Number(o.desconto) || 0), cliente: (cl.data || []).find((c) => c.id === o.cliente_id), contato: (ct.data || []).find((c) => c.id === o.contato_id), responsavel: (pf.data || []).find((p) => p.id === o.responsavel_id)?.nome }
      }))
    })()
  }, [])
  useEffect(() => {
    if (!dados) return
    (async () => {
      try {
        const html2pdf = (await import('html2pdf.js')).default
        await new Promise((r) => setTimeout(r, 300))
        await html2pdf().set({
          margin: 0, filename: `Orcamentos ${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.pdf`, image: { type: 'jpeg', quality: 0.96 },
          html2canvas: { scale: 2, backgroundColor: '#ffffff', useCORS: true },
          jsPDF: { unit: 'px', format: [794, 1123], hotfixes: ['px_scaling'] },
          pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.evitar'] },
        }).from(area.current).save()
        onFim(dados.length)
      } catch (e) { setErro(String(e.message || e)) }
    })()
  }, [dados])
  return (
    <div className="modal-fundo">
      <div className="modal" style={{ width: 'min(420px, 100%)', alignItems: 'center', textAlign: 'center' }}>
        <b>{erro ? 'Não foi possível gerar o PDF' : `Gerando PDF com ${orcs.length} orçamento(s)…`}</b>
        <div className="sub">{erro || 'Um por página, com a identidade da Solaira.'}</div>
        {erro && <button className="btn sec" onClick={() => onFim(0)}>Fechar</button>}
      </div>
      <div style={{ position: 'fixed', left: -10000, top: 0 }}>
        <div ref={area}>
          {(dados || []).map((d, i) => (
            <div key={d.o.id}>
              {i > 0 && <div className="html2pdf__page-break" />}
              <Folha numero={d.o.numero} f={d.o} cliente={d.cliente} contato={d.contato} responsavel={d.responsavel} itens={d.itens} subtotal={d.subtotal} total={d.total} />
            </div>
          ))}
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
