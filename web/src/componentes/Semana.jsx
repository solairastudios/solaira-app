import { Fragment } from 'react'
import { addDias, DIAS, hora, mesmoDia } from '../util'

const H0 = 7, H1 = 23, PX = 36 // 07h às 23h, 36px por hora

function tingir(hex, a) {
  const n = parseInt((hex || '#9AA3AF').slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

export default function Semana({ inicio, jobs = [], tarefas = [], espacos = [], onJob, onNovo }) {
  const dias = Array.from({ length: 7 }, (_, i) => addDias(inicio, i))
  const hoje = new Date()
  const corDe = (id) => espacos.find((e) => e.id === id)?.cor || '#D9488A'
  const nomeDe = (id) => espacos.find((e) => e.id === id)?.nome || ''
  const naSala = (j) => espacos.find((e) => e.id === j.espaco_id)?.tipo === 'sala'
  const altura = (H1 - H0) * PX
  const pos = (d) => Math.max(0, Math.min(altura, ((d.getHours() + d.getMinutes() / 60) - H0) * PX))

  return (
    <div className="semana"><div className="semana-int">
      <div className="sem-cab">
        <span />
        {dias.map((d) => (
          <div key={d} style={{ padding: '6px 0' }}>
            {DIAS[d.getDay()]}{' '}
            <span style={mesmoDia(d, hoje) ? { display: 'inline-flex', width: 24, height: 24, borderRadius: '50%', background: '#F4F2EE', color: '#0B0C0E', alignItems: 'center', justifyContent: 'center' } : { color: 'var(--ink)' }}>{d.getDate()}</span>
          </div>
        ))}
      </div>
      <div className="sem-corpo">
        <div className="horas">{Array.from({ length: H1 - H0 }, (_, i) => <span key={i} style={{ height: PX }}>{H0 + i}h</span>)}</div>
        {dias.map((d) => {
          const doDia = jobs.filter((j) => mesmoDia(new Date(j.inicio), d) || (new Date(j.inicio) < d && new Date(j.fim) > d))
          const tarefasDia = tarefas.filter((t) => t.prazo && mesmoDia(new Date(t.prazo), d) && t.status !== 'feita' && t.status !== 'cancelada')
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
              {doDia.map((j) => {
                const ini = new Date(j.inicio), fim = new Date(j.fim)
                const top = mesmoDia(ini, d) ? pos(ini) : 0
                const bot = mesmoDia(fim, d) ? pos(fim) : altura
                const cor = corDe(j.espaco_id)
                const pes = j.meu === false || j.tipo === 'pessoal' || espacos.find((e) => e.id === j.espaco_id)?.tipo === 'pessoal'
                const mont = j.montagem_inicio && mesmoDia(new Date(j.montagem_inicio), d) ? new Date(j.montagem_inicio) : null
                return (<Fragment key={j.id}>
                  {mont && mont < ini && !pes && <div key={j.id + 'm'} className="ev ev-bloq" onClick={() => onJob?.(j)} title={naSala(j) ? `Sala bloqueada desde ${hora(mont)} para montagem · ${j.titulo}` : `Montagem a partir de ${hora(mont)} · ${j.titulo}`} style={{ top: pos(mont), height: Math.max(20, top - pos(mont) - 2), background: `repeating-linear-gradient(135deg, ${tingir(cor, .22)} 0 7px, ${tingir(cor, .08)} 7px 14px)`, borderColor: tingir(cor, .7), borderStyle: 'dashed', color: 'var(--ink)', cursor: 'pointer' }}><b style={{ whiteSpace: 'normal' }}>{naSala(j) ? '🔒 ' : ''}Montagem {hora(mont)}{naSala(j) ? ' · sala bloqueada' : ''}</b></div>}
                  <div key={j.id} className="ev" onClick={(e) => { e.stopPropagation(); onJob?.(j) }}
                    style={pes ? { top, height: Math.max(22, bot - top - 2), background: 'transparent', borderColor: 'var(--line)', borderStyle: 'dotted', color: 'var(--muted)', fontSize: 11 } : { top, height: Math.max(22, bot - top - 2), background: tingir(cor, .14), borderColor: tingir(cor, .55), color: 'var(--ink)' }}>
                    {pes ? <span style={{ display: 'block' }}>{j.titulo}</span> : <b>{j.titulo}</b>}
                    {!pes && j.de_parceiro && <span style={{ display: 'block', fontSize: 11, color: 'var(--muted2)' }}>🤝 {j.produtora}</span>}
                    <span style={{ color: 'var(--muted2)' }}>{hora(j.inicio)} · {j.local_externo || nomeDe(j.espaco_id)}{(j.salas_extras || []).length ? ' +' + j.salas_extras.length + ' sala' + (j.salas_extras.length > 1 ? 's' : '') : ''}</span>
                    {j.equipe_toda && <div><span className="pill" style={{ background: '#D9488A', color: '#fff', marginTop: 3 }}>EQUIPE TODA</span></div>}
                    {j.status === 'aguardando_aprovacao' && <div><span className="pill p-amb" style={{ marginTop: 3 }}>AGUARDANDO APROVAÇÃO</span></div>}
                  </div>
                </Fragment>)
              })}
              {tarefasDia.map((t) => (
                <div key={t.id} className="ev" style={{ top: pos(new Date(t.prazo)), height: 22, color: '#F2D57A', borderColor: 'rgba(232,197,71,.6)', borderStyle: 'dashed', background: 'repeating-linear-gradient(135deg,rgba(232,197,71,.16) 0 7px,rgba(232,197,71,.07) 7px 14px)' }}>
                  <b>{t.titulo}</b>
                </div>
              ))}
              {mesmoDia(d, hoje) && hoje.getHours() >= H0 && hoje.getHours() < H1 && <div className="agora" style={{ top: pos(hoje) }} />}
            </div>
          )
        })}
      </div>
    </div></div>
  )
}
