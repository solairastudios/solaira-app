import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'

export const TIPOS_SOLIC = ['Manutenção', 'Buscar equipamento', 'Levar equipamento', 'Visita técnica', 'Montagem antecipada', 'Outro']
const ST = { pendente: ['Aguardando o teatro', 'p-amb'], aprovada: ['✓ Liberado pelo teatro', 'p-grn'], recusada: ['Não liberado', 'p-red'], cancelada: ['Cancelada', 'p-gry'] }
const dataBR = (s) => s.split('-').reverse().slice(0, 2).join('/')
const quando = (s) => `${dataBR(s.dia)}${s.inicio ? ' · ' + s.inicio.slice(0, 5) : ''}${s.fim ? '–' + s.fim.slice(0, 5) : ''}`

function useSolicitacoes(clienteId) {
  return useDados(() => supabase.from('solicitacoes_teatro').select('*').eq('cliente_id', clienteId).order('dia', { ascending: false }), ['solicitacoes_teatro'], [clienteId]).dados || []
}

// Solaira pede acesso ao teatro (manutenção, buscar equipamento…)
export function SolicitarTeatro({ clienteId }) {
  const lista = useSolicitacoes(clienteId)
  const [s, setS] = useState({ tipo: 'Manutenção', dia: '', inicio: '', fim: '', descricao: '', quem: '' })
  const [msg, setMsg] = useState('')
  async function enviar(e) {
    e.preventDefault()
    if (!s.dia) return setMsg('Escolha o dia.')
    const r = await supabase.from('solicitacoes_teatro').insert({ cliente_id: clienteId, tipo: s.tipo, dia: s.dia, inicio: s.inicio || null, fim: s.fim || null, descricao: s.descricao.trim() || null, quem: s.quem.trim() || null })
    if (r.error) return setMsg(r.error.message)
    setS({ ...s, dia: '', inicio: '', fim: '', descricao: '', quem: '' }); setMsg('✓ Enviado. O teatro recebe o aviso e responde pelo portal.')
  }
  return <div style={{ display: 'grid', gap: 14 }}>
    <form className="card" onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ margin: 0 }}>Pedir acesso ao teatro</h2>
      <div className="sub">Para quando a Solaira precisa ir ao teatro fora de um evento. O teatro libera ou não pelo portal, e você recebe o aviso.</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{TIPOS_SOLIC.map((t) => <button type="button" key={t} className={'btn peq ' + (s.tipo === t ? '' : 'sec')} onClick={() => setS({ ...s, tipo: t })}>{s.tipo === t ? '✓ ' : ''}{t}</button>)}</div>
      <div className="form">
        <label className="campo">Dia<input type="date" value={s.dia} onChange={(e) => setS({ ...s, dia: e.target.value })} /></label>
        <label className="campo">Quem vai<input value={s.quem} onChange={(e) => setS({ ...s, quem: e.target.value })} placeholder="Ex.: Henrique e eletricista" /></label>
        <label className="campo">Das<input type="time" value={s.inicio} onChange={(e) => setS({ ...s, inicio: e.target.value })} /></label>
        <label className="campo">Até<input type="time" value={s.fim} onChange={(e) => setS({ ...s, fim: e.target.value })} /></label>
        <label className="campo" style={{ gridColumn: '1 / -1' }}>O que vamos fazer<input value={s.descricao} onChange={(e) => setS({ ...s, descricao: e.target.value })} placeholder="Ex.: trocar o cabo da vara 3 · buscar as 2 JBL que ficaram no palco" /></label>
      </div>
      {msg && <div className="sub">{msg}</div>}
      <button className="btn" style={{ alignSelf: 'flex-start' }}>Enviar ao teatro</button>
    </form>
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2 style={{ margin: 0 }}>Pedidos de acesso</h2>
      {!lista.length && <div className="sub">Nenhum ainda.</div>}
      {lista.map((x) => <div key={x.id} className="linha" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span style={{ flex: 1, minWidth: 200 }}><b>{x.tipo}</b> · {quando(x)}<div className="sub">{[x.descricao, x.quem && 'vai: ' + x.quem, x.resposta && 'teatro: ' + x.resposta].filter(Boolean).join(' · ')}</div></span>
        <span className={'pill ' + ST[x.status][1]}>{ST[x.status][0]}{x.respondido_por && x.status !== 'pendente' ? ' · ' + x.respondido_por.split(' ')[0] : ''}</span>
        {x.status === 'pendente' && <button className="btn sec peq" onClick={() => supabase.from('solicitacoes_teatro').update({ status: 'cancelada' }).eq('id', x.id)}>Cancelar</button>}
      </div>)}
    </section>
  </div>
}

// No portal: o teatro responde aos pedidos da Solaira
export function SolicitacoesParaTeatro({ clienteId, previa }) {
  const lista = useSolicitacoes(clienteId)
  const pend = lista.filter((x) => x.status === 'pendente')
  const feitas = lista.filter((x) => ['aprovada', 'recusada'].includes(x.status)).slice(0, 5)
  const [erro, setErro] = useState('')
  if (!lista.length) return null
  async function responder(x, ok) {
    if (previa) return setErro('Na prévia não dá para responder.')
    const r = ok ? '' : prompt('Por que não é possível? Se quiser, sugira outro dia ou horário:', '')
    if (!ok && r === null) return
    const res = await supabase.rpc('portal_responder_solicitacao', { p_id: x.id, p_aprovar: ok, p_resposta: r || '' })
    if (res.error) setErro(res.error.message)
  }
  return <section className={'ptt-solic' + (pend.length ? ' pendente' : '')}>
    <div className="pt-rotulo" style={{ color: pend.length ? '#F97066' : undefined }}>{pend.length ? `A Solaira Audiovisual pede acesso ao teatro · ${pend.length}` : 'Pedidos de acesso da Solaira'}</div>
    {pend.map((x) => <div key={x.id} className="ptt-ocor">
      <span style={{ flex: 1, minWidth: 220 }}><b>🔧 {x.tipo} · {quando(x)}</b><small>{[x.descricao, x.quem && 'Vai: ' + x.quem].filter(Boolean).join(' · ')}</small></span>
      <button className="btn peq confirmar-ev" disabled={previa} onClick={() => responder(x, true)}>✓ Liberar</button>
      <button className="btn sec peq" disabled={previa} onClick={() => responder(x, false)}>Não é possível</button>
    </div>)}
    {feitas.map((x) => <div key={x.id} className="sub" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><span style={{ flex: 1 }}>{x.tipo} · {quando(x)}{x.resposta ? ' · ' + x.resposta : ''}</span><span className={'pill ' + ST[x.status][1]}>{ST[x.status][0]}</span></div>)}
    {erro && <div className="sub">{erro}</div>}
  </section>
}
