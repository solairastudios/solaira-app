import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import TarefaModal from './TarefaModal'
import { usePessoas } from './Delegar'
import { Torre } from './Icones'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora } from '../util'
import DataHora from './DataHora'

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

const DIAS = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 }
// "hoje", "amanhã", "até sexta", "dia 12" → data (padrão: amanhã 18h)
export const local16 = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
export function prazoDe(t) {
  const d = new Date(); d.setHours(18, 0, 0, 0)
  if (/\bhoje\b/.test(t)) return d
  if (/depois de amanha/.test(t)) { d.setDate(d.getDate() + 2); return d }
  if (/\bamanha\b/.test(t)) { d.setDate(d.getDate() + 1); return d }
  const ds = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/.exec(t)
  if (ds) { let n = (DIAS[ds[1]] - d.getDay() + 7) % 7 || 7; d.setDate(d.getDate() + n); return d }
  const dia = /\bdia\s+(\d{1,2})\b/.exec(t)
  if (dia) { const n = +dia[1]; if (n < d.getDate()) d.setMonth(d.getMonth() + 1); d.setDate(n); return d }
  d.setDate(d.getDate() + 1); return d
}
const PERGUNTA = /^(quais|qual|quantos|quantas|quanto|como|o que|que|cade|onde|quem|tem algum|tem alguma|me (lembra|lembre|fala|diz|mostra)|lembra|mostra|ver)\b|\?\s*$|pendencia/
const PEDIDO = /(?:preciso|quero|gostaria) que (?:o |a )?(todo mundo|a equipe toda|\w+)\s+(?:me\s+)?(.*)|(?:pede|pedir|peca|manda|mandar|fala|falar|avisa|avisar) (?:para|pra|pro) (?:o |a )?(todo mundo|\w+)\s+(?:me\s+)?(.*)|(?:cria|criar|abre|abrir) (?:uma )?(?:demanda|tarefa)(?: para| pra| pro)? (?:o |a )?(\w+)?[,:]?\s*(.*)|(?:me lembra|me lembre|lembrete)(?: de| que)?\s+(.*)/

// Entende a fala e devolve as ações
export function entender(texto, equips, pessoas) {
  const t = sa(texto).trim()
  const acoes = []
  const pd = PEDIDO.exec(t)
  if (pd) {
    const quem = pd[1] || pd[3] || pd[5] || (pd[7] != null ? 'eu' : null)
    const bruto = pd[2] ?? pd[4] ?? pd[6] ?? pd[7] ?? ''
    // devolve o pedaço com os acentos originais (sa() pode encurtar o texto)
    const mapa = []; for (let k = 0; k < texto.length; k++) if (sa(texto[k]).length) mapa.push(k)
    const ini = t.lastIndexOf(bruto)
    let oque = (ini >= 0 && bruto ? texto.slice(mapa[ini] ?? 0, (mapa[ini + bruto.length - 1] ?? texto.length - 1) + 1) : bruto)
      .replace(/\s*(at[eé]|para|pra)?\s*(hoje|amanh[aã]|depois de amanh[aã]|sexta|segunda|ter[cç]a|quarta|quinta|s[aá]bado|domingo|dia \d{1,2})(-feira)?\s*[.!]?\s*$/i, '').replace(/[.,;!]$/, '').replace(/^(fa[cç]a|faz)\b/i, 'fazer').trim()
    const todos = /\b(urgente|todo mundo|todos|geral|pessoal|equipe toda|galera|gente)\b/.test(quem + ' ' + t.slice(0, 40)) && !(pessoas || []).some((p) => sa(p.nome).split(' ')[0] === quem)
    const pessoa = todos ? 'todos' : quem === 'eu' || quem === 'mim' ? 'eu' : (pessoas || []).find((p) => sa(p.nome).split(' ')[0] === quem)
    acoes.push({ tipo: 'demanda', texto: oque ? oque[0].toUpperCase() + oque.slice(1) : '', pessoa: pessoa === 'eu' || pessoa === 'todos' ? pessoa : pessoa?.id || '', prazo: local16(prazoDe(t)) })
    return acoes
  }
  if (/^(urgente|gente|pessoal|galera|atencao|aviso geral|todo mundo)\b/.test(t) && !/cartao\s+\S/.test(t)) {
    const limpo = texto.trim().replace(/^((urgente|gente|pessoal|galera|aten[cç][aã]o|aviso geral|todo mundo)[,:!.\s-]*)+/i, '')
    return [{ tipo: 'demanda', texto: limpo ? limpo[0].toUpperCase() + limpo.slice(1) : '', pessoa: 'todos', prazo: new Date(Date.now() + 3600000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) }]
  }
  if (PERGUNTA.test(t) && !/cartao\s+\S/.test(t)) return [{ tipo: 'pergunta', texto: texto.trim() }]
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
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio,fim,montagem_inicio,equipe_toda,captura,job_equipe(perfil_id)').neq('status', 'cancelado').neq('tipo', 'pessoal').lt('inicio', fim).gt('fim', ini).order('inicio'), ['jobs'], [ini.slice(0, 13)]).dados || []
  const meus = jobs.filter((j) => j.equipe_toda || (j.job_equipe || []).some((e) => e.perfil_id === perfil?.id))
  const agoraMs = agora.getTime()
  const rolando = meus.find((j) => new Date(j.montagem_inicio || j.inicio).getTime() - 3600000 <= agoraMs && agoraMs <= new Date(j.fim).getTime() + 2 * 3600000)
  return { rolando, hoje: jobs }
}

// Estúdio 3: fundo infinito que ainda precisa ser pintado (próximos 4 dias)
function useFundosAPintar() {
  const lim = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 13)
  return useDados(async () => {
    const { data: js } = await supabase.from('jobs').select('id,titulo,inicio,fundo_infinito,fundo_tarefa,pintor:fundo_pintor(nome)').eq('fundo_pintado', false).neq('status', 'cancelado').gte('fim', new Date().toISOString()).lt('inicio', lim + ':00:00Z').order('inicio')
    const ids = (js || []).map((j) => j.fundo_tarefa).filter(Boolean)
    const { data: ts } = ids.length ? await supabase.from('tarefas').select('id,status').in('id', ids) : { data: [] }
    const feitas = new Set((ts || []).filter((t) => t.status === 'feita').map((t) => t.id))
    return { data: (js || []).filter((j) => !feitas.has(j.fundo_tarefa)) }
  }, ['jobs', 'tarefas'], [lim]).dados || []
}

export function BotaoCampo({ grande, lateral, flutuante, jobId, titulo }) {
  const { rolando, hoje } = useEventoAgora()
  const [aberto, setAberto] = useState(false)
  const pintar = useFundosAPintar()
  const alvo = jobId ? { id: jobId, titulo } : rolando
  return <>
    {grande && rolando && <button className="campo-botao" onClick={() => setAberto(true)}><span className="campo-mic"><Torre tamanho={26} /></span><span><b>Falar com a Torre</b><small>{rolando.titulo} · {rolando.captura === false ? 'fale um problema, uma reposição ou uma demanda' : 'fale a câmera, o cartão ou um problema'}</small></span></button>}
    {grande && !rolando && <button className="campo-botao calmo" onClick={() => setAberto(true)}><span className="campo-mic"><Torre tamanho={26} /></span><span><b>Falar com a Torre</b><small>Pergunte suas pendências, como ficou um trabalho, ou peça uma demanda</small></span></button>}
    {lateral && <button className={'atalho torre' + (rolando ? ' ao-vivo' : '')} onClick={() => setAberto(true)} aria-label="Falar com a Torre" title="Falar com a Torre"><Torre /></button>}
    {flutuante && <button className={'torre-flutuante' + (rolando ? ' ao-vivo' : '')} onClick={() => setAberto(true)} aria-label="Falar com a Torre" title="Falar com a Torre"><Torre tamanho={26} /></button>}
    {!grande && !lateral && !flutuante && <button type="button" className="btn sec" onClick={() => setAberto(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Torre tamanho={18} /> Falar com a Torre</button>}
    {aberto && createPortal(<JanelaCampo jobPadrao={alvo} hoje={hoje} pintar={pintar} onFechar={() => setAberto(false)} />, document.body)}
  </>
}

function JanelaCampo({ jobPadrao, hoje, pintar = [], onFechar }) {
  const { perfil } = useSessao()
  const [texto, setTexto] = useState('')
  const [ouvindo, setOuvindo] = useState(false)
  const [jobId, setJobId] = useState(jobPadrao?.id || '')
  const [feito, setFeito] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [conferir, setConferir] = useState(null) // lista editável antes de cadastrar
  const [pergunta, setPergunta] = useState(null)
  const pessoas = usePessoas()
  const rec = useRef(null)
  const equips = useDados(() => supabase.from('equipamentos').select('id,nome'), ['equipamentos']).dados || []
  const notas = useDados(() => jobId ? supabase.from('job_notas').select('*, quem:autor(nome)').eq('job_id', jobId).order('criado_em', { ascending: false }).limit(8) : Promise.resolve({ data: [] }), ['job_notas'], [jobId]).dados || []
  useEffect(() => () => rec.current?.abort?.(), [])
  const previa = entender(texto, equips, pessoas)
  const ehPergunta = previa.length === 1 && previa[0].tipo === 'pergunta'
  const precisaEvento = previa.some((a) => ['cartao', 'problema', 'repor'].includes(a.tipo)) || !previa.length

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

  function revisar() {
    if (!texto.trim()) return
    rec.current?.stop?.()
    setFeito(null)
    if (ehPergunta) { setPergunta(texto.trim()); setTexto(''); return }
    if (precisaEvento && !jobId) return
    setConferir(previa.map((a) => ({ ...a })))
  }
  const mudar = (k, campo, v) => setConferir((l) => l.map((a, i) => (i === k ? { ...a, [campo]: v } : a)))
  const tirar = (k) => setConferir((l) => l.filter((_, i) => i !== k))

  async function enviar() {
    if (!texto.trim() || !conferir) return
    if (!jobId && conferir.some((a) => a.tipo !== 'demanda')) return
    setEnviando(true)
    const quando = new Date()
    const carimbo = `${dataCurta(quando)} às ${hora(quando)}`
    const job = hoje.find((j) => j.id === jobId) || jobPadrao
    const nome = job?.titulo || 'evento'
    const feitos = []
    const amanha12 = new Date(job?.fim || Date.now()); amanha12.setDate(amanha12.getDate() + 1); amanha12.setHours(12, 0, 0, 0)
    for (const a of conferir) {
      if (a.tipo === 'cartao') a.numero = String(a.numero || '').replace(/\D/g, '').padStart(3, '0').slice(-3)
      if (a.tipo === 'cartao' && a.numero === '000') continue
      if (a.tipo === 'cartao') {
        const { data: c } = await supabase.from('cartoes').select('*').eq('numero', a.numero).maybeSingle()
        if (c && c.status === 'sem_backup' && c.job_id !== jobId) feitos.push(`Cartão ${a.numero} tem material sem backup de outro trabalho (${c.conteudo || ''}). Avise a gestão antes de gravar por cima!`)
        const dados = { status: 'em_uso', job_id: jobId, camera: a.camera, conteudo: nome, responsavel_id: perfil.id, atualizado_em: new Date().toISOString() }
        if (c) await supabase.from('cartoes').update(dados).eq('id', c.id)
        else await supabase.from('cartoes').insert({ numero: a.numero, capacidade: 'cadastrado em campo', ...dados })
        const { data: ja } = await supabase.from('tarefas').select('id').eq('job_id', jobId).ilike('titulo', `%cartão ${a.numero}%`).limit(1)
        if (!ja?.length) await supabase.from('tarefas').insert({ titulo: `Backup do cartão ${a.numero} · ${nome}`, descricao: `${a.camera}. Registrado em campo em ${carimbo}. Copiar para o HD e o Drive antes de formatar.`, categoria: 'backup', job_id: jobId, responsavel_id: perfil.id, prazo: amanha12.toISOString(), status: 'a_fazer', prioridade: 1 })
        await supabase.from('materiais').insert({ job_id: jobId, titulo: `${a.camera} · cartão ${a.numero} · ${nome}`, tipo: 'video', status: 'pendente', responsavel_id: perfil.id, gravado_em: quando.toISOString() })
        feitos.push(`Cartão ${a.numero} ligado a você (${a.camera}) e backup do cartão criado para amanhã às 12h.`)
      }
      if (a.tipo === 'problema') {
        if (a.equipamento) await supabase.from('equipamentos').update({ situacao: 'manutencao', observacoes: `Problema em campo (${dataCurta(new Date())} ${hora(new Date())}): ${a.texto}`, atualizado_em: new Date().toISOString() }).eq('id', a.equipamento)
        await supabase.from('tarefas').insert({ titulo: `Resolver em campo: ${a.texto}`, descricao: `Relatado por ${perfil.nome?.split(' ')[0]} em ${carimbo} durante "${nome}".`, categoria: 'campo', job_id: jobId, prazo: new Date(Date.now() + 3600000).toISOString(), status: 'a_fazer', prioridade: 1 })
        feitos.push(`Problema avisado à gestão${a.equipamentoNome ? ` · ${a.equipamentoNome} marcado como em manutenção` : ''}.`)
      }
      if (a.tipo === 'demanda') {
        if (a.pessoa === 'todos') {
          await supabase.from('tarefas').insert({ titulo: `Urgente: ${a.texto}`, descricao: `Aviso para todos, feito pela Torre por ${perfil.nome?.split(' ')[0]} em ${carimbo}${nome !== 'evento' ? ` durante "${nome}"` : ''}. Quem resolver, marque como feita.`, categoria: 'campo', job_id: jobId || null, responsavel_id: null, prazo: a.prazo ? new Date(a.prazo).toISOString() : null, status: 'a_fazer', prioridade: 1 })
          feitos.push(`Aviso URGENTE para todo mundo: "${a.texto}". Aparece no topo do painel de todos até alguém resolver.`)
          continue
        }
        const resp = a.pessoa === 'eu' ? perfil.id : a.pessoa || null
        const outro = resp && resp !== perfil.id
        await supabase.from('tarefas').insert({ titulo: a.texto, descricao: `Pedido pela Torre por ${perfil.nome?.split(' ')[0]} em ${carimbo}.`, categoria: 'geral', job_id: jobId || null, responsavel_id: resp, prazo: a.prazo ? new Date(a.prazo).toISOString() : null, status: 'a_fazer', prioridade: 1, delegado_por: outro ? perfil.id : null, delegado_em: outro ? quando.toISOString() : null })
        const nomeP = pessoas.find((p) => p.id === resp)?.nome?.split(' ')[0]
        feitos.push(outro ? `Demanda passada para ${nomeP}: "${a.texto}" (até ${dataCurta(a.prazo)} ${hora(a.prazo)}). Vai aparecer como PEDIDO para ela(e).` : resp ? `Lembrete criado para você: "${a.texto}" (até ${dataCurta(a.prazo)} ${hora(a.prazo)}).` : `Demanda criada sem responsável: "${a.texto}".`)
        continue
      }
      if (a.tipo === 'repor') {
        await supabase.from('tarefas').insert({ titulo: `Repor: ${a.texto}`, descricao: `Pedido em campo por ${perfil.nome?.split(' ')[0]} em ${carimbo} durante "${nome}".`, categoria: 'campo', job_id: jobId, prazo: new Date(Date.now() + 2 * 3600000).toISOString(), status: 'a_fazer', prioridade: 1 })
        feitos.push('Reposição pedida à gestão.')
      }
    }
    if (!feitos.length) feitos.push('Anotado no registro do evento.')
    if (jobId) await supabase.from('job_notas').insert({ job_id: jobId, texto: texto.trim(), acoes: feitos, criado_em: quando.toISOString() })
    setFeito([`Registrado em ${carimbo}.`, ...feitos]); setTexto(''); setConferir(null); setEnviando(false)
  }

  const ROT = { demanda: (a) => `Demanda: "${a.texto}" para ${a.pessoa === 'eu' ? 'você' : a.pessoa === 'todos' ? 'TODO MUNDO (urgente)' : pessoas.find((p) => p.id === a.pessoa)?.nome?.split(' ')[0] || 'ninguém ainda'} · até ${dataCurta(a.prazo)}`, pergunta: () => 'Pergunta: vou procurar no sistema', cartao: (a) => `Cartão ${a.numero} · ${a.camera} · fica com você + backup amanhã`, problema: (a) => `Problema: "${a.texto}"${a.equipamentoNome ? ` · ${a.equipamentoNome} vai para manutenção` : ''}`, repor: (a) => `Repor: "${a.texto}"` }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal campo-janela" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ margin: 0, flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}><Torre tamanho={24} /> Falar com a Torre</h2>
          <button className="btn sec peq" onClick={onFechar} aria-label="Fechar">✕</button>
        </div>
        {pintar.map((j) => <div key={j.id} role="alert" style={{ background: '#3A2E0F', border: '1px solid #E0B04B', borderRadius: 12, padding: '10px 12px', fontSize: 13.5 }}>
          <b>Peraí! Precisa pintar o fundo infinito</b> ({j.fundo_infinito === 'chroma' ? 'chroma key verde' : j.fundo_infinito}) · {j.titulo}, {dataCurta(j.inicio)} às {hora(j.inicio)}. {j.pintor?.nome ? `Quem vai pintar: ${j.pintor.nome.split(' ')[0]}.` : 'Ninguém escolhido ainda.'} Pintar até 1 dia antes, para secar.
        </div>)}
        <label className="sub" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>Evento
          <select className="delegar" value={jobId} onChange={(e) => setJobId(e.target.value)}>
            <option value="">— nenhum (só para perguntas e demandas) —</option>
            {[...(jobPadrao && !hoje.some((j) => j.id === jobPadrao.id) ? [jobPadrao] : []), ...hoje].map((j) => <option key={j.id} value={j.id}>{j.inicio ? hora(j.inicio) + ' · ' : ''}{j.titulo}</option>)}
          </select>
        </label>
        {!conferir && <>
        {Reconhecimento && <button type="button" className={'campo-falar' + (ouvindo ? ' on' : '')} onClick={falar}>{ouvindo ? 'Parar' : 'Toque e fale'}</button>}
        <textarea rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={jobPadrao?.captura === false ? 'Ex.: Pifou o retorno do palco · Está acabando a fita · Quais são minhas pendências? · Preciso que a Débora mande o relatório até sexta' : 'Ex.: Estou na câmera A6400 nº 3, cartão 9 · Quais são minhas pendências? · Preciso que a Débora mande as fotos até sexta'} />
        {!texto && !pergunta && !feito && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{['Quais são minhas pendências?', 'Quantos backups estão faltando?', 'Como ficou o orçamento da Liciana?', 'Me lembra de ligar para o cliente amanhã', 'Urgente, gente: acabou a fita gaffer'].map((x) => <button key={x} type="button" className="btn sec peq" onClick={() => setTexto(x)}>{x}</button>)}</div>}
        {!!previa.length && <div className="conclui" style={{ borderColor: '#2E90FA', background: 'rgba(46,144,250,.07)' }}><b style={{ fontSize: 13 }}>O que eu entendi</b>{previa.map((a, k) => <div key={k} style={{ fontSize: 13.5 }}>{ROT[a.tipo](a)}</div>)}</div>}
        </>}
        {conferir && <div className="conclui" style={{ borderColor: '#F79009', background: 'rgba(247,144,9,.08)', gap: 10 }}>
          <b style={{ fontSize: 15 }}>É isso mesmo?</b>
          <div className="sub" style={{ fontSize: 13 }}>Vou cadastrar {jobId ? <>para <b style={{ color: 'var(--ink)' }}>{(hoje.find((j) => j.id === jobId) || jobPadrao)?.titulo}</b>, </> : null}em nome de <b style={{ color: 'var(--ink)' }}>{perfil?.nome?.split(' ')[0]}</b>, com dia e hora de agora. Corrija o que estiver errado:</div>
          <div className="sub" style={{ fontSize: 12.5, fontStyle: 'italic' }}>"{texto.trim()}"</div>
          {conferir.map((a, k) => <div key={k} className="campo-item">
            {a.tipo === 'cartao' && <><span>Cartão</span><input value={a.numero} onChange={(e) => mudar(k, 'numero', e.target.value)} style={{ width: 70 }} inputMode="numeric" /><span>na câmera</span><input value={a.camera} onChange={(e) => mudar(k, 'camera', e.target.value)} style={{ flex: 1, minWidth: 140 }} /><small className="sub" style={{ width: '100%' }}>fica com você + tarefa de backup amanhã às 12h</small></>}
            {a.tipo === 'problema' && <><span>Problema</span><input value={a.texto} onChange={(e) => mudar(k, 'texto', e.target.value)} style={{ flex: 1, minWidth: 160 }} /><select className="delegar" value={a.equipamento || ''} onChange={(e) => { const eq = equips.find((x) => x.id === e.target.value); mudar(k, 'equipamento', eq?.id || null); mudar(k, 'equipamentoNome', eq?.nome || null) }}><option value="">equipamento: nenhum</option>{equips.map((e) => <option key={e.id} value={e.id}>{e.nome} → manutenção</option>)}</select></>}
            {a.tipo === 'demanda' && <><span>Demanda</span><input value={a.texto} onChange={(e) => mudar(k, 'texto', e.target.value)} style={{ flex: 1, minWidth: 180 }} placeholder="o que precisa ser feito" /><span>para</span><select className="delegar" value={a.pessoa} onChange={(e) => mudar(k, 'pessoa', e.target.value)}><option value="todos">todo mundo (urgente)</option><option value="eu">mim mesmo</option><option value="">ninguém ainda</option>{pessoas.filter((p) => p.id !== perfil?.id).map((p) => <option key={p.id} value={p.id}>{p.nome.split(' ')[0]}</option>)}</select><span>até</span><DataHora value={a.prazo} onChange={(e) => mudar(k, 'prazo', e.target.value)} /></>}
            {a.tipo === 'repor' && <><span>Repor</span><input value={a.texto} onChange={(e) => mudar(k, 'texto', e.target.value)} style={{ flex: 1, minWidth: 160 }} /></>}
            <button type="button" className="btn sec peq" onClick={() => tirar(k)} aria-label="Tirar">✕</button>
          </div>)}
          {!conferir.length && <div style={{ fontSize: 13.5 }}>Não entendi câmera, cartão, problema nem demanda. Vai ficar só como anotação no evento.</div>}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn sec peq" onClick={() => setConferir((l) => [...l, { tipo: 'cartao', numero: '', camera: 'Câmera' }])}>+ cartão</button>
            <button type="button" className="btn sec peq" onClick={() => setConferir((l) => [...l, { tipo: 'problema', texto: '' }])}>+ problema</button>
            <button type="button" className="btn sec peq" onClick={() => setConferir((l) => [...l, { tipo: 'repor', texto: '' }])}>+ reposição</button>
            <button type="button" className="btn sec peq" onClick={() => setConferir((l) => [...l, { tipo: 'demanda', texto: '', pessoa: '', prazo: local16(prazoDe('')) }])}>+ demanda</button>
          </div>
        </div>}
        {pergunta && <RespostaTorre pergunta={pergunta} onFechar={onFechar} onLimpar={() => setPergunta(null)} />}
        {feito && <div className="pill p-grn" style={{ whiteSpace: 'normal', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>{feito.map((x, k) => <span key={k}>{x}</span>)}</div>}
        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          {conferir
            ? <><button className="btn sec" onClick={() => setConferir(null)} disabled={enviando}>← Corrigir a fala</button><button className="btn" disabled={enviando || conferir.some((a) => (a.tipo === 'cartao' ? !String(a.numero).replace(/\D/g, '') : !a.texto?.trim())) || (!jobId && (!conferir.length || conferir.some((a) => a.tipo !== 'demanda')))} onClick={enviar}>{enviando ? 'Cadastrando…' : '✓ Sim, cadastrar'}</button></>
            : <button className="btn" disabled={!texto.trim() || (precisaEvento && !ehPergunta && !jobId)} onClick={revisar}>{ehPergunta ? 'Perguntar →' : 'Conferir →'}</button>}
        </div>
        {!!notas.length && <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 4 }}>REGISTROS DESTE EVENTO</div>{notas.map((n) => <div key={n.id} className="nota" style={{ marginBottom: 6 }}><div className="sub"><b style={{ color: 'var(--ink)' }}>{n.quem?.nome?.split(' ')[0]}</b> · {dataCurta(n.criado_em)} às {hora(n.criado_em)}</div><div style={{ fontSize: 13.5 }}>{n.texto}</div></div>)}</div>}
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
      {notas.map((n) => <div key={n.id} className="nota" style={{ marginBottom: 8 }}><div className="sub"><b style={{ color: 'var(--ink)' }}>{n.quem?.nome?.split(' ')[0]}</b> · {dataCurta(n.criado_em)} às {hora(n.criado_em)}</div><div style={{ fontSize: 14 }}>{n.texto}</div>{(n.acoes || []).map((a, k) => <div key={k} className="sub">→ {a}</div>)}</div>)}
    </div>
  )
}

const ROTA = { evento: '/agendamentos', arquivo: '/backups', 'cartão': '/backups', equipamento: '/equipamentos', cliente: '/clientes' }

// A Torre responde: pendências, backups ou busca geral no sistema
function RespostaTorre({ pergunta, onFechar, onLimpar }) {
  const { perfil } = useSessao()
  const ir = useNavigate()
  const [r, setR] = useState(null)
  const [tarefa, setTarefa] = useState(null)
  const t = sa(pergunta)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      if (/pendencia|minhas tarefas|o que (eu )?tenho|tenho que fazer|me lembra|lembra/.test(t) && !/backup|cartao/.test(t)) {
        const { data } = await supabase.from('tarefas').select('id,titulo,prazo,status,job_id').eq('responsavel_id', perfil.id).neq('status', 'feita').order('prazo', { ascending: true, nullsFirst: false }).limit(40)
        const l = data || []; const atr = l.filter((x) => x.prazo && new Date(x.prazo) < new Date()).length
        vivo && setR({ titulo: `Você tem ${l.length} pendência${l.length === 1 ? '' : 's'}${atr ? `, ${atr} atrasada${atr === 1 ? '' : 's'}` : ''}.`, itens: l.map((x) => ({ tipo: 'tarefa', id: x.id, titulo: x.titulo, detalhe: x.prazo ? (new Date(x.prazo) < new Date() ? 'atrasada · ' : '') + dataCurta(x.prazo) + ' ' + hora(x.prazo) : 'sem prazo' })) })
      } else if (/backup/.test(t)) {
        const [{ data: cs }, { data: ts }] = await Promise.all([
          supabase.from('cartoes').select('id,numero,conteudo,camera,status').eq('status', 'sem_backup'),
          supabase.from('tarefas').select('id,titulo,prazo,responsavel:responsavel_id(nome)').eq('categoria', 'backup').neq('status', 'feita').order('prazo')])
        const itens = [...(cs || []).map((c) => ({ tipo: 'cartão', id: c.id, titulo: `Cartão ${c.numero} sem backup`, detalhe: [c.conteudo, c.camera].filter(Boolean).join(' · ') })), ...(ts || []).map((x) => ({ tipo: 'tarefa', id: x.id, titulo: x.titulo, detalhe: [x.responsavel?.nome?.split(' ')[0] || 'sem responsável', x.prazo ? dataCurta(x.prazo) : null].filter(Boolean).join(' · ') }))]
        vivo && setR({ titulo: `${(ts || []).length} backup${(ts || []).length === 1 ? '' : 's'} faltando${(cs || []).length ? ` e ${(cs || []).length} cartão(ões) com material sem backup` : ''}.`, itens })
      } else {
        const termo = pergunta.replace(/\b(como (é que )?(ficou|est[aá]|t[aá])|o que|aquele|aquela|aquilo|sobre|me (fala|mostra|diz)|cad[eê]|onde (est[aá]|fica)|qual|quais)\b/gi, ' ').replace(/[?]/g, ' ').replace(/\s+/g, ' ').trim()
        const { data } = await supabase.rpc('buscar', { termo: termo || pergunta })
        const l = data || []
        vivo && setR({ titulo: l.length ? `Achei ${l.length} coisa${l.length === 1 ? '' : 's'} sobre "${termo || pergunta}".` : `Não achei nada sobre "${termo || pergunta}". Tente o nome do cliente, do evento ou o número do cartão.`, itens: l })
      }
    })()
    return () => { vivo = false }
  }, [pergunta])
  function abrir(item) {
    if (item.tipo === 'tarefa' || item.tipo === 'atualização') { setTarefa(item.id); return }
    if (item.tipo === 'orçamento') { onFechar(); ir(`/orcamentos?abrir=${item.id}`); return }
    onFechar(); ir(ROTA[item.tipo] || '/')
  }
  return (
    <div className="conclui" style={{ borderColor: '#7A5AF8', background: 'rgba(122,90,248,.08)', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}><div className="sub" style={{ fontSize: 12 }}>Você perguntou: "{pergunta}"</div><b style={{ fontSize: 15 }}>{r ? r.titulo : 'Procurando no sistema…'}</b></div>
        <button type="button" className="btn sec peq" onClick={onLimpar} aria-label="Limpar resposta">✕</button>
      </div>
      <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {(r?.itens || []).slice(0, 25).map((it, k) => <button key={it.tipo + it.id + k} type="button" className="busca-item" onClick={() => abrir(it)}><b>{it.titulo}</b>{it.detalhe && <span className="sub">{it.detalhe}</span>}</button>)}
      </div>
      {r && <div className="sub" style={{ fontSize: 12.5 }}>Lembrou de algo? Toque em e fale, por exemplo: "preciso que a Débora mande isso até sexta".</div>}
      {tarefa && createPortal(<TarefaModal id={tarefa} onFechar={() => setTarefa(null)} />, document.body)}
    </div>
  )
}
