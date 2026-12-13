import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { FichaVer } from './FichaTeatro'
import { SolicitacoesParaTeatro } from './SolicitacoesTeatro'

export const SERVICOS_TEATRO = ['Iluminação', 'Sonorização', 'Projeção', 'Carregador', 'Representante técnico', 'Eletricista', 'Brigadista', 'Outros']
export const DIA_ANTES = { sim: 'Sim', nao: 'Não', nao_sei: 'Ainda não sei' }
export const DIA_ANTES_TXT = { sim: '🟢 Teatro livre na véspera para montagem', nao: '🔴 Sem véspera: montagem no mesmo dia', nao_sei: '❓ Véspera para montagem a confirmar' }
export function textoCarga(c) {
  if (!c || !c.quantidade) return ''
  const dias = (c.dias || []).map((d) => `${new Date(d.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')}${d.inicio ? ' ' + d.inicio + (d.fim ? '–' + d.fim : '') : ''}`)
  return `${c.quantidade} carregador${Number(c.quantidade) > 1 ? 'es' : ''}${dias.length ? ' · ' + dias.join(' · ') : ''}`
}
export const PAGANTES = ['FEVRE', 'Outra secretaria', 'Empresa ou particular']
export const REGISTRO = {
  chegada: ['🟢', 'Equipe Solaira chegou'], saida: ['⚪', 'Equipe Solaira saiu'], abertura: ['🔓', 'Teatro aberto'],
  fechamento: ['🔒', 'Teatro fechado e entregue'], limpeza: ['🧹', 'Limpeza conferida'], ocorrencia: ['⚠️', 'Ocorrência'], nota: ['📝', 'Anotação'],
}
const STATUS_PEDIDO = { recebido: ['Pedido enviado', 'p-amb'], em_analise: ['Pedido enviado · em análise', 'p-amb'], confirmado: ['✓ Evento confirmado pela equipe Solaira Audiovisual', 'p-grn'], recusado: ['Não foi possível atender', 'p-red'] }
const diaLongo = (d) => { const s = new Date(d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }); return s[0].toUpperCase() + s.slice(1) }
const diaCurto = (d) => new Date(d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
const h = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dataBR = (s) => s ? s.split('-').reverse().slice(0, 2).join('/') : ''

// Portal do teatro: eventos em que a Solaira opera, registros do dia e pedidos
export default function PortalTeatro({ clienteId, previa }) {
  const { perfil } = useSessao()
  const eventos = useDados(() => supabase.rpc('portal_teatro_eventos', previa ? { p_cliente: clienteId } : {}), ['jobs', 'job_equipe', 'pedidos_teatro'], [clienteId]).dados || []
  const ids = eventos.map((e) => e.id)
  const registros = useDados(() => ids.length ? supabase.from('teatro_registros').select('*').in('job_id', ids).order('quando') : Promise.resolve({ data: [] }), ['teatro_registros'], [ids.join(',')]).dados || []
  const fichas = useDados(() => ids.length ? supabase.from('teatro_fichas').select('*').in('job_id', ids) : Promise.resolve({ data: [] }), ['teatro_fichas'], [ids.join(',')]).dados || []
  const pedidos = useDados(() => supabase.from('pedidos_teatro').select('*').eq('cliente_id', clienteId).order('criado_em', { ascending: false }), ['pedidos_teatro'], [clienteId]).dados || []
  const [aberto, setAberto] = useState(null)
  const [pedir, setPedir] = useState(false)
  const [alterar, setAlterar] = useState(null)
  const agora = new Date()
  const proximos = eventos.filter((e) => new Date(e.fim) >= agora)
  const passados = eventos.filter((e) => new Date(e.fim) < agora).reverse()
  const destaque = proximos[0]
  const doEvento = (id) => registros.filter((r) => r.job_id === id)
  const ocorrencias = registros.filter((r) => r.tipo === 'ocorrencia' && r.para_teatro && !r.resolvido_em)
  const primeiro = (perfil?.nome || '').split(' ')[0]

  async function verFoto(caminho) {
    const { data } = await supabase.storage.from('anexos').createSignedUrl(caminho, 600)
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener')
  }
  async function resolver(id) {
    if (previa) return
    await supabase.rpc('portal_resolver_ocorrencia', { p_id: id })
  }

  return (
    <div className="ptt">
      <section className="ptt-hero">
        <div style={{ flex: '1 1 340px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="pt-rotulo">{previa ? 'Prévia · como o teatro vê' : `Olá${primeiro ? ', ' + primeiro : ''}`}</div>
          <h1 style={{ margin: 0 }}>Teatro Municipal Maestro Franklin</h1>
          <div className="ptt-cidade">Volta Redonda · Portal do Teatro com a Solaira Audiovisual</div>
          <p style={{ margin: 0, color: 'var(--muted2)', fontSize: 15, lineHeight: 1.5 }}>Os eventos em que a Solaira trabalha no Teatro Maestro Franklin: horários, equipe escalada e tudo o que aconteceu em cada um. Precisa da gente? Contrate a Solaira Audiovisual por aqui.</p>
        </div>
        <button className="btn ptt-pedir" onClick={() => setPedir(true)}>+ Contratar · Solaira Audiovisual</button>
      </section>

      <SolicitacoesParaTeatro clienteId={clienteId} previa={previa} />

      {!!ocorrencias.length && <section className="ptt-ocorrencias">
        <div className="pt-rotulo" style={{ color: '#FDB022' }}>Para o teatro resolver · {ocorrencias.length}</div>
        {ocorrencias.map((o) => {
          const ev = eventos.find((e) => e.id === o.job_id)
          return <div key={o.id} className="ptt-ocor">
            <span style={{ flex: 1, minWidth: 200 }}><b>⚠️ {o.texto}</b><small>{ev?.titulo} · {diaCurto(o.quando)} {h(o.quando)}{o.quem ? ' · avisado por ' + o.quem : ''}</small></span>
            {o.foto && <button type="button" className="btn sec peq" onClick={() => verFoto(o.foto)}>Ver foto</button>}
            <button className="btn peq" disabled={previa} onClick={() => resolver(o.id)}>✓ Resolvido</button>
          </div>
        })}
      </section>}

      {destaque ? <section className="ptt-destaque">
        <div className="pt-rotulo">Próximo evento com a Solaira</div>
        <h2>{destaque.titulo}</h2>
        {(() => { const fd = fichas.find((f) => f.job_id === destaque.id); return fd && (fd.natureza || fd.contratante) ? <div className="ptt-rodape-ev">{fd.natureza && <span className="pill p-blu">{{ publico: 'Público', privado: 'Privado', particular: 'Particular' }[fd.natureza]}</span>}{fd.contratante && <span>Contratante: <b>{fd.contratante}</b></span>}{fd.pagante && <span>Quem paga: <b>{fd.pagante}</b></span>}</div> : null })()}
        <div className="ptt-quando">{diaLongo(destaque.inicio)}</div>
        <div className="ptt-horarios">
          {new Date(destaque.montagem) < new Date(destaque.inicio) && <div><b>{h(destaque.montagem)}</b><small>Solaira chega e monta</small></div>}
          <div className="forte"><b>{h(destaque.inicio)}</b><small>Início</small></div>
          <div><b>{h(destaque.fim)}</b><small>Fim previsto</small></div>
        </div>
        <div className="ptt-chips">{destaque.servicos.map((s) => <span key={s}>{s}</span>)}</div>
        <div className="ptt-rodape-ev"><span>Equipe: <b>{destaque.equipe.length ? destaque.equipe.join(', ') : 'a definir'}</b></span><span>Responsável: <b>{destaque.responsavel}</b></span><span className="pill p-grn">✓ Confirmado pela equipe Solaira Audiovisual</span></div>
      </section> : <section className="card vazio">Nenhum evento da Solaira agendado no teatro por enquanto.</section>}

      <section className="ptt-bloco">
        <div className="pt-rotulo">Próximos eventos · {proximos.length}</div>
        {proximos.map((e) => <EventoLinha key={e.id} e={e} ficha={fichas.find((f) => f.job_id === e.id)} regs={doEvento(e.id)} aberto={aberto === e.id} onAbrir={() => setAberto(aberto === e.id ? null : e.id)} />)}
        {!proximos.length && <div className="sub">Nada marcado daqui para frente.</div>}
      </section>

      {!!pedidos.length && <section className="ptt-bloco">
        <div className="pt-rotulo">Seus pedidos</div>
        {pedidos.map((p) => <div key={p.id} className="ptt-linha" style={{ cursor: 'default' }}>
          <div className="ptt-data"><b>{dataBR(p.dia)}</b><small>{(p.dias || []).length > 1 ? `+${p.dias.length - 1} dia(s)` : ''}</small></div>
          <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 4 }}><b>{p.evento}</b><small>{[(p.dias || []).length > 1 ? p.dias.map(dataBR).join(', ') : '', (p.servicos || []).join(', '), p.pagante_nome ? 'pagamento: ' + p.pagante_nome : ''].filter(Boolean).join(' · ')}</small>{p.dia_antes && <small>{DIA_ANTES_TXT[p.dia_antes]}</small>}{p.carregadores && <small>🚚 {textoCarga(p.carregadores)}</small>}{p.resposta && <small style={{ color: 'var(--ink)' }}>Solaira: {p.resposta}</small>}{p.alterado_em && <small>✏️ alterado em {new Date(p.alterado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}{p.alteracao_pendente ? ' · a Solaira foi avisada' : ''}</small>}<ConversaPedido pedido={p} lado="teatro" previa={previa} /></div>
          {p.status !== 'recusado' && <button type="button" className="btn sec peq" onClick={() => setAlterar(p)}>✏️ Alterar</button>}
          <span className={'pill ' + (STATUS_PEDIDO[p.status] || STATUS_PEDIDO.recebido)[1]} style={{ whiteSpace: 'normal', fontSize: 13, padding: '6px 10px' }}>{(STATUS_PEDIDO[p.status] || STATUS_PEDIDO.recebido)[0]}</span>
        </div>)}
      </section>}

      {!!passados.length && <section className="ptt-bloco">
        <div className="pt-rotulo">Eventos realizados</div>
        {passados.map((e) => <EventoLinha key={e.id} e={e} ficha={fichas.find((f) => f.job_id === e.id)} regs={doEvento(e.id)} aberto={aberto === e.id} onAbrir={() => setAberto(aberto === e.id ? null : e.id)} passado />)}
      </section>}

      {pedir && <PedidoModal clienteId={clienteId} previa={previa} onFechar={() => setPedir(false)} />}
      {alterar && <PedidoModal clienteId={clienteId} previa={previa} editar={alterar} onFechar={() => setAlterar(null)} />}
    </div>
  )
}

function EventoLinha({ e, ficha, regs, aberto, onAbrir, passado }) {
  const fechou = regs.find((r) => r.tipo === 'fechamento')
  return <div className={'ptt-ev' + (passado ? ' passado' : '')}>
    <button type="button" className="ptt-linha" onClick={onAbrir} aria-expanded={aberto}>
      <div className="ptt-data"><b>{new Date(e.inicio).toLocaleDateString('pt-BR', { day: '2-digit' })}</b><small>{new Date(e.inicio).toLocaleDateString('pt-BR', { weekday: 'short', month: 'short' })}</small></div>
      <div style={{ flex: 1, minWidth: 200, textAlign: 'left' }}><b>{e.titulo}</b><small>{new Date(e.montagem) < new Date(e.inicio) ? `chegada ${h(e.montagem)} · ` : ''}{h(e.inicio)} às {h(e.fim)} · {e.servicos.join(', ') || 'serviços a confirmar'}</small></div>
      {fechou ? <span className="pill p-grn">🔒 fechado {h(fechou.quando)}</span> : regs.length ? <span className="pill p-blu">{regs.length} registro(s)</span> : null}
      <span className="sub" style={{ fontSize: 18 }}>{aberto ? '▴' : '▾'}</span>
    </button>
    {aberto && <div className="ptt-detalhe">
      <div className="ptt-rodape-ev"><span>Equipe Solaira: <b>{e.equipe.length ? e.equipe.join(', ') : 'a definir'}</b></span><span>Responsável: <b>{e.responsavel}</b></span></div>
      <div className="pt-rotulo" style={{ marginTop: 6 }}>Ficha do evento</div>
      <FichaVer ficha={ficha} />
      <div className="pt-rotulo" style={{ marginTop: 6 }}>Registro do dia</div>
      {!regs.length && <div className="sub">{passado ? 'Nenhum registro feito neste evento.' : 'Os registros aparecem aqui no dia: chegada da equipe, abertura, limpeza, ocorrências e fechamento.'}</div>}
      {regs.map((r) => <div key={r.id} className="ptt-reg">
        <span className="ptt-reg-h">{h(r.quando)}</span>
        <span>{REGISTRO[r.tipo]?.[0]} <b>{REGISTRO[r.tipo]?.[1]}</b>{r.quem ? ` · ${r.quem}` : ''}{r.texto ? <div className="sub">{r.texto}</div> : null}{r.tipo === 'ocorrencia' && r.para_teatro && <div className="sub">{r.resolvido_em ? `✓ resolvido por ${r.resolvido_por || 'teatro'}` : 'para o teatro resolver'}</div>}</span>
      </div>)}
    </div>}
  </div>
}

function cargaDoPedido(c) {
  const dias = {}
  ;(c?.dias || []).forEach((d) => { dias[d.dia] = { on: true, inicio: d.inicio || '', fim: d.fim || '' } })
  return { quantidade: c?.quantidade || 2, dias, salvo: !!c }
}

function PedidoModal({ clienteId, previa, onFechar, editar }) {
  const [p, setP] = useState(editar ? { evento: editar.evento, dias: (editar.dias || []).length ? editar.dias : [editar.dia], pagante: editar.pagante || 'FEVRE', pagante_nome: editar.pagante === 'FEVRE' ? '' : (editar.pagante_nome || ''), servicos: (editar.servicos || []).map((x) => (x.startsWith('Outros: ') ? 'Outros' : x)), outros: ((editar.servicos || []).find((x) => x.startsWith('Outros: ')) || '').replace('Outros: ', ''), dia_antes: editar.dia_antes || '', carga: cargaDoPedido(editar.carregadores), detalhes: editar.detalhes || '' } : { evento: '', dias: [''], pagante: 'FEVRE', pagante_nome: '', servicos: [], outros: '', dia_antes: '', carga: { quantidade: 2, dias: {} }, detalhes: '' })
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const alternar = (s) => setP({ ...p, servicos: p.servicos.includes(s) ? p.servicos.filter((x) => x !== s) : [...p.servicos, s] })
  const mudaDia = (i, v) => setP({ ...p, dias: p.dias.map((d, j) => (j === i ? v : d)) })
  // dias em que pode haver carregador: véspera (se liberada) + dias do evento
  const diasCarga = () => {
    const ds = [...new Set(p.dias.filter(Boolean))].sort()
    const out = ds.map((d) => ({ dia: d, rot: 'evento' }))
    if (ds.length && p.dia_antes === 'sim') { const v = new Date(ds[0] + 'T12:00:00'); v.setDate(v.getDate() - 1); out.unshift({ dia: v.toISOString().slice(0, 10), rot: 'véspera · montagem' }) }
    return out
  }
  const cargaDia = (dia) => p.carga.dias[dia] || { on: !p.carga.salvo, inicio: '', fim: '' }
  const mudaCarga = (dia, k, v) => setP({ ...p, carga: { ...p.carga, dias: { ...p.carga.dias, [dia]: { ...cargaDia(dia), [k]: v } } } })
  async function enviar(e) {
    e.preventDefault()
    if (previa) return setErro('Esta é a prévia. Quem envia de verdade é o teatro, pelo acesso dele.')
    const dias = [...new Set(p.dias.filter(Boolean))].sort()
    if (!dias.length) return setErro('Escolha o dia do evento.')
    if (!p.evento.trim()) return setErro('Escreva qual é o evento.')
    if (!p.servicos.length) return setErro('Marque do que o evento precisa.')
    if (p.servicos.includes('Outros') && !(p.outros || '').trim()) return setErro('Descreva o que é “Outros”.')
    const servicos = p.servicos.map((x) => (x === 'Outros' ? 'Outros: ' + p.outros.trim() : x))
    let carregadores = null
    if (p.servicos.includes('Carregador')) {
      const lista = diasCarga().filter((d) => cargaDia(d.dia).on).map((d) => ({ dia: d.dia, inicio: cargaDia(d.dia).inicio || null, fim: cargaDia(d.dia).fim || null }))
      if (!(Number(p.carga.quantidade) >= 1)) return setErro('Diga quantos carregadores.')
      if (!lista.length) return setErro('Marque em quais dias vão precisar de carregadores.')
      if (lista.some((d) => !d.inicio || !d.fim)) return setErro('Coloque o horário dos carregadores em cada dia marcado (ex.: 08:00 às 14:00).')
      carregadores = { quantidade: Number(p.carga.quantidade), dias: lista }
    }
    if (!p.dia_antes) return setErro('Responda se o teatro estará livre no dia anterior para a montagem.')
    if (p.pagante !== 'FEVRE' && !p.pagante_nome.trim()) return setErro('Informe o responsável pelo pagamento.')
    setEnviando(true)
    if (editar) {
      const r2 = await supabase.rpc('portal_alterar_pedido', { p_id: editar.id, p_evento: p.evento.trim(), p_dias: dias, p_servicos: servicos, p_pagante: p.pagante, p_pagante_nome: p.pagante === 'FEVRE' ? 'FEVRE' : p.pagante_nome.trim(), p_detalhes: p.detalhes, p_dia_antes: p.dia_antes, p_carregadores: carregadores })
      setEnviando(false)
      if (r2.error) return setErro(r2.error.message)
      return setOk(true)
    }
    const r = await supabase.from('pedidos_teatro').insert({ cliente_id: clienteId, evento: p.evento.trim(), dia: dias[0], dias, pagante: p.pagante, pagante_nome: p.pagante === 'FEVRE' ? 'FEVRE' : p.pagante_nome.trim(), servicos, dia_antes: p.dia_antes, carregadores, detalhes: p.detalhes.trim() || null, local: 'Teatro Municipal Maestro Franklin' })
    setEnviando(false)
    if (r.error) return setErro(r.error.message)
    setOk(true)
  }
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal pedido-simples" onClick={(e) => e.stopPropagation()} onSubmit={enviar} style={{ width: 'min(560px, 100%)' }}>
      {ok ? <>
        <h2>{editar ? '✓ Alteração enviada' : '✓ Pedido enviado'}</h2>
        {editar ? <div className="sub" style={{ fontSize: 15 }}>A Solaira Audiovisual foi avisada na hora do que mudou. Se surgir alguma dúvida, perguntamos por aqui, em “Seus pedidos”.</div> : <div className="sub" style={{ fontSize: 15 }}>Seu pedido aparece como <b>“Pedido enviado”</b> em “Seus pedidos”. Quando a equipe confirmar, muda para <b style={{ color: '#12B76A' }}>“Evento confirmado pela equipe Solaira Audiovisual”</b>. Se precisarmos de alguma informação, perguntamos por ali mesmo.</div>}
        <div className="acoes"><button type="button" className="btn" onClick={onFechar}>Fechar</button></div>
      </> : <>
        <h2>{editar ? 'Alterar pedido' : 'Contratar · Solaira Audiovisual'}</h2>
        <div className="pedido-passo"><span>1</span><b>Data oficial do evento</b></div>
        {p.dias.map((d, i) => <div key={i} style={{ display: 'flex', gap: 6 }}>
          <input type="date" aria-label={'Dia ' + (i + 1)} value={d} onChange={(e) => mudaDia(i, e.target.value)} style={{ flex: 1 }} />
          {d && <span className="sub" style={{ alignSelf: 'center', minWidth: 36 }}>{new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>}
          {p.dias.length > 1 && <button type="button" className="btn sec peq" aria-label="Tirar este dia" onClick={() => setP({ ...p, dias: p.dias.filter((_, j) => j !== i) })}>✕</button>}
        </div>)}
        {p.dias.length < 7 && <button type="button" className="btn sec peq" style={{ alignSelf: 'flex-start' }} disabled={!p.dias[p.dias.length - 1]} onClick={() => { const ult = new Date(p.dias[p.dias.length - 1] + 'T12:00:00'); ult.setDate(ult.getDate() + 1); setP({ ...p, dias: [...p.dias, ult.toISOString().slice(0, 10)] }) }}>+1 dia (dia seguinte)</button>}
        <span className="sub" style={{ fontSize: 12.5 }}>{p.dias.filter(Boolean).length > 1 ? `${p.dias.filter(Boolean).length} dias seguidos · ` : ''}Até 7 dias consecutivos{!p.dias[0] ? ' · escolha primeiro a data oficial' : ''}</span>

        <div className="pedido-passo"><span>2</span><b>Qual é o evento?</b></div>
        <input value={p.evento} onChange={(e) => setP({ ...p, evento: e.target.value })} placeholder="Ex.: Mostra de teatro do SESC" aria-label="Nome do evento" />

        <div className="pedido-passo"><span>3</span><b>Do que vai precisar?</b></div>
        <div className="pedido-opcoes">{SERVICOS_TEATRO.map((s) => <button type="button" key={s} className={'btn ' + (p.servicos.includes(s) ? '' : 'sec')} onClick={() => alternar(s)}>{p.servicos.includes(s) ? '✓ ' : ''}{s}</button>)}</div>
        {p.servicos.includes('Carregador') && <div className="carga-box">
          <label className="carga-qtd">Quantos carregadores?<input type="number" min="1" max="30" inputMode="numeric" value={p.carga.quantidade} onChange={(e) => setP({ ...p, carga: { ...p.carga, quantidade: e.target.value } })} /></label>
          {!diasCarga().length ? <div className="sub">Escolha a data oficial do evento (passo 1) para marcar os dias dos carregadores.</div> : <>
            <div className="sub">Em quais dias e horários?</div>
            {diasCarga().map((d) => { const c = cargaDia(d.dia); return <div key={d.dia} className={'carga-dia' + (c.on ? '' : ' off')}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 140px' }}><input type="checkbox" checked={c.on} onChange={(e) => mudaCarga(d.dia, 'on', e.target.checked)} style={{ width: 20, height: 20, minHeight: 0 }} /><span><b>{new Date(d.dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')}</b><small> {d.rot}</small></span></label>
              {c.on && <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="time" aria-label={'Início dos carregadores ' + d.dia} value={c.inicio} onChange={(e) => mudaCarga(d.dia, 'inicio', e.target.value)} /><span className="sub">às</span><input type="time" aria-label={'Fim dos carregadores ' + d.dia} value={c.fim} onChange={(e) => mudaCarga(d.dia, 'fim', e.target.value)} /></div>}
            </div> })}
          </>}
        </div>}
        {p.servicos.includes('Outros') && <input autoFocus value={p.outros || ''} onChange={(e) => setP({ ...p, outros: e.target.value })} placeholder="Descreva o que precisa (ex.: operador de canhão seguidor)" aria-label="Descreva outros" />}

        <div className="pedido-passo"><span>4</span><b>Quem será responsável pelo pagamento desta operação?</b></div>
        <div className="pedido-opcoes">{PAGANTES.map((x) => <button type="button" key={x} className={'btn ' + (p.pagante === x ? '' : 'sec')} onClick={() => setP({ ...p, pagante: x })}>{p.pagante === x ? '✓ ' : ''}{x}</button>)}</div>
        {p.pagante !== 'FEVRE' && <input value={p.pagante_nome} onChange={(e) => setP({ ...p, pagante_nome: e.target.value })} placeholder={p.pagante === 'Outra secretaria' ? 'Qual secretaria? Ex.: SMEL' : 'Qual empresa ou pessoa? Ex.: CSN, SESC'} aria-label="Responsável pelo pagamento" />}

        <div className="pedido-passo"><span>5</span><b>O teatro estará liberado no dia anterior para a montagem da iluminação?</b></div>
        <div className="pedido-opcoes">{Object.entries(DIA_ANTES).map(([k, n]) => <button type="button" key={k} className={'btn ' + (p.dia_antes === k ? '' : 'sec')} onClick={() => setP({ ...p, dia_antes: k })}>{p.dia_antes === k ? '✓ ' : ''}{n}</button>)}</div>

        <details className="pedido-mais"><summary>Quer deixar algum recado? (opcional)</summary>
          <textarea rows={3} value={p.detalhes} onChange={(e) => setP({ ...p, detalhes: e.target.value })} placeholder="Horário, contato do produtor… pode colar a mensagem que recebeu" aria-label="Recado" />
        </details>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn" disabled={enviando}>{enviando ? 'Enviando…' : editar ? 'Enviar alteração' : 'Enviar pedido'}</button></div>
      </>}
    </form>
  </div>
}

// Perguntas da Solaira e respostas do teatro sobre um pedido
export function ConversaPedido({ pedido, lado, previa }) {
  const { perfil } = useSessao()
  const msgs = useDados(() => supabase.from('pedido_mensagens').select('*').eq('pedido_id', pedido.id).order('criado_em'), ['pedido_mensagens'], [pedido.id]).dados || []
  const [txt, setTxt] = useState('')
  const [aberto, setAberto] = useState(false)
  const ultima = msgs[msgs.length - 1]
  const esperando = lado === 'teatro' && ultima?.da_solaira
  async function enviar() {
    if (!txt.trim() || previa) return
    await supabase.from('pedido_mensagens').insert({ pedido_id: pedido.id, texto: txt.trim(), da_solaira: lado === 'solaira', autor_nome: (perfil?.nome || '').split(' ')[0] })
    setTxt('')
  }
  if (!msgs.length && !aberto) return <button type="button" className="link-mini" onClick={() => setAberto(true)}>{lado === 'solaira' ? '💬 Perguntar ao teatro' : '💬 Falar com a Solaira sobre este pedido'}</button>
  return <div className={'conversa-pedido' + (esperando ? ' esperando' : '')}>
    {esperando && <b style={{ color: '#FDB022', fontSize: 13 }}>A Solaira tem uma pergunta para você</b>}
    {msgs.map((m) => <div key={m.id} className={'cp-msg ' + (m.da_solaira ? 'solaira' : 'teatro') + (m.tipo === 'alteracao' ? ' alteracao' : '')}><small>{m.da_solaira ? 'Solaira' : 'Teatro'}{m.autor_nome ? ' · ' + m.autor_nome : ''}</small>{m.texto}</div>)}
    <div style={{ display: 'flex', gap: 6 }}>
      <input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enviar() } }} placeholder={lado === 'solaira' ? 'Ex.: Qual o horário de montagem?' : 'Responder'} style={{ flex: 1 }} aria-label="Mensagem" />
      <button type="button" className="btn peq" onClick={enviar} disabled={previa}>Enviar</button>
    </div>
  </div>
}
