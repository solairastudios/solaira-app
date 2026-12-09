import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora } from '../util'

const Reconhecimento = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
const sa = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const NUM = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20 }
// "cartão zero zero nove" / "cartão nove" / "cartão 009" → "009"
function numeroApos(txt, palavra) {
  const m = new RegExp(palavra + '\\s+(?:de\\s+memoria\\s+)?(?:numero\\s+|n\\s*o?\\s*|nº\\s*)?((?:\\d+|' + Object.keys(NUM).join('|') + ')(?:\\s+(?:\\d+|' + Object.keys(NUM).join('|') + '))*)').exec(txt)
  if (!m) return null
  const partes = m[1].split(/\s+/).map((p) => (/^\d+$/.test(p) ? p : String(NUM[p] ?? ''))).filter(Boolean)
  const n = partes.join('')
  return n ? n.padStart(3, '0').slice(-3) : null
}
const PROBLEMA = /(deu problema|com problema|problema|parou|quebrou|nao (esta )?funciona|nao liga|defeito|falhou|travou|caiu|queimou)/
const FALTA = /(pouco|acabando|acabou|falta|faltando|sem) (de )?(liquido|fluido|bateria|baterias|pilha|pilhas|fita|gaffer|cabo|cabos|cartao|espaco)/

// Entende a fala e devolve as ações
export function entender(texto, equips) {
  const t = sa(texto)
  const acoes = []
  const cartao = numeroApos(t, 'cartao')
  if (cartao) {
    const semCartao = t.replace(/cartao[^,.;]*/g, '')
    const mm = /\b([a-z]{1,3})\s?(\d{1,5}[a-z]{0,2})\b/.exec(semCartao)
    const modelo = mm ? (mm[1] + mm[2]).toUpperCase() : null
    const nCam = numeroApos(t, 'camera') || (mm ? numeroApos(semCartao.slice(mm.index), mm[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : null)
    const lente = /lente\s+([^,.;]+?)(?=\s+(e|com|usando|no|na)\b|[,.;]|$)/.exec(t)?.[1]
    const camera = [modelo ? (/^A\d/.test(modelo) ? 'Sony ' + modelo : modelo) : 'Câmera', nCam ? 'nº ' + Number(nCam) : null, lente ? 'lente ' + lente : null].filter(Boolean).join(' · ')
    acoes.push({ tipo: 'cartao', numero: cartao, camera })
  }
  const frases = texto.split(/[.;!?]|\s+e\s+(?=(?:a|o|as|os)\s)/i).map((x) => x.trim()).filter(Boolean)
  for (const f of frases) {
    const fs = sa(f)
    if (FALTA.test(fs)) acoes.push({ tipo: 'repor', texto: f })
    else if (PROBLEMA.test(fs)) {
      const eq = equips.find((e) => fs.includes(sa(e.nome)))
      acoes.push({ tipo: 'problema', texto: f, equipamento: eq?.id || null, equipamentoNome: eq?.nome || null })
    }
  }
  return acoes
}

// Evento acontecendo agora para mim (do começo da montagem até 2h depois do fim)
export function useEventoAgora() {
  const { perfil } = useSessao()
  const agora = new Date()
  const ini = new Date(agora.getTime() - 14 * 3600000).toISOString(), fim = new Date(agora.getTime() + 14 * 3600000).toISOString()
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio,fim,montagem_inicio,equipe_toda,job_equipe(perfil_id)').neq('status', 'cancelado').neq('tipo', 'pessoal').lt('inicio', fim).gt('fim', ini).order('inicio'), ['jobs'], [ini.slice(0, 13)]).dados || []
  const meus = jobs.filter((j) => j.equipe_toda || (j.job_equipe || []).some((e) => e.perfil_id === perfil?.id))
  const agoraMs = agora.getTime()
  const rolando = meus.find((j) => new Date(j.montagem_inicio || j.inicio).getTime() - 3600000 <= agoraMs && agoraMs <= new Date(j.fim).getTime() + 2 * 3600000)
  return { rolando, hoje: jobs }
}

export function BotaoCampo({ grande, jobId, titulo }) {
  const { rolando, hoje } = useEventoAgora()
  const [aberto, setAberto] = useState(false)
  const alvo = jobId ? { id: jobId, titulo } : rolando
  if (!alvo && !grande) return null
  if (grande && !rolando) return null
  return <>
    {grande
      ? <button className="campo-botao" onClick={() => setAberto(true)}><span className="campo-mic">🎙</span><span><b>Registrar em campo</b><small>{rolando.titulo} · fale a câmera, o cartão ou um problema</small></span></button>
      : <button type="button" className="btn sec" onClick={() => setAberto(true)}>🎙 Registrar em campo</button>}
    {aberto && createPortal(<JanelaCampo jobPadrao={alvo} hoje={hoje} onFechar={() => setAberto(false)} />, document.body)}
  </>
}

function JanelaCampo({ jobPadrao, hoje, onFechar }) {
  const { perfil } = useSessao()
  const [texto, setTexto] = useState('')
  const [ouvindo, setOuvindo] = useState(false)
  const [jobId, setJobId] = useState(jobPadrao?.id || '')
  const [feito, setFeito] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const rec = useRef(null)
  const equips = useDados(() => supabase.from('equipamentos').select('id,nome'), ['equipamentos']).dados || []
  const notas = useDados(() => jobId ? supabase.from('job_notas').select('*, quem:autor(nome)').eq('job_id', jobId).order('criado_em', { ascending: false }).limit(8) : Promise.resolve({ data: [] }), ['job_notas'], [jobId]).dados || []
  useEffect(() => () => rec.current?.abort?.(), [])
  const previa = entender(texto, equips)

  function falar() {
    if (!Reconhecimento) return
    if (ouvindo) { rec.current?.stop(); return }
    const r = new Reconhecimento()
    r.lang = 'pt-BR'; r.interimResults = true; r.continuous = true
    const base = texto ? texto + ' ' : ''
    r.onresult = (e) => setTexto(base + Array.from(e.results).map((x) => x[0].transcript).join(' '))
    r.onend = () => setOuvindo(false); r.onerror = () => setOuvindo(false)
    rec.current = r; setOuvindo(true); r.start()
  }

  async function enviar() {
    if (!texto.trim() || !jobId) return
    rec.current?.stop?.()
    setEnviando(true)
    const job = hoje.find((j) => j.id === jobId) || jobPadrao
    const nome = job?.titulo || 'evento'
    const feitos = []
    const amanha12 = new Date(job?.fim || Date.now()); amanha12.setDate(amanha12.getDate() + 1); amanha12.setHours(12, 0, 0, 0)
    for (const a of previa) {
      if (a.tipo === 'cartao') {
        const { data: c } = await supabase.from('cartoes').select('*').eq('numero', a.numero).maybeSingle()
        if (c && c.status === 'sem_backup' && c.job_id !== jobId) feitos.push(`⚠ Cartão ${a.numero} tem material sem backup de outro trabalho (${c.conteudo || ''}). Avise a gestão antes de gravar por cima!`)
        const dados = { status: 'em_uso', job_id: jobId, camera: a.camera, conteudo: nome, responsavel_id: perfil.id, atualizado_em: new Date().toISOString() }
        if (c) await supabase.from('cartoes').update(dados).eq('id', c.id)
        else await supabase.from('cartoes').insert({ numero: a.numero, capacidade: 'cadastrado em campo', ...dados })
        const { data: ja } = await supabase.from('tarefas').select('id').eq('job_id', jobId).ilike('titulo', `%cartão ${a.numero}%`).limit(1)
        if (!ja?.length) await supabase.from('tarefas').insert({ titulo: `Backup do cartão ${a.numero} · ${nome}`, descricao: `${a.camera}. Copiar para o HD e o Drive antes de formatar.`, categoria: 'backup', job_id: jobId, responsavel_id: perfil.id, prazo: amanha12.toISOString(), status: 'a_fazer', prioridade: 1 })
        await supabase.from('materiais').insert({ job_id: jobId, titulo: `${a.camera} · cartão ${a.numero} · ${nome}`, tipo: 'video', status: 'pendente', responsavel_id: perfil.id })
        feitos.push(`Cartão ${a.numero} ligado a você (${a.camera}) e backup do cartão criado para amanhã às 12h.`)
      }
      if (a.tipo === 'problema') {
        if (a.equipamento) await supabase.from('equipamentos').update({ situacao: 'manutencao', observacoes: `Problema em campo (${dataCurta(new Date())} ${hora(new Date())}): ${a.texto}`, atualizado_em: new Date().toISOString() }).eq('id', a.equipamento)
        await supabase.from('tarefas').insert({ titulo: `Resolver em campo: ${a.texto}`, descricao: `Relatado por ${perfil.nome?.split(' ')[0]} durante "${nome}".`, categoria: 'campo', job_id: jobId, prazo: new Date(Date.now() + 3600000).toISOString(), status: 'a_fazer', prioridade: 1 })
        feitos.push(`Problema avisado à gestão${a.equipamentoNome ? ` · ${a.equipamentoNome} marcado como em manutenção` : ''}.`)
      }
      if (a.tipo === 'repor') {
        await supabase.from('tarefas').insert({ titulo: `Repor: ${a.texto}`, descricao: `Pedido em campo por ${perfil.nome?.split(' ')[0]} durante "${nome}".`, categoria: 'campo', job_id: jobId, prazo: new Date(Date.now() + 2 * 3600000).toISOString(), status: 'a_fazer', prioridade: 1 })
        feitos.push('Reposição pedida à gestão.')
      }
    }
    if (!feitos.length) feitos.push('Anotado no registro do evento.')
    await supabase.from('job_notas').insert({ job_id: jobId, texto: texto.trim(), acoes: feitos })
    setFeito(feitos); setTexto(''); setEnviando(false)
  }

  const ROT = { cartao: (a) => `💾 Cartão ${a.numero} · ${a.camera} · fica com você + backup amanhã`, problema: (a) => `🛠 Problema: "${a.texto}"${a.equipamentoNome ? ` · ${a.equipamentoNome} vai para manutenção` : ''}`, repor: (a) => `📦 Repor: "${a.texto}"` }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal campo-janela" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0, flex: 1 }}>🎙 Registro de campo</h2>
          <button className="btn sec peq" onClick={onFechar} aria-label="Fechar">✕</button>
        </div>
        <label className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>Evento
          <select className="delegar" value={jobId} onChange={(e) => setJobId(e.target.value)}>
            <option value="">— escolha o evento —</option>
            {[...(jobPadrao && !hoje.some((j) => j.id === jobPadrao.id) ? [jobPadrao] : []), ...hoje].map((j) => <option key={j.id} value={j.id}>{j.inicio ? hora(j.inicio) + ' · ' : ''}{j.titulo}</option>)}
          </select>
        </label>
        {Reconhecimento && <button type="button" className={'campo-falar' + (ouvindo ? ' on' : '')} onClick={falar}>{ouvindo ? '■ Parar' : '🎙 Toque e fale'}</button>}
        <textarea rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: Estou na câmera A6400 número 3, lente 18-105, usando o cartão 9. A máquina de fumaça está com pouco líquido." />
        {!!previa.length && <div className="conclui" style={{ borderColor: '#2E90FA', background: 'rgba(46,144,250,.07)' }}><b style={{ fontSize: 13 }}>O que eu entendi</b>{previa.map((a, k) => <div key={k} style={{ fontSize: 13.5 }}>{ROT[a.tipo](a)}</div>)}</div>}
        {feito && <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>{feito.map((x, k) => <span key={k}>{x}</span>)}</div>}
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <button className="btn" disabled={!texto.trim() || !jobId || enviando} onClick={enviar}>{enviando ? 'Registrando…' : 'Registrar'}</button>
        </div>
        {!!notas.length && <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 4 }}>REGISTROS DESTE EVENTO</div>{notas.map((n) => <div key={n.id} className="nota" style={{ marginBottom: 6 }}><div className="sub"><b style={{ color: 'var(--ink)' }}>{n.quem?.nome?.split(' ')[0]}</b> · {hora(n.criado_em)}</div><div style={{ fontSize: 13.5 }}>{n.texto}</div></div>)}</div>}
      </div>
    </div>
  )
}

// Linha do tempo do evento (na janela do evento)
export function RegistrosCampo({ jobId }) {
  const notas = useDados(() => supabase.from('job_notas').select('*, quem:autor(nome)').eq('job_id', jobId).order('criado_em'), ['job_notas'], [jobId]).dados || []
  if (!notas.length) return null
  return (
    <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 6 }}>REGISTROS DE CAMPO</div>
      {notas.map((n) => <div key={n.id} className="nota" style={{ marginBottom: 8 }}><div className="sub"><b style={{ color: 'var(--ink)' }}>{n.quem?.nome?.split(' ')[0]}</b> · {dataCurta(n.criado_em)} {hora(n.criado_em)}</div><div style={{ fontSize: 14 }}>{n.texto}</div>{(n.acoes || []).map((a, k) => <div key={k} className="sub">→ {a}</div>)}</div>)}
    </div>
  )
}
