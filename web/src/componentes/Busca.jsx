import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import TarefaModal from './TarefaModal'
import { Lupa } from './Icones'

const ICONE = { evento: '📅', arquivo: '💾', 'cartão': '🗂', tarefa: '✅', equipamento: '🎛', cliente: '👤', 'orçamento': '💰', 'atualização': '💬' }
const ROTA = { evento: '/agendamentos', arquivo: '/backups', 'cartão': '/backups', equipamento: '/equipamentos', cliente: '/clientes' }
const EXEMPLOS = ['onde está o backup das fotos', 'que horas é a montagem', 'cartão 004', 'JBL', 'Carlitos', 'Rosana']

const Reconhecimento = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

// Botão da lupa + janela de busca (também abre com Ctrl+K ou "/")
export default function Busca({ flutuante }) {
  const [aberta, setAberta] = useState(false)
  useEffect(() => {
    const tecla = (e) => {
      const digitando = /input|textarea|select/i.test(document.activeElement?.tagName || '')
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !digitando)) { e.preventDefault(); setAberta(true) }
    }
    if (!flutuante) window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [flutuante])
  return <>
    {flutuante
      ? <button className="busca-flutuante" onClick={() => setAberta(true)} aria-label="Buscar no sistema" title="Buscar no sistema"><Lupa tamanho={24} /></button>
      : <button className="atalho" onClick={() => setAberta(true)} aria-label="Buscar no sistema" title="Buscar no sistema (Ctrl K)"><Lupa /></button>}
    {aberta && createPortal(<JanelaBusca onFechar={() => setAberta(false)} />, document.body)}
  </>
}

function JanelaBusca({ onFechar }) {
  const [termo, setTermo] = useState('')
  const [res, setRes] = useState(null)
  const [carregando, setCarregando] = useState(false)
  const [ouvindo, setOuvindo] = useState(false)
  const [tarefa, setTarefa] = useState(null)
  const rec = useRef(null)
  const ir = useNavigate()

  useEffect(() => {
    const t = termo.trim()
    if (t.length < 2) { setRes(null); return }
    setCarregando(true)
    const x = setTimeout(async () => {
      const { data } = await supabase.rpc('buscar', { termo: t })
      setRes(data || []); setCarregando(false)
    }, 280)
    return () => clearTimeout(x)
  }, [termo])
  useEffect(() => () => rec.current?.abort?.(), [])

  function falar() {
    if (!Reconhecimento) return
    if (ouvindo) { rec.current?.stop(); return }
    const r = new Reconhecimento()
    r.lang = 'pt-BR'; r.interimResults = true; r.maxAlternatives = 1
    r.onresult = (e) => setTermo(Array.from(e.results).map((x) => x[0].transcript).join(' '))
    r.onend = () => setOuvindo(false)
    r.onerror = () => setOuvindo(false)
    rec.current = r; setOuvindo(true); r.start()
  }

  function abrir(item) {
    if (item.tipo === 'tarefa' || item.tipo === 'atualização') { setTarefa(item.id); return }
    if (item.tipo === 'orçamento') { onFechar(); ir(`/orcamentos?abrir=${item.id}`); return }
    onFechar(); ir(ROTA[item.tipo] || '/')
  }

  const grupos = (res || []).slice(1).reduce((g, r) => { (g[r.tipo] ||= []).push(r); return g }, {})
  const melhor = res?.[0]

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal busca-janela" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Buscar no sistema">
        <div className="busca-campo">
          <span aria-hidden="true">🔍</span>
          <input autoFocus value={termo} onChange={(e) => setTermo(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && onFechar()} placeholder="Pergunte ou digite: onde está o backup das fotos?" aria-label="O que você procura" />
          {Reconhecimento && <button type="button" className={'busca-mic' + (ouvindo ? ' on' : '')} onClick={falar} aria-label={ouvindo ? 'Parar de ouvir' : 'Falar a busca'}>{ouvindo ? '■' : '🎤'}</button>}
          <button type="button" className="btn sec peq" onClick={onFechar} aria-label="Fechar">✕</button>
        </div>
        {ouvindo && <div className="sub" style={{ textAlign: 'center' }}>Ouvindo… pode falar.</div>}

        {!res && !carregando && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="sub">Busca em eventos, arquivos e backups, cartões, tarefas, equipamentos, clientes e orçamentos.{Reconhecimento ? ' Toque no 🎤 para falar.' : ''}</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{EXEMPLOS.map((x) => <button key={x} className="btn sec peq" onClick={() => setTermo(x)}>{x}</button>)}</div>
          </div>
        )}
        {carregando && <div className="sub">Procurando…</div>}
        {res && !carregando && !res.length && <div className="vazio">Não achei nada com isso. Tente outra palavra, como o nome do cliente, do evento ou o número do cartão.</div>}

        {melhor && !carregando && (
          <button type="button" className="busca-destaque" onClick={() => abrir(melhor)}>
            <span className="sub">{ICONE[melhor.tipo]} Melhor resultado · {melhor.tipo}</span>
            <b>{melhor.titulo}</b>
            {melhor.detalhe && <span>{melhor.detalhe}</span>}
          </button>
        )}
        {!carregando && Object.entries(grupos).map(([tp, itens]) => (
          <div key={tp}>
            <div className="rotulo" style={{ fontSize: 11, margin: '6px 0 2px' }}>{ICONE[tp]} {tp.toUpperCase()}{itens.length > 1 ? 'S' : ''}</div>
            {itens.slice(0, 6).map((r, k) => (
              <button type="button" key={tp + r.id + k} className="busca-item" onClick={() => abrir(r)}>
                <b>{r.titulo}</b>{r.detalhe && <span className="sub">{r.detalhe}</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
      {tarefa && <TarefaModal id={tarefa} onFechar={() => setTarefa(null)} />}
    </div>
  )
}
