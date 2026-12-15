import { addDias, DIAS, hora, mesmoDia } from '../util'

const H0 = 7, H1 = 23, PX = 36 // 07h às 23h, 36px por hora
const PESO = { 1: 1, 2: 1.7, 3: 2.3 } // quanto o dia alarga quando tem coisa ao mesmo tempo

function tingir(hex, a) {
  const n = parseInt((hex || '#9AA3AF').slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

// Divide em colunas o que acontece no mesmo horário, para um ficar do lado do outro
export function emColunas(caixas) {
  const ord = [...caixas].sort((a, b) => a.top - b.top || a.bot - b.bot)
  const grupos = []
  let grupo = [], fins = [], fimGrupo = -1
  for (const c of ord) {
    if (grupo.length && c.top >= fimGrupo) { grupos.push(grupo); grupo = []; fins = [] }
    let i = fins.findIndex((f) => f <= c.top)
    if (i === -1) { i = fins.length; fins.push(c.bot) } else fins[i] = c.bot
    c.col = i
    grupo.push(c)
    fimGrupo = Math.max(fimGrupo, c.bot)
  }
  if (grupo.length) grupos.push(grupo)
  for (const g of grupos) {
    const n = Math.max(...g.map((c) => c.col)) + 1
    for (const c of g) c.n = n
  }
  return ord
}

const larg = (c) => ({
  left: `calc(3px + ${c.col} * (100% - 6px) / ${c.n})`,
  width: `calc((100% - 6px) / ${c.n} - ${c.n > 1 ? 2 : 0}px)`,
})

export default function Semana({ inicio, jobs = [], tarefas = [], espacos = [], onJob, onNovo, onDia }) {
  const dias = Array.from({ length: 7 }, (_, i) => addDias(inicio, i))
  const hoje = new Date()
  const corDe = (id) => espacos.find((e) => e.id === id)?.cor || '#D9488A'
  const nomeDe = (id) => espacos.find((e) => e.id === id)?.nome || ''
  const naSala = (j) => espacos.find((e) => e.id === j.espaco_id)?.tipo === 'sala'
  const altura = (H1 - H0) * PX
  const pos = (d) => Math.max(0, Math.min(altura, ((d.getHours() + d.getMinutes() / 60) - H0) * PX))

  // Monta cada dia antes de desenhar, para saber quantas colunas ele precisa
  const porDia = dias.map((d) => {
    const doDia = jobs.filter((j) => mesmoDia(new Date(j.inicio), d) || (new Date(j.inicio) < d && new Date(j.fim) > d))
    const tarefasDia = tarefas.filter((t) => t.prazo && mesmoDia(new Date(t.prazo), d) && t.status !== 'feita' && t.status !== 'cancelada')
    // Cada evento é uma faixa. A montagem dele entra na MESMA faixa, logo acima,
    // para não roubar uma coluna de quem está acontecendo junto.
    const faixas = []
    for (const j of doDia) {
      const ini = new Date(j.inicio), fim = new Date(j.fim)
      const top = mesmoDia(ini, d) ? pos(ini) : 0
      const bot = Math.max(top + 22, mesmoDia(fim, d) ? pos(fim) : altura)
      const pes = j.meu === false || j.tipo === 'pessoal' || espacos.find((e) => e.id === j.espaco_id)?.tipo === 'pessoal'
      const mont = j.montagem_inicio && mesmoDia(new Date(j.montagem_inicio), d) ? new Date(j.montagem_inicio) : null
      const temMont = mont && mont < ini && !pes
      faixas.push({ j, pes, top: temMont ? pos(mont) : top, bot, evTop: top, mont: temMont ? mont : null })
    }
    for (const t of tarefasDia) faixas.push({ t, top: pos(new Date(t.prazo)), bot: pos(new Date(t.prazo)) + 22 })
    emColunas(faixas)
    const caixas = []
    for (const f of faixas) {
      if (f.t) { caixas.push({ ...f, tipo: 'tarefa' }); continue }
      if (f.mont) caixas.push({ tipo: 'montagem', j: f.j, mont: f.mont, top: f.top, bot: Math.max(f.top + 20, f.evTop), col: f.col, n: f.n })
      caixas.push({ tipo: 'job', j: f.j, pes: f.pes, top: f.evTop, bot: f.bot, col: f.col, n: f.n })
    }
    return { d, caixas, colunas: Math.max(1, ...faixas.map((f) => f.n || 1)) }
  })
  // o dia que tem mais coisa ao mesmo tempo fica mais largo
  const grade = '44px ' + porDia.map((x) => PESO[Math.min(x.colunas, 3)] + 'fr').join(' ')

  return (
    <div className="semana"><div className="semana-int">
      <div className="sem-cab" style={{ gridTemplateColumns: grade }}>
        <span />
        {dias.map((d) => (
          <div key={d} style={{ padding: '6px 0', cursor: onDia ? 'pointer' : undefined }} role={onDia ? 'button' : undefined} tabIndex={onDia ? 0 : undefined} title={onDia ? 'Ver tudo deste dia' : undefined} onClick={() => onDia?.(d)} onKeyDown={(e) => { if (e.key === 'Enter') onDia?.(d) }}>
            {DIAS[d.getDay()]}{' '}
            <span style={mesmoDia(d, hoje) ? { display: 'inline-flex', width: 24, height: 24, borderRadius: '50%', background: '#F4F2EE', color: '#0B0C0E', alignItems: 'center', justifyContent: 'center' } : { color: 'var(--ink)' }}>{d.getDate()}</span>
          </div>
        ))}
      </div>
      <div className="sem-corpo" style={{ gridTemplateColumns: grade }}>
        <div className="horas">{Array.from({ length: H1 - H0 }, (_, i) => <span key={i} style={{ height: PX }}>{H0 + i}h</span>)}</div>
        {porDia.map(({ d, caixas }) => {

          return (
            <div key={d} className={'dia' + (mesmoDia(d, hoje) ? ' hoje' : '')} style={{ height: altura, cursor: onNovo ? 'copy' : undefined }}
              title={onNovo ? 'Clique para agendar neste horário' : undefined}
              onClick={(e) => {
                if (!onNovo || e.target !== e.currentTarget) return
                const y = e.nativeEvent.offsetY
                const h = Math.floor(H0 + y / PX)
                const ini = new Date(d); ini.setHours(h, 0, 0, 0)
                onNovo(ini)
              }}>
              {caixas.map((c) => {
                const estreito = c.n > 1
                if (c.tipo === 'montagem') {
                  const cor = corDe(c.j.espaco_id)
                  return <div key={c.j.id + 'm'} className={'ev ev-bloq' + (estreito ? ' ev-estreito' : '')} onClick={(e) => { e.stopPropagation(); onJob?.(c.j) }}
                    title={naSala(c.j) ? `Sala bloqueada desde ${hora(c.mont)} para montagem · ${c.j.titulo}` : `Montagem a partir de ${hora(c.mont)} · ${c.j.titulo}`}
                    style={{ ...larg(c), top: c.top, height: Math.max(20, c.bot - c.top - 2), background: `repeating-linear-gradient(135deg, ${tingir(cor, .22)} 0 7px, ${tingir(cor, .08)} 7px 14px)`, borderColor: tingir(cor, .7), borderStyle: 'dashed', color: 'var(--ink)', cursor: 'pointer' }}>
                    <b style={{ whiteSpace: 'normal' }}>Montagem {hora(c.mont)}{naSala(c.j) && !estreito ? ' · sala bloqueada' : ''}</b>
                  </div>
                }
                if (c.tipo === 'tarefa') {
                  return <div key={c.t.id} className={'ev' + (estreito ? ' ev-estreito' : '')} style={{ ...larg(c), top: c.top, height: 22, color: '#F2D57A', borderColor: 'rgba(232,197,71,.6)', borderStyle: 'dashed', background: 'repeating-linear-gradient(135deg,rgba(232,197,71,.16) 0 7px,rgba(232,197,71,.07) 7px 14px)' }}>
                    <b>{c.t.titulo}</b>
                  </div>
                }
                const { j, pes } = c
                const cor = corDe(j.espaco_id)
                const alt = Math.max(22, c.bot - c.top - 2)
                return <div key={j.id} className={'ev' + (estreito ? ' ev-estreito' : '')} onClick={(e) => { e.stopPropagation(); onJob?.(j) }}
                  title={`${hora(j.inicio)}–${hora(j.fim)} · ${j.titulo}${j.local_externo || nomeDe(j.espaco_id) ? ' · ' + (j.local_externo || nomeDe(j.espaco_id)) : ''}`}
                  style={pes
                    ? { ...larg(c), top: c.top, height: alt, background: 'transparent', borderColor: 'var(--line)', borderStyle: 'dotted', color: 'var(--muted)', fontSize: 11 }
                    : { ...larg(c), top: c.top, height: alt, background: tingir(cor, .16), borderColor: tingir(cor, .6), borderLeft: `3px solid ${cor}`, color: 'var(--ink)' }}>
                  {pes ? <span style={{ display: 'block' }}>{j.titulo}</span> : <b>{j.titulo}</b>}
                  {!pes && j.de_parceiro && alt > 40 && <span style={{ display: 'block', fontSize: 11, color: 'var(--muted2)' }}>Parceiro · {j.produtora}</span>}
                  <span style={{ color: 'var(--muted2)' }}>{hora(j.inicio)}{estreito ? '' : ` · ${j.local_externo || nomeDe(j.espaco_id)}${(j.salas_extras || []).length ? ' +' + j.salas_extras.length + ' sala' + (j.salas_extras.length > 1 ? 's' : '') : ''}`}</span>
                  {j.equipe_toda && alt > 56 && !estreito && <div><span className="pill" style={{ background: '#D9488A', color: '#fff', marginTop: 3 }}>EQUIPE TODA</span></div>}
                  {j.status === 'aguardando_aprovacao' && alt > 56 && !estreito && <div><span className="pill p-amb" style={{ marginTop: 3 }}>AGUARDANDO APROVAÇÃO</span></div>}
                </div>
              })}
              {mesmoDia(d, hoje) && hoje.getHours() >= H0 && hoje.getHours() < H1 && <div className="agora" style={{ top: pos(hoje) }} />}
            </div>
          )
        })}
      </div>
    </div></div>
  )
}
