import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useSessao } from '../sessao'
import { useDados } from '../dados'
import { iniciais } from '../util'
import { useOnline, ondeOnline } from './Online'
import Icone from './Icone'
import { abrirChat, usaChat, EVENTO_CHAT as EVENTO, PAPEIS_CHAT } from '../chatEvento'

// Chat interno: conversas individuais, só texto e links, só entre a equipe.
export { abrirChat }

function useMensagens() {
  const { perfilReal: perfil } = useSessao()
  const ativo = usaChat(perfil)
  const { dados, recarregar } = useDados(
    () => ativo ? supabase.from('mensagens').select('*').order('criada_em', { ascending: false }).limit(800) : Promise.resolve({ data: [] }),
    ['mensagens'], [perfil?.id, ativo])
  return { mensagens: [...(dados || [])].reverse(), recarregar, eu: perfil?.id, ativo }
}

// Botão com o número de mensagens não lidas
export function BotaoChat() {
  const { mensagens, eu, ativo } = useMensagens()
  if (!ativo) return null
  const n = mensagens.filter((m) => m.para === eu && !m.lida_em).length
  return (
    <button type="button" className="btn sec peq chat-botao" onClick={() => abrirChat()} aria-label={n ? `Chat, ${n} mensagens não lidas` : 'Chat'} title="Chat da equipe">
      <Icone nome="balao" tam={17} />{n > 0 && <span className="chat-n">{n > 99 ? '99+' : n}</span>}
    </button>
  )
}

function Texto({ texto }) {
  const partes = texto.split(/(https?:\/\/[^\s<]+)/g)
  return <>{partes.map((p, i) => /^https?:\/\//.test(p)
    ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a>
    : <span key={i}>{p}</span>)}</>
}

const horaMsg = (iso) => {
  const d = new Date(iso), hoje = new Date()
  const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === hoje.toDateString()) return h
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + h
}

export default function ChatPainel() {
  const { mensagens, recarregar, eu, ativo } = useMensagens()
  const online = useOnline()
  const pessoas = useDados(() => ativo ? supabase.from('perfis').select('id,nome,cor,papel').in('papel', PAPEIS_CHAT).eq('ativo', true).order('nome') : Promise.resolve({ data: [] }), ['perfis'], [ativo]).dados || []
  const [aberto, setAberto] = useState(false)
  const [com, setCom] = useState(null)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const fim = useRef(null)

  useEffect(() => {
    const f = (e) => { setAberto(true); setCom(e.detail || null) }
    window.addEventListener(EVENTO, f)
    return () => window.removeEventListener(EVENTO, f)
  }, [])
  useEffect(() => {
    if (!aberto) return
    const t = setInterval(recarregar, 15000) // reserva, caso o tempo real falhe
    const esc = (e) => { if (e.key === 'Escape') setAberto(false) }
    window.addEventListener('keydown', esc)
    return () => { clearInterval(t); window.removeEventListener('keydown', esc) }
  }, [aberto])

  const dela = (id) => mensagens.filter((m) => (m.de === id && m.para === eu) || (m.de === eu && m.para === id))
  const naoLidas = (id) => mensagens.filter((m) => m.de === id && m.para === eu && !m.lida_em).length
  const conversa = com ? dela(com) : []
  const pendentes = com ? naoLidas(com) : 0

  useEffect(() => { if (aberto && com && pendentes) supabase.rpc('marcar_lidas', { p_de: com }).then(recarregar) }, [aberto, com, pendentes])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [conversa.length, com, aberto])

  if (!ativo || !aberto) return null
  const outro = pessoas.find((p) => p.id === com)
  const lista = pessoas.filter((p) => p.id !== eu)
    .map((p) => ({ ...p, ult: dela(p.id).at(-1), n: naoLidas(p.id) }))
    .sort((a, b) => (b.n > 0) - (a.n > 0) || (new Date(b.ult?.criada_em || 0) - new Date(a.ult?.criada_em || 0)) || (!!online[b.id] - !!online[a.id]) || a.nome.localeCompare(b.nome))

  async function enviar(e) {
    e?.preventDefault()
    const t = texto.trim()
    if (!t || !com) return
    setErro('')
    const { error } = await supabase.from('mensagens').insert({ para: com, texto: t.slice(0, 2000) })
    if (error) return setErro('Não foi possível enviar: ' + error.message)
    setTexto(''); recarregar()
  }
  const avatar = (p, t = 34) => <span className="av" style={{ width: t, height: t, fontSize: t > 30 ? 12 : 11, background: p.cor || '#9AA3AF', opacity: online[p.id] ? 1 : .55 }}>{iniciais(p.nome)}</span>

  return (
    <div className="chat-fundo" onClick={() => setAberto(false)}>
      <aside className="chat" role="dialog" aria-label="Chat da equipe" onClick={(e) => e.stopPropagation()}>
        {!outro ? (
          <>
            <header className="chat-cab"><b>Chat da equipe</b><button type="button" className="btn sec peq" onClick={() => setAberto(false)}>Fechar</button></header>
            <div className="chat-lista">
              {lista.map((p) => (
                <button type="button" key={p.id} className="chat-pessoa" onClick={() => setCom(p.id)}>
                  {avatar(p)}
                  <span className="chat-pessoa-txt">
                    <b>{p.nome}</b><i className={'ponto ' + (online[p.id] ? 'on' : '')} style={{ marginLeft: 6 }} />
                    <span className="sub">{p.ult ? (p.ult.de === eu ? 'Você: ' : '') + p.ult.texto : (online[p.id] ? 'online ' + ondeOnline(online[p.id]) : 'offline')}</span>
                  </span>
                  {p.n > 0 && <span className="chat-n">{p.n}</span>}
                </button>
              ))}
              {!lista.length && <div className="vazio">Não há outras pessoas na equipe.</div>}
            </div>
          </>
        ) : (
          <>
            <header className="chat-cab">
              <button type="button" className="btn sec peq" onClick={() => setCom(null)} aria-label="Voltar para a lista">‹</button>
              {avatar(outro, 30)}
              <span style={{ flex: 1, minWidth: 0 }}><b>{outro.nome}</b><span className="sub" style={{ display: 'block' }}>{online[outro.id] ? 'online ' + ondeOnline(online[outro.id]) : 'offline · vê a mensagem quando entrar'}</span></span>
              <button type="button" className="btn sec peq" onClick={() => setAberto(false)}>Fechar</button>
            </header>
            <div className="chat-msgs">
              {!conversa.length && <div className="vazio">Nenhuma mensagem ainda. Escreva a primeira.</div>}
              {conversa.map((m, i) => {
                const meu = m.de === eu
                const novoDia = i === 0 || new Date(conversa[i - 1].criada_em).toDateString() !== new Date(m.criada_em).toDateString()
                return (
                  <div key={m.id}>
                    {novoDia && <div className="chat-dia">{new Date(m.criada_em).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</div>}
                    <div className={'chat-bolha ' + (meu ? 'meu' : 'dele')}><Texto texto={m.texto} /><small>{horaMsg(m.criada_em)}{meu && m.lida_em ? ' · lida' : ''}</small></div>
                  </div>
                )
              })}
              <div ref={fim} />
            </div>
            {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', margin: '0 12px' }}>{erro}</div>}
            <form className="chat-envio" onSubmit={enviar}>
              <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} maxLength={2000} placeholder="Escreva uma mensagem" aria-label="Mensagem"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }} />
              <button type="submit" className="btn" disabled={!texto.trim()} aria-label="Enviar"><Icone nome="enviar" tam={17} /></button>
            </form>
          </>
        )}
      </aside>
    </div>
  )
}
