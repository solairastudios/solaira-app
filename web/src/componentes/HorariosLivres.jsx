import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { addDias } from '../util'

const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const DURACOES = [[0.5, '30 min'], [1, '1 hora'], [1.5, '1h30'], [2, '2 horas'], [3, '3 horas'], [4, '4 horas'], [6, '6 horas']]
const SERVICOS = [['foto', 'Sessão de fotos'], ['podcast', 'Podcast'], ['gravacao_audio', 'Gravação de áudio'], ['gravacao_video', 'Gravação de vídeo'], ['locacao', 'Locação do estúdio'], ['mixagem', 'Mixagem'], ['outro', 'Outro serviço']]
const horaTxt = (m) => { const h = Math.floor(m / 60), mm = m % 60; return String(h).padStart(2, '0') + 'h' + (mm ? String(mm).padStart(2, '0') : '') }
const dm = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`

// Horários livres para passar ao cliente: escolhe o espaço (ou a agenda pessoal), a duração e copia.
export default function HorariosLivres({ espacos = [], onFechar }) {
  const { perfil, gestao } = useSessao() // só a gestão envia ao cliente; a equipe só consulta
  const salas = espacos.filter((e) => e.tipo === 'sala' && !e.nome?.startsWith('Estúdio inteiro'))
  const [onde, setOnde] = useState('') // id da sala ou 'eu'
  const [dur, setDur] = useState(1)
  const [de, setDe] = useState(9)
  const [ate, setAte] = useState(18)
  const [dias, setDias] = useState(14)
  const [fim, setFim] = useState(false)
  const [marcados, setMarcados] = useState({})
  const [aviso, setAviso] = useState('')
  const [modo, setModo] = useState('faixas') // 'faixas' = texto com faixas livres · 'link' = escolhe horários exatos e gera um link
  const [exatos, setExatos] = useState([]) // inícios escolhidos (ISO) no modo link
  const [assunto, setAssunto] = useState('Reunião')
  const [formato, setFormato] = useState('online')
  const [tipoServ, setTipoServ] = useState('foto')
  const [linkChamada, setLinkChamada] = useState('')
  const [link, setLink] = useState('')
  const [criando, setCriando] = useState(false)
  const alvo = onde || salas[0]?.id || ''
  const salaAlvo = salas.find((e) => e.id === alvo)
  const tituloLink = salaAlvo ? (SERVICOS.find(([v]) => v === tipoServ)?.[1] || 'Serviço') : assunto // no link, sala = serviço em sala (pré-reserva); 'Minha agenda' = reunião
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const limite = addDias(hoje, dias + 1)
  const consulta = useDados(() => supabase.from('jobs').select('id,inicio,fim,montagem_inicio,espaco_id,salas_extras,equipe_toda,tipo,job_equipe(perfil_id)')
    .neq('status', 'cancelado').lt('inicio', limite.toISOString()).gt('fim', new Date().toISOString()), ['jobs'], [dias])
  const jobs = consulta.dados || []
  // ao trocar sala/agenda, busca de novo para nunca mostrar agenda velha
  useEffect(() => { consulta.recarregar() }, [alvo, dias]) // eslint-disable-line react-hooks/exhaustive-deps

  const ocupa = (j) => {
    // equipe toda: só é livre quando ninguém da equipe tem compromisso
    if (alvo === 'equipe') return j.tipo === 'pessoal' || j.equipe_toda || (j.job_equipe || []).length > 0
    if (alvo === 'eu') return j.tipo === 'pessoal' || espacos.find((e) => e.id === j.espaco_id)?.tipo === 'pessoal' || j.equipe_toda || (j.job_equipe || []).some((x) => x.perfil_id === perfil?.id)
    const esp = espacos.find((e) => e.id === j.espaco_id)
    if (j.tipo === 'pessoal' || esp?.tipo === 'pessoal' || esp?.tipo === 'externo') return false
    return j.espaco_id === alvo || (j.salas_extras || []).includes(alvo) || !!esp?.nome?.startsWith('Estúdio inteiro')
  }

  const lista = useMemo(() => {
    const ocupados = jobs.filter(ocupa).map((j) => {
      const i = new Date(j.inicio), m = j.montagem_inicio ? new Date(j.montagem_inicio) : null
      return [(m && m < i ? m : i).getTime(), new Date(j.fim).getTime()]
    }).sort((a, b) => a[0] - b[0])
    const agora = new Date()
    const saida = []
    for (let k = 0; k <= dias; k++) {
      const d = addDias(hoje, k)
      if (!fim && (d.getDay() === 0 || d.getDay() === 6)) continue
      let abre = new Date(d.getFullYear(), d.getMonth(), d.getDate(), de).getTime()
      const fecha = new Date(d.getFullYear(), d.getMonth(), d.getDate(), ate).getTime()
      if (k === 0) abre = Math.max(abre, Math.ceil(agora.getTime() / 1800000) * 1800000)
      const janelas = []
      let cursor = abre
      for (const [a, b] of ocupados) {
        if (b <= cursor || a >= fecha) continue
        if (a - cursor >= dur * 3600000) janelas.push([cursor, a])
        cursor = Math.max(cursor, b)
      }
      if (fecha - cursor >= dur * 3600000) janelas.push([cursor, fecha])
      if (janelas.length) saida.push({ d, janelas: janelas.map(([a, b]) => ({ id: `${+d}-${a}`, ini: new Date(a), fim: new Date(b) })) })
    }
    return saida
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs, alvo, dur, de, ate, dias, fim])

  // modo link: horários de início de 30 em 30 min dentro das faixas livres
  const chips = useMemo(() => lista.map(({ d, janelas }) => ({ d, hs: janelas.flatMap((j) => {
    const r = []; let t = Math.ceil(j.ini.getTime() / 1800000) * 1800000
    while (t + dur * 3600000 <= j.fim.getTime()) { r.push(new Date(t)); t += 1800000 }
    return r
  }) })).filter((x) => x.hs.length), [lista, dur])
  const alterna = (iso) => { setLink(''); setExatos((x) => x.includes(iso) ? x.filter((y) => y !== iso) : x.length >= 8 ? x : [...x, iso]) }
  async function gerarLink() {
    if (!exatos.length) return setAviso('Toque nos horários que quer oferecer.')
    setCriando(true); setAviso('')
    const { data, error } = await supabase.rpc('oferta_criar', { p_titulo: tituloLink, p_formato: salaAlvo ? 'presencial' : formato, p_duracao_min: Math.round(dur * 60), p_inicios: [...exatos].sort(), p_link: salaAlvo || formato === 'presencial' ? null : linkChamada || null, p_espaco: salaAlvo?.id || null, p_tipo: salaAlvo ? tipoServ : null })
    setCriando(false)
    if (error) return setAviso('Não consegui criar o link: ' + error.message)
    setLink(`${window.location.origin}/horarios/${data}`)
  }
  const msgLink = () => salaAlvo ? `Olá! Aqui estão os horários disponíveis para ${tituloLink.toLowerCase()} no ${salaAlvo.nome}. É só tocar no que for melhor para você:\n${link}` : `Olá! Aqui estão alguns horários para a nossa ${assunto.toLowerCase()}. É só tocar no que for melhor para você:\n${link}`
  async function copiarLink(txt) { try { await navigator.clipboard.writeText(txt); setAviso('Copiado. É só colar no WhatsApp.') } catch { setAviso('Não consegui copiar. Selecione o link abaixo.') } }
  const ofertas = useDados(() => supabase.from('ofertas_horario').select('id,titulo,status,slots,escolha,criado_em,expira_em').order('criado_em', { ascending: false }).limit(5), ['ofertas_horario']).dados || []
  // hora a hora: cada início em hora cheia dentro das faixas livres (reunião de até 1h)
  const horas = useMemo(() => lista.map(({ d, janelas }) => ({ d, hs: janelas.flatMap((j) => {
    const r = []; let t = Math.ceil(j.ini.getTime() / 3600000) * 3600000
    while (t + dur * 3600000 <= j.fim.getTime()) { r.push({ id: `h${t}`, ini: new Date(t) }); t += 3600000 }
    return r
  }) })).filter((x) => x.hs.length), [lista, dur])
  const minutos = (d) => d.getHours() * 60 + d.getMinutes()
  const escolhida = (id) => marcados[id] === true
  const texto = () => {
    const linhas = horas.map(({ d, hs }) => {
      const js = hs.filter((h) => escolhida(h.id)).map((h) => horaTxt(minutos(h.ini)))
      return js.length ? `• ${DIAS_LONGOS[d.getDay()]}, ${dm(d)}: ${js.length > 1 ? js.slice(0, -1).join(', ') + ' e ' + js[js.length - 1] : js[0]}` : null
    }).filter(Boolean)
    if (!linhas.length) return ''
    if (alvo === 'equipe') return `Horários em que a equipe toda está livre (${DURACOES.find(([v]) => v === dur)?.[1] || dur + ' h'}):\n\n${linhas.join('\n')}`
    const nomeDur = DURACOES.find(([v]) => v === dur)?.[1] || dur + ' h'
    const sala = salas.find((e) => e.id === alvo)
    if (sala) return `Olá! Estes são os horários que tenho disponíveis no ${sala.nome} (a partir de ${nomeDur}):\n\n${linhas.join('\n')}\n\nMe diga qual prefere que eu já deixo reservado.`
    return `Olá! Estes são os horários que tenho disponíveis (reunião de ${nomeDur}):\n\n${linhas.join('\n')}\n\nMe diga qual prefere que eu já deixo reservado.`
  }
  async function copiar() {
    const t = texto()
    if (!t) return setAviso('Marque pelo menos um horário.')
    try { await navigator.clipboard.writeText(t); setAviso('Copiado. É só colar na conversa com o cliente.') } catch { setAviso('Não consegui copiar. Segure no texto abaixo para copiar.') }
  }
  async function compartilhar() {
    const t = texto()
    if (!t) return setAviso('Marque pelo menos um horário.')
    if (navigator.share) { try { await navigator.share({ text: t }) } catch {} } else copiar()
  }
  const total = horas.reduce((s, x) => s + x.hs.filter((h) => escolhida(h.id)).length, 0)

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" style={{ width: 'min(560px, 100%)' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Horários livres">
        <div className="sub">Para passar ao cliente</div>
        <h2>Horários livres</h2>
        {gestao && <div className="seg" style={{ marginBottom: 10 }}>
          <button type="button" className={'btn peq ' + (modo === 'faixas' ? '' : 'sec')} onClick={() => { setModo('faixas'); setAviso('') }}>Copiar faixas livres</button>
          <button type="button" className={'btn peq ' + (modo === 'link' ? '' : 'sec')} onClick={() => { setModo('link'); setAviso(''); setDur(1); if (alvo === 'equipe') setOnde('eu') }}>Gerar link para o cliente</button>
        </div>}
        <div className="grade-form" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
          <label className="campo">Onde
            <select value={alvo} onChange={(e) => setOnde(e.target.value)}>
              {salas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
              <option value="eu">Minha agenda</option>
              {modo === 'faixas' && <option value="equipe">Equipe toda (todos livres)</option>}
            </select>
          </label>
          <label className="campo">{modo === 'link' ? 'Duração da reunião' : 'Duração mínima'}
            <select value={dur} onChange={(e) => setDur(Number(e.target.value))}>{DURACOES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          </label>
          <label className="campo">Atendo a partir das
            <select value={de} onChange={(e) => setDe(Number(e.target.value))}>{Array.from({ length: 15 }, (_, i) => i + 7).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select>
          </label>
          <label className="campo">Até às
            <select value={ate} onChange={(e) => setAte(Number(e.target.value))}>{Array.from({ length: 15 }, (_, i) => i + 8).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select>
          </label>
          <label className="campo">Próximos
            <select value={dias} onChange={(e) => setDias(Number(e.target.value))}>{[7, 14, 21, 30].map((n) => <option key={n} value={n}>{n} dias</option>)}</select>
          </label>
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'end' }}><input type="checkbox" checked={fim} onChange={(e) => setFim(e.target.checked)} /> Incluir sábado e domingo</label>
        </div>
        {modo === 'faixas' || !gestao ? <>
        <div style={{ flexShrink: 0, minHeight: 150, maxHeight: '38vh', overflowY: 'auto', marginTop: 12, borderTop: '1px solid var(--line)' }}>
          {consulta.erro && <div className="vazio" role="alert" style={{ color: 'var(--red-ink, #c0392b)' }}>Não consegui carregar a agenda ({consulta.erro}). Não confie nos horários abaixo.</div>}
          {!consulta.dados && !consulta.erro && <div className="vazio">Carregando a agenda…</div>}
          {consulta.dados && !horas.length && <div className="vazio">Nenhum horário livre com esses filtros.</div>}
          {horas.map(({ d, hs }) => (
            <div key={+d} style={{ padding: '8px 0', borderBottom: '1px solid var(--line2)' }}>
              <b style={{ textTransform: 'capitalize' }}>{DIAS_LONGOS[d.getDay()]}, {dm(d)}</b>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {hs.map((h) => <button type="button" key={h.id} aria-pressed={escolhida(h.id)} className={'btn peq ' + (escolhida(h.id) ? '' : 'sec')} style={escolhida(h.id) ? { background: '#12B76A', color: '#04210F', borderColor: '#12B76A' } : undefined} onClick={() => setMarcados({ ...marcados, [h.id]: !escolhida(h.id) })}>{horaTxt(minutos(h.ini))}</button>)}
              </div>
            </div>
          ))}
        </div>
        {gestao && <div className="sub" style={{ marginTop: 8 }}>Toque nos horários que quer enviar: ficam em verde. Só esses vão na mensagem. Escolhidos: <b>{total}</b></div>}
        {aviso && <div className="sub" role="status" style={{ marginTop: 8 }}>{aviso}</div>}
        <div className="acoes">
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          {gestao && <button className="btn sec" onClick={compartilhar} disabled={!total}>Compartilhar</button>}
          {gestao && <button className="btn" onClick={copiar} disabled={!total}>Copiar ({total})</button>}
        </div>
        </> : <>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10, marginTop: 10 }}>
          {salaAlvo ? <label className="campo">Serviço
            <select value={tipoServ} onChange={(e) => { setTipoServ(e.target.value); setAssunto(SERVICOS.find(([v]) => v === e.target.value)?.[1] || 'Serviço'); setLink('') }}>{SERVICOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          </label> : <label className="campo">Assunto<input value={assunto} onChange={(e) => { setAssunto(e.target.value); setLink('') }} maxLength={60} /></label>}
          {!salaAlvo && <label className="campo">Formato
            <select value={formato} onChange={(e) => { setFormato(e.target.value); setLink('') }}>
              <option value="online">Online</option><option value="presencial">Presencial</option><option value="tanto_faz">Cliente escolhe</option>
            </select>
          </label>}
        </div>
        {!salaAlvo && formato !== 'presencial' && <label className="campo" style={{ marginTop: 8 }}>Link da videochamada (opcional)<input value={linkChamada} onChange={(e) => { setLinkChamada(e.target.value); setLink('') }} placeholder="Cole o link do Meet, Zoom ou WhatsApp" inputMode="url" maxLength={300} /></label>}
        {!salaAlvo && formato === 'online' && <div className="sub" style={{ marginTop: 6 }}>Online reserva só o seu horário, sem ocupar sala. Aparece no calendário como "{assunto} online".</div>}
        {salaAlvo && <div className="sub" style={{ marginTop: 6 }}>O cliente escolhe o horário e o pedido entra na agenda do {salaAlvo.nome} como pré-reserva. Só vale depois que a gestão confirmar.</div>}
        <div className="sub" style={{ marginTop: 10 }}>Toque nos horários que quer oferecer (até 8). Escolhidos: <b>{exatos.length}</b></div>
        <div style={{ flexShrink: 0, minHeight: 150, maxHeight: '34vh', overflowY: 'auto', marginTop: 6, borderTop: '1px solid var(--line)' }}>
          {!chips.length && <div className="vazio">Nenhum horário livre com esses filtros.</div>}
          {chips.map(({ d, hs }) => (
            <div key={+d} style={{ padding: '8px 0', borderBottom: '1px solid var(--line2)' }}>
              <b style={{ textTransform: 'capitalize' }}>{DIAS_LONGOS[d.getDay()]}, {dm(d)}</b>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {hs.map((h) => { const iso = h.toISOString(); const on = exatos.includes(iso); return <button type="button" key={iso} aria-pressed={on} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => alterna(iso)}>{horaTxt(minutos(h))}</button> })}
              </div>
            </div>
          ))}
        </div>
        {aviso && <div className="sub" role="status" style={{ marginTop: 8 }}>{aviso}</div>}
        {link && <div className="card" style={{ marginTop: 10, background: 'var(--green-soft)', border: '1px solid var(--green-ink)' }}>
          <b>Link pronto</b>
          <div className="sub" style={{ wordBreak: 'break-all', whiteSpace: 'normal', userSelect: 'all' }}>{link}</div>
          <div className="acoes" style={{ marginTop: 8 }}>
            <button className="btn sec peq" onClick={() => copiarLink(link)}>Copiar só o link</button>
            <button className="btn peq" onClick={() => copiarLink(msgLink())}>Copiar mensagem com o link</button>
          </div>
        </div>}
        {!!ofertas.length && <div style={{ marginTop: 10 }}>
          <div className="sub">Links enviados</div>
          {ofertas.map((x) => <div key={x.id} className="sub" style={{ whiteSpace: 'normal' }}>
            {x.titulo} · {x.status === 'escolhida' ? <b style={{ color: 'var(--green-ink)' }}>{x.escolha?.nome} escolheu {new Date(x.escolha?.inicio).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</b> : x.status === 'cancelada' ? 'cancelado' : new Date(x.expira_em) < new Date() ? 'expirado' : 'aguardando resposta'}
            {x.status === 'aberta' && new Date(x.expira_em) >= new Date() && <button type="button" className="btn sec peq" style={{ marginLeft: 8 }} onClick={() => supabase.from('ofertas_horario').update({ status: 'cancelada' }).eq('id', x.id)}>Cancelar link</button>}
          </div>)}
        </div>}
        <div className="acoes">
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          <button className="btn" onClick={gerarLink} disabled={criando || !exatos.length}>{criando ? 'Gerando…' : `Gerar link (${exatos.length})`}</button>
        </div>
        </>}
      </div>
    </div>
  )
}
