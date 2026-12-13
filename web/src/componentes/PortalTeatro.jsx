import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { FichaVer } from './FichaTeatro'

export const SERVICOS_TEATRO = ['Iluminação', 'Sonorização', 'Projeção', 'Consultoria de áudio', 'Operador de luz', 'Operador de som', 'Filmagem', 'Fotografia', 'Transmissão ao vivo', 'Carregador', 'Eletricista']
export const REGISTRO = {
  chegada: ['🟢', 'Equipe Solaira chegou'], saida: ['⚪', 'Equipe Solaira saiu'], abertura: ['🔓', 'Teatro aberto'],
  fechamento: ['🔒', 'Teatro fechado e entregue'], limpeza: ['🧹', 'Limpeza conferida'], ocorrencia: ['⚠️', 'Ocorrência'], nota: ['📝', 'Anotação'],
}
const STATUS_PEDIDO = { recebido: ['Recebido', 'p-blu'], em_analise: ['Em análise', 'p-amb'], confirmado: ['Solaira confirmada', 'p-grn'], recusado: ['Não foi possível', 'p-red'] }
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
          <div className="ptt-cidade">Volta Redonda · Portal do Teatro com a Solaira</div>
          <p style={{ margin: 0, color: 'var(--muted2)', fontSize: 15, lineHeight: 1.5 }}>Os eventos em que a Solaira trabalha no Teatro Maestro Franklin: horários, equipe escalada e tudo o que aconteceu em cada um. Precisa da gente? Faça o pedido por aqui.</p>
        </div>
        <button className="btn ptt-pedir" onClick={() => setPedir(true)}>+ Fazer um pedido</button>
      </section>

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
        <div className="ptt-rodape-ev"><span>Equipe: <b>{destaque.equipe.length ? destaque.equipe.join(', ') : 'a definir'}</b></span><span>Responsável: <b>{destaque.responsavel}</b></span><span className="pill p-grn">Solaira confirmada</span></div>
      </section> : <section className="card vazio">Nenhum evento da Solaira agendado no teatro por enquanto.</section>}

      <section className="ptt-bloco">
        <div className="pt-rotulo">Próximos eventos · {proximos.length}</div>
        {proximos.map((e) => <EventoLinha key={e.id} e={e} ficha={fichas.find((f) => f.job_id === e.id)} regs={doEvento(e.id)} aberto={aberto === e.id} onAbrir={() => setAberto(aberto === e.id ? null : e.id)} />)}
        {!proximos.length && <div className="sub">Nada marcado daqui para frente.</div>}
      </section>

      {!!pedidos.length && <section className="ptt-bloco">
        <div className="pt-rotulo">Seus pedidos</div>
        {pedidos.map((p) => <div key={p.id} className="ptt-linha" style={{ cursor: 'default' }}>
          <div className="ptt-data"><b>{dataBR(p.dia)}</b><small>{p.inicio ? p.inicio.slice(0, 5) : ''}</small></div>
          <div style={{ flex: 1, minWidth: 200 }}><b>{p.evento}</b><small>{[p.cliente_final, (p.servicos || []).join(', ')].filter(Boolean).join(' · ')}</small>{p.resposta && <small style={{ color: 'var(--ink)' }}>Solaira: {p.resposta}</small>}</div>
          <span className={'pill ' + (STATUS_PEDIDO[p.status] || STATUS_PEDIDO.recebido)[1]}>{(STATUS_PEDIDO[p.status] || STATUS_PEDIDO.recebido)[0]}</span>
        </div>)}
      </section>}

      {!!passados.length && <section className="ptt-bloco">
        <div className="pt-rotulo">Eventos realizados</div>
        {passados.map((e) => <EventoLinha key={e.id} e={e} ficha={fichas.find((f) => f.job_id === e.id)} regs={doEvento(e.id)} aberto={aberto === e.id} onAbrir={() => setAberto(aberto === e.id ? null : e.id)} passado />)}
      </section>}

      {pedir && <PedidoModal clienteId={clienteId} previa={previa} onFechar={() => setPedir(false)} />}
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

function PedidoModal({ clienteId, previa, onFechar }) {
  const [p, setP] = useState({ evento: '', cliente_final: '', dia: '', inicio: '', fim: '', local: 'Teatro Municipal Maestro Franklin', servicos: [], detalhes: '' })
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const m = (k) => (e) => setP({ ...p, [k]: e.target.value })
  const alternar = (s) => setP({ ...p, servicos: p.servicos.includes(s) ? p.servicos.filter((x) => x !== s) : [...p.servicos, s] })
  async function enviar(e) {
    e.preventDefault()
    if (previa) return setErro('Esta é a prévia. Quem envia de verdade é o teatro, pelo acesso dele.')
    if (!p.evento.trim() || !p.dia) return setErro('Coloque o nome do evento e o dia.')
    if (!p.servicos.length && !p.detalhes.trim()) return setErro('Marque do que precisam ou escreva nos detalhes.')
    setEnviando(true)
    const r = await supabase.from('pedidos_teatro').insert({ cliente_id: clienteId, evento: p.evento.trim(), cliente_final: p.cliente_final || null, dia: p.dia, inicio: p.inicio || null, fim: p.fim || null, local: p.local || null, servicos: p.servicos, detalhes: p.detalhes || null })
    setEnviando(false)
    if (r.error) return setErro(r.error.message)
    setOk(true)
  }
  return <div className="modal-fundo" onClick={onFechar}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={enviar} style={{ width: 'min(620px, 100%)' }}>
      {ok ? <>
        <h2>✓ Pedido enviado</h2>
        <div className="sub" style={{ fontSize: 15 }}>A Solaira recebeu agora, com prioridade. Você acompanha a resposta em “Seus pedidos” e recebe um aviso quando confirmarmos.</div>
        <div className="acoes"><button type="button" className="btn" onClick={onFechar}>Fechar</button></div>
      </> : <>
        <h2>Fazer um pedido à Solaira</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Nome do evento<input autoFocus value={p.evento} onChange={m('evento')} placeholder="Ex.: Recital de fim de ano" /></label>
          <label className="campo">Cliente / produtor<input value={p.cliente_final} onChange={m('cliente_final')} placeholder="Ex.: SESC" /></label>
          <label className="campo">Dia<input type="date" value={p.dia} onChange={m('dia')} /></label>
          <label className="campo">Começa às<input type="time" value={p.inicio} onChange={m('inicio')} /></label>
          <label className="campo">Termina às<input type="time" value={p.fim} onChange={m('fim')} /></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Local<input value={p.local} onChange={m('local')} /></label>
          <div className="campo" style={{ gridColumn: '1 / -1' }}>Do que o evento precisa
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{SERVICOS_TEATRO.map((s) => <button type="button" key={s} className={'btn peq ' + (p.servicos.includes(s) ? '' : 'sec')} onClick={() => alternar(s)}>{p.servicos.includes(s) ? '✓ ' : ''}{s}</button>)}</div>
          </div>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Detalhes (pode colar a mensagem que vocês receberam)<textarea rows={4} value={p.detalhes} onChange={m('detalhes')} placeholder="Horário de montagem, contato do produtor, rider técnico, músicas…" /></label>
        </div>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Cancelar</button><button className="btn" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar pedido'}</button></div>
      </>}
    </form>
  </div>
}
