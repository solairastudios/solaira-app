import { useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { addDias } from '../util'

const DIAS_LONGOS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const DURACOES = [[1, '1 hora'], [1.5, '1h30'], [2, '2 horas'], [3, '3 horas'], [4, '4 horas'], [6, '6 horas']]
const horaTxt = (m) => { const h = Math.floor(m / 60), mm = m % 60; return String(h).padStart(2, '0') + 'h' + (mm ? String(mm).padStart(2, '0') : '') }
const dm = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`

// Horários livres para passar ao cliente: escolhe o espaço (ou a agenda pessoal), a duração e copia.
export default function HorariosLivres({ espacos = [], onFechar }) {
  const { perfil } = useSessao()
  const salas = espacos.filter((e) => e.tipo === 'sala' && !e.nome?.startsWith('Estúdio inteiro'))
  const [onde, setOnde] = useState('') // id da sala ou 'eu'
  const [dur, setDur] = useState(2)
  const [de, setDe] = useState(9)
  const [ate, setAte] = useState(18)
  const [dias, setDias] = useState(14)
  const [fim, setFim] = useState(false)
  const [marcados, setMarcados] = useState({})
  const [aviso, setAviso] = useState('')
  const alvo = onde || salas[0]?.id || ''
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  const limite = addDias(hoje, dias + 1)
  const jobs = useDados(() => supabase.from('jobs').select('id,inicio,fim,montagem_inicio,espaco_id,salas_extras,equipe_toda,tipo,job_equipe(perfil_id)')
    .neq('status', 'cancelado').lt('inicio', limite.toISOString()).gt('fim', new Date().toISOString()), ['jobs'], [dias]).dados || []

  const ocupa = (j) => {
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

  const minutos = (d) => d.getHours() * 60 + d.getMinutes()
  const escolhida = (id) => marcados[id] !== false
  const texto = () => {
    const linhas = lista.map(({ d, janelas }) => {
      const js = janelas.filter((j) => escolhida(j.id)).map((j) => `${horaTxt(minutos(j.ini))} às ${horaTxt(minutos(j.fim))}`)
      return js.length ? `• ${DIAS_LONGOS[d.getDay()]}, ${dm(d)}: ${js.join(' e ')}` : null
    }).filter(Boolean)
    if (!linhas.length) return ''
    return `Olá! Estes são os horários que tenho disponíveis (mínimo de ${DURACOES.find(([v]) => v === dur)?.[1] || dur + ' h'}):\n\n${linhas.join('\n')}\n\nMe diga qual prefere que eu já deixo reservado.`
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
  const total = lista.reduce((s, x) => s + x.janelas.filter((j) => escolhida(j.id)).length, 0)

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" style={{ width: 'min(560px, 100%)' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Horários livres">
        <div className="sub">Para passar ao cliente</div>
        <h2>Horários livres</h2>
        <div className="grade-form" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label className="campo">Onde
            <select value={alvo} onChange={(e) => setOnde(e.target.value)}>
              {salas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
              <option value="eu">Minha agenda</option>
            </select>
          </label>
          <label className="campo">Duração mínima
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
        <div style={{ maxHeight: '38vh', overflowY: 'auto', marginTop: 12, borderTop: '1px solid var(--line)' }}>
          {!lista.length && <div className="vazio">Nenhum horário livre com esses filtros.</div>}
          {lista.map(({ d, janelas }) => (
            <div key={+d} style={{ padding: '8px 0', borderBottom: '1px solid var(--line2)' }}>
              <b style={{ textTransform: 'capitalize' }}>{DIAS_LONGOS[d.getDay()]}, {dm(d)}</b>
              {janelas.map((j) => (
                <label key={j.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}>
                  <input type="checkbox" checked={escolhida(j.id)} onChange={(e) => setMarcados({ ...marcados, [j.id]: e.target.checked })} />
                  {horaTxt(minutos(j.ini))} às {horaTxt(minutos(j.fim))}
                </label>
              ))}
            </div>
          ))}
        </div>
        {aviso && <div className="sub" role="status" style={{ marginTop: 8 }}>{aviso}</div>}
        <div className="acoes">
          <button className="btn sec" onClick={onFechar}>Fechar</button>
          <button className="btn sec" onClick={compartilhar} disabled={!total}>Compartilhar</button>
          <button className="btn" onClick={copiar} disabled={!total}>Copiar ({total})</button>
        </div>
      </div>
    </div>
  )
}
