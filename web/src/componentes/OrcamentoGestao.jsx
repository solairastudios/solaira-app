import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora } from '../util'

export const MOTIVOS_PERDA = ['Preço', 'Data indisponível', 'Fechou com outra empresa', 'Cliente desistiu do projeto', 'Sem resposta do cliente', 'Demoramos para enviar o orçamento', 'Demoramos para responder o cliente', 'Prazo de entrega', 'Outro']
const diasDesde = (d) => Math.floor((Date.now() - new Date(d)) / 86400000)
const daquiA = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10) }

// Pedidos de ajuda e clientes para cutucar: alerta grande no dashboard da gestão
export function AlertaOrcamentos() {
  const { gestao } = useSessao()
  const hoje = new Date().toISOString().slice(0, 10)
  const lista = useDados(() => gestao
    ? supabase.from('orcamentos').select('id,numero,projeto,status,ajuda_status,ajuda_pedida_em,enviado_em,proximo_contato,ultimo_contato,clientes(nome),pediu:ajuda_pedida_por(nome)').or('ajuda_status.eq.pedida,status.eq.enviado')
    : Promise.resolve({ data: [] }), ['orcamentos'], [gestao]).dados || []
  const ajuda = lista.filter((o) => o.ajuda_status === 'pedida')
  const cutucar = lista.filter((o) => o.status === 'enviado' && o.ajuda_status !== 'pedida' && (o.proximo_contato ? o.proximo_contato <= hoje : diasDesde(o.ultimo_contato || o.enviado_em || Date.now()) >= 3))
  if (!ajuda.length && !cutucar.length) return null
  return (
    <>
      {!!ajuda.length && (
        <div className="alerta-orc">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="tag-orc">ORÇAMENTO PRECISA DA GESTÃO</span>
            <b>{ajuda.length === 1 ? 'Um orçamento está esperando o parecer de vocês' : `${ajuda.length} orçamentos esperando o parecer de vocês`}</b>
          </div>
          {ajuda.map((o) => (
            <div key={o.id} className="linha" style={{ borderColor: 'rgba(255,255,255,.15)', flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: 200 }}><b>{o.numero} · {o.clientes?.nome || 'sem cliente'}</b> — {o.projeto}<div style={{ fontSize: 12.5, opacity: .85 }}>pedido por {o.pediu?.nome?.split(' ')[0]} há {diasDesde(o.ajuda_pedida_em) ? diasDesde(o.ajuda_pedida_em) + ' dia(s)' : 'menos de um dia'}</div></span>
              <Link to={`/orcamentos?abrir=${o.id}`} className="btn peq" style={{ background: '#fff', color: '#2E1B6B' }}>Dar parecer</Link>
            </div>
          ))}
        </div>
      )}
      {!!cutucar.length && (
        <div className="alerta-orc" style={{ background: 'linear-gradient(120deg, #0B4A6F, #12324A)', borderColor: '#2E90FA' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="tag-orc">CUTUCAR O CLIENTE</span>
            <b>{cutucar.length === 1 ? 'Um orçamento enviado está sem resposta' : `${cutucar.length} orçamentos enviados sem resposta`} · vamos fazer virar!</b>
          </div>
          {cutucar.slice(0, 4).map((o) => <Cutucar key={o.id} o={o} />)}
          {cutucar.length > 4 && <Link to="/orcamentos" style={{ fontSize: 12.5, color: '#fff' }}>+{cutucar.length - 4} em Orçamentos</Link>}
        </div>
      )}
    </>
  )
}

// Ações rápidas do acompanhamento: falei com o cliente / fechou / não fechou
export function Cutucar({ o, escuro = true }) {
  const [modo, setModo] = useState(null)
  const [texto, setTexto] = useState('')
  const [motivo, setMotivo] = useState(MOTIVOS_PERDA[0])
  const [dias, setDias] = useState(3)
  async function registrar() {
    if (modo === 'contato') {
      await supabase.from('orcamento_notas').insert({ orcamento_id: o.id, tipo: 'acompanhamento', texto: texto || 'Falei com o cliente.' })
      await supabase.from('orcamentos').update({ ultimo_contato: new Date().toISOString(), proximo_contato: daquiA(dias) }).eq('id', o.id)
    } else if (modo === 'perdido') {
      await supabase.from('orcamento_notas').insert({ orcamento_id: o.id, tipo: 'perda', texto: `Não fechou · ${motivo}${texto ? ' · ' + texto : ''}` })
      await supabase.from('orcamentos').update({ status: 'recusado', motivo_perda: motivo }).eq('id', o.id)
    }
    setModo(null); setTexto('')
  }
  const dEnvio = o.enviado_em ? diasDesde(o.enviado_em) : null
  return (
    <div className="linha" style={{ borderColor: escuro ? 'rgba(255,255,255,.15)' : undefined, flexWrap: 'wrap' }}>
      <span style={{ flex: 1, minWidth: 200 }}><b>{o.numero} · {o.clientes?.nome || 'sem cliente'}</b> — {o.projeto}
        <div style={{ fontSize: 12.5, opacity: .85 }}>{dEnvio !== null ? `enviado há ${dEnvio} dia(s)` : 'enviado'}{o.ultimo_contato ? ` · último contato ${dataCurta(o.ultimo_contato)}` : ' · ninguém cutucou ainda'}</div></span>
      {!modo && <span style={{ display: 'flex', gap: 6 }}>
        <button className="btn peq" style={escuro ? { background: '#fff', color: '#0B4A6F' } : undefined} onClick={() => setModo('contato')}>Falei com o cliente</button>
        <Link to={`/orcamentos?abrir=${o.id}`} className="btn sec peq">Fechou?</Link>
        <button className="btn sec peq" onClick={() => setModo('perdido')}>Não fechou</button>
      </span>}
      {modo && (
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', width: '100%', marginTop: 6 }}>
          {modo === 'perdido' && <select value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-label="Motivo" className="delegar">{MOTIVOS_PERDA.map((m) => <option key={m}>{m}</option>)}</select>}
          <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={modo === 'contato' ? 'O que o cliente disse?' : 'Detalhe (opcional)'} style={{ flex: 1, minWidth: 180, border: '1px solid var(--line)', borderRadius: 8, padding: 8, background: 'var(--soft)', color: 'var(--ink)' }} />
          {modo === 'contato' && <select value={dias} onChange={(e) => setDias(Number(e.target.value))} aria-label="Lembrar de novo em" className="delegar"><option value={2}>lembrar em 2 dias</option><option value={3}>em 3 dias</option><option value={5}>em 5 dias</option><option value={7}>em 1 semana</option></select>}
          <button className="btn sec peq" onClick={() => setModo(null)}>Voltar</button>
          <button className="btn peq" onClick={registrar}>Registrar</button>
        </span>
      )}
    </div>
  )
}

const ROTULO = { nota: 'Nota', pedido: 'Pedido de ajuda', parecer: 'Parecer da gestão', autorizado: 'Autorizado', acompanhamento: 'Contato com o cliente', perda: 'Não fechou' }

// Dentro do orçamento: conversa interna (o cliente nunca vê) + pedir ajuda / autorizar
export function ConversaInterna({ orc, garantirId }) {
  const { perfil } = useSessao()
  const [id, setId] = useState(orc.id)
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState(orc.ajuda_status || null)
  const notas = useDados(() => id ? supabase.from('orcamento_notas').select('*, quem:autor(nome)').eq('orcamento_id', id).order('criado_em') : Promise.resolve({ data: [] }), ['orcamento_notas'], [id]).dados || []

  async function enviar(tipo) {
    const oid = id || await garantirId()
    if (!oid) return
    setId(oid)
    const t = texto.trim() || { pedido: 'Preciso de ajuda com este orçamento.', autorizado: 'Autorizado, pode enviar.' }[tipo] || ''
    if (!t) return
    await supabase.from('orcamento_notas').insert({ orcamento_id: oid, tipo, texto: t })
    if (tipo === 'pedido') { await supabase.from('orcamentos').update({ ajuda_status: 'pedida', ajuda_pedida_por: perfil.id, ajuda_pedida_em: new Date().toISOString() }).eq('id', oid); setEstado('pedida') }
    if (tipo === 'autorizado') { await supabase.from('orcamentos').update({ ajuda_status: 'autorizado', autorizado_por: perfil.id, autorizado_em: new Date().toISOString() }).eq('id', oid); setEstado('autorizado') }
    setTexto('')
  }
  const pedidoMeu = orc.ajuda_pedida_por === perfil.id

  return (
    <div className="conversa">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <b>Conversa interna</b><span className="sub">só a gestão vê · nunca vai para o cliente</span>
      </div>
      {estado === 'pedida' && <div className="pill p-amb" style={{ whiteSpace: 'normal', padding: '8px 10px' }}>Aguardando o parecer da gestão. Vocês três estão vendo o alerta no dashboard.</div>}
      {estado === 'autorizado' && <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '8px 10px' }}>Autorizado pela gestão · pode enviar ao cliente.</div>}
      {notas.map((n) => (
        <div key={n.id} className={'nota nota-' + n.tipo}>
          <div className="sub"><b style={{ color: 'var(--ink)' }}>{n.quem?.nome?.split(' ')[0] || '—'}</b> · {ROTULO[n.tipo] || n.tipo} · {dataCurta(n.criado_em)} {hora(n.criado_em)}</div>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{n.texto}</div>
        </div>
      ))}
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} placeholder={estado === 'pedida' && !pedidoMeu ? 'Seu parecer: valor sugerido, agenda, deslocamento, o que dá para fazer…' : 'Cole aqui o que o cliente pediu no WhatsApp, sua dúvida, o valor que você pensou…'} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button type="button" className="btn sec peq" onClick={() => enviar(estado === 'pedida' ? 'parecer' : 'nota')} disabled={!texto.trim()}>{estado === 'pedida' ? 'Responder' : 'Anotar'}</button>
        {estado !== 'pedida' && <button type="button" className="btn peq" style={{ background: '#7C5CFF', color: '#fff' }} onClick={() => enviar('pedido')}>Pedir ajuda à gestão</button>}
        {estado === 'pedida' && <button type="button" className="btn peq" style={{ background: '#12B76A', color: '#04210F' }} onClick={() => enviar('autorizado')}>✓ Autorizar envio</button>}
      </div>
    </div>
  )
}
