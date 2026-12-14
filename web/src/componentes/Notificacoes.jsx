import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../supabase'
import { useSessao } from '../sessao'
import Icone from './Icone'

export const TIPOS_AVISO = {
  escalado: 'Quando me escalarem em um evento',
  tarefa: 'Quando me passarem uma tarefa',
  urgente: 'Demandas urgentes para todos',
  prazo: 'Prazo de tarefa em menos de 1 hora',
  vespera: 'Lembrete na véspera dos meus eventos (18h)',
  aprovacao: 'Pré-reservas para aprovar',
  orcamento: 'Novos pedidos de orçamento',
  cliente: 'Clientes comentando ou aprovando no portal',
  recado: 'Recados da direção',
  portal: 'Materiais para eu aprovar',
  fornecedor: 'Fornecedores para escalar em um evento',
  acesso: 'Pessoa nova pedindo acesso ao app',
}
function tiposDoPapel(papel) {
  if (papel === 'parceiro') return ['recado']
  if (papel === 'cliente') return ['portal']
  const base = ['escalado', 'tarefa', 'urgente', 'prazo', 'vespera']
  const gest = [...base, 'aprovacao', 'orcamento', 'cliente', 'fornecedor']
  return papel === 'admin' ? [...gest, 'acesso'] : papel === 'financeiro' ? gest : base
}

const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const instalado = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
const suporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
function chaveBytes(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)))
}
const nomeAparelho = () => (/android/i.test(navigator.userAgent) ? 'Android' : ehIphone() ? 'iPhone' : /mobile/i.test(navigator.userAgent) ? 'Celular' : 'Computador')

// Estado das notificações neste aparelho
export function useNotificacoes() {
  const { perfilReal } = useSessao()
  const [estado, setEstado] = useState('carregando')
  async function verificar() {
    if (!suporta()) { setEstado(ehIphone() && !instalado() ? 'iphone-instalar' : 'sem-suporte'); return }
    if (Notification.permission === 'denied') { setEstado('negado'); return }
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    setEstado(sub && Notification.permission === 'granted' ? 'ligado' : 'desligado')
  }
  useEffect(() => { verificar() }, [perfilReal?.id])
  async function ativar() {
    if (!suporta()) return verificar()
    const perm = await Notification.requestPermission()
    if (perm !== 'granted') return verificar()
    const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js'))
    await navigator.serviceWorker.ready
    const { data: chave, error } = await supabase.rpc('push_chave_publica')
    if (error || !chave) throw new Error('Não deu para pegar a chave de envio. Tente de novo em instantes.')
    let sub = await reg.pushManager.getSubscription()
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes(chave) })
    const j = sub.toJSON()
    const r = await supabase.from('push_inscricoes').upsert({ perfil_id: perfilReal.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, aparelho: nomeAparelho() }, { onConflict: 'endpoint' })
    if (r.error) throw new Error(r.error.message)
    await verificar()
  }
  async function desativar() {
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) { await supabase.from('push_inscricoes').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe() }
    await verificar()
  }
  return { estado, ativar, desativar }
}

// Sininho + janela de configuração
export function BotaoAvisos() {
  const [aberto, setAberto] = useState(false)
  const { estado } = useNotificacoes()
  return <>
    <button className="tema-botao" onClick={() => setAberto(true)} aria-label="Notificações" title="Notificações" style={{ position: 'relative' }}><Icone nome="sino" />
      {estado === 'desligado' && <i className="ponto-aviso" />}
    </button>
    {aberto && <JanelaAvisos onFechar={() => setAberto(false)} />}
  </>
}

export function JanelaAvisos({ onFechar }) {
  const { perfilReal } = useSessao()
  const { estado, ativar, desativar } = useNotificacoes()
  const [desligados, setDesligados] = useState([])
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const tipos = tiposDoPapel(perfilReal?.papel)
  useEffect(() => { supabase.from('notif_prefs').select('desligados').maybeSingle().then(({ data }) => setDesligados(data?.desligados || [])) }, [])
  async function alternar(t) {
    const novo = desligados.includes(t) ? desligados.filter((x) => x !== t) : [...desligados, t]
    setDesligados(novo)
    await supabase.from('notif_prefs').upsert({ perfil_id: perfilReal.id, desligados: novo })
  }
  async function ligar() {
    setMsg(''); setOcupado(true)
    try { await ativar(); setMsg('✓ Ativadas neste aparelho.') } catch (e) { setMsg(String(e.message || e)) }
    setOcupado(false)
  }
  async function testar() {
    setMsg('')
    const r = await supabase.rpc('notificar_teste')
    setMsg(r.error ? 'O teste ainda não está disponível. Tente de novo mais tarde.' : 'Teste enviado. Deve chegar em alguns segundos.')
  }
  return createPortal(
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" style={{ width: 'min(520px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <h2>Notificações</h2>
        {estado === 'ligado' && <div className="pill p-grn" style={{ alignSelf: 'flex-start' }}>Ativadas neste aparelho</div>}
        {estado === 'desligado' && <>
          <div className="sub">Receba os avisos no celular ou no computador, mesmo com o app fechado.</div>
          <button className="btn" disabled={ocupado} onClick={ligar}>{ocupado ? 'Ativando…' : 'Ativar notificações neste aparelho'}</button>
        </>}
        {estado === 'iphone-instalar' && <div className="aviso-taxa" style={{ marginTop: 0 }}>
          <b>No iPhone, primeiro instale o app na tela de início:</b><br />1. Abra este site no <b>Safari</b>.<br />2. Toque em <b>Compartilhar</b> (o quadrado com a seta).<br />3. Escolha <b>“Adicionar à Tela de Início”</b>.<br />4. Abra o Solaira pelo ícone novo e volte aqui no .
        </div>}
        {estado === 'negado' && <div className="aviso-taxa" style={{ marginTop: 0 }}>As notificações estão bloqueadas para este site. Libere nas configurações do navegador (ícone de cadeado ao lado do endereço → Notificações → Permitir) e volte aqui.</div>}
        {estado === 'sem-suporte' && <div className="sub">Este navegador não aceita notificações. No computador, use Chrome ou Edge.</div>}
        <div className="campo">Quero ser avisado
          {tipos.map((t) => (
            <label key={t} className="tr-check-edit" style={{ fontWeight: 500 }}>
              <input type="checkbox" checked={!desligados.includes(t)} onChange={() => alternar(t)} /> <span>{TIPOS_AVISO[t]}</span>
            </label>
          ))}
        </div>
        {msg && <div className="sub">{msg}</div>}
        <div className="acoes">
          {estado === 'ligado' && <button className="btn sec" onClick={desativar}>Desativar neste aparelho</button>}
          {estado === 'ligado' && <button className="btn sec" onClick={testar}>Enviar teste</button>}
          <button className="btn" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// Som curto (dois toques) feito no próprio navegador
function tocarSom() {
  try {
    const C = window.AudioContext || window.webkitAudioContext
    const ctx = new C()
    ;[[880, 0], [1320, 0.14]].forEach(([f, t]) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = 'sine'; o.frequency.value = f
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.35)
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.4)
    })
    setTimeout(() => ctx.close(), 1000)
  } catch { /* sem som neste navegador */ }
}

// Aviso na tela + som quando chega uma notificação com o app aberto
export function AvisosAoVivo() {
  const { perfilReal } = useSessao()
  const [lista, setLista] = useState([])
  const timers = useRef({})
  useEffect(() => {
    if (!perfilReal?.id) return
    const canal = supabase.channel('avisos-' + perfilReal.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificacoes', filter: `perfil_id=eq.${perfilReal.id}` }, ({ new: n }) => {
        tocarSom()
        setLista((l) => [n, ...l].slice(0, 3))
        timers.current[n.id] = setTimeout(() => setLista((l) => l.filter((x) => x.id !== n.id)), 8000)
      })
      .subscribe()
    return () => { supabase.removeChannel(canal); Object.values(timers.current).forEach(clearTimeout) }
  }, [perfilReal?.id])
  if (!lista.length) return null
  return (
    <div className="avisos-vivo">
      {lista.map((n) => (
        <a key={n.id} className="aviso-vivo" href={n.url || '/'} onClick={() => setLista((l) => l.filter((x) => x.id !== n.id))}>
          <b>{n.titulo}</b>{n.corpo && <span>{n.corpo}</span>}
        </a>
      ))}
    </div>
  )
}

// Convite discreto no dashboard para ativar
export function ConviteAvisos() {
  const { estado } = useNotificacoes()
  const [fechado, setFechado] = useState(() => { try { return localStorage.getItem('convite-avisos') === 'x' } catch { return false } })
  const [aberto, setAberto] = useState(false)
  if (fechado || !['desligado', 'iphone-instalar'].includes(estado)) return null
  return <>
    <div className="convite-avisos">
      <span>Ative as notificações para saber na hora quando for escalado ou receber uma tarefa.</span>
      <button className="btn peq" onClick={() => setAberto(true)}>Ativar</button>
      <button className="btn sec peq" onClick={() => { setFechado(true); try { localStorage.setItem('convite-avisos', 'x') } catch { /* ok */ } }}>Agora não</button>
    </div>
    {aberto && <JanelaAvisos onFechar={() => setAberto(false)} />}
  </>
}
