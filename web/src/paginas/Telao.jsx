import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { addDias, dataCurta, dataLonga, DIAS, hora, iniciais, mesmoDia } from '../util'
import { useAlertas } from './Inicio'
import { useOnline } from '../componentes/Online'
import { Conquistas, Metas } from '../componentes/Conquistas'

const H0 = 8, H1 = 22

function tingir(hex, a) {
  const n = parseInt((hex || '#9AA3AF').slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

export default function Telao() {
  const [agora, setAgora] = useState(new Date())
  const [i, setI] = useState(0)
  useEffect(() => { const t = setInterval(() => { setAgora(new Date()); setI((x) => x + 1) }, 8000); return () => clearInterval(t) }, [])

  const hoje0 = new Date(agora); hoje0.setHours(0, 0, 0, 0)
  const fimSemana = addDias(hoje0, 7)
  const dia0 = hoje0.toDateString()
  const espacos = (useDados(() => supabase.from('espacos').select('*').order('ordem'), ['espacos']).dados || []).filter((e) => e.tipo !== 'pessoal')
  const jobs = useDados(() => supabase.from('jobs').select('*').neq('status', 'cancelado').lt('inicio', fimSemana.toISOString()).gt('fim', hoje0.toISOString()).order('inicio'), ['jobs'], [dia0]).dados || []
  const ordens = useDados(() => supabase.from('tarefas').select('*, responsavel:responsavel_id(nome,cor)').in('status', ['a_fazer', 'fazendo', 'aguardando']).lt('prazo', addDias(hoje0, 1).toISOString()).order('prazo').limit(5), ['tarefas'], [dia0]).dados || []
  const cartoes = useDados(() => supabase.from('cartoes').select('*').order('numero'), ['cartoes']).dados || []
  const { alertas } = useAlertas()
  const online = useOnline()
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor,papel').eq('ativo', true).order('nome'), ['perfis']).dados || []
  const onlineLista = pessoas.filter((p) => online[p.id] && !['telao','cliente','parceiro'].includes(p.papel))
  const a = alertas[i % Math.max(1, alertas.length)]

  const hojeJobs = jobs.filter((j) => new Date(j.inicio) < addDias(hoje0, 1))
  const proximos = Array.from({ length: 6 }, (_, k) => addDias(hoje0, k + 1)).map((d) => ({ d, jobs: jobs.filter((j) => j.tipo !== 'pessoal' && espacos.some((e) => e.id === j.espaco_id || !j.espaco_id) && mesmoDia(new Date(j.inicio), d)) }))
  const pct = (d) => Math.max(0, Math.min(100, ((d.getHours() + d.getMinutes() / 60) - H0) / (H1 - H0) * 100))

  return (
    <div style={{ height: '100vh', overflow: 'hidden', background: '#07080A', padding: '1.4vh 1.6vw', display: 'flex', flexDirection: 'column', gap: '1.2vh', fontSize: 'clamp(10px, min(0.85vw, 1.45vh), 22px)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 14, textDecoration: 'none' }}>
          <span style={{ width: '3em', height: '3em', borderRadius: '.9em', border: '1.5px solid var(--ink)', color: 'var(--ink)', borderRadius: '50%', fontWeight: 800, fontSize: '1.4em', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>S</span>
          <div><div style={{ fontSize: '1.7em', fontWeight: 900 }}>Solaira Studios</div><div style={{ color: '#6A7280', fontWeight: 600 }}>Planner do estúdio · todo mundo por dentro</div></div>
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5em' }}>
          {!!onlineLista.length && <div style={{ display: 'flex', alignItems: 'center', gap: '.4em' }}><span style={{ color: '#5FD3A8', fontWeight: 800, fontSize: '.8em', letterSpacing: 1 }}>ONLINE</span>{onlineLista.map((p) => <span key={p.id} className="av" title={p.nome} style={{ width: '2.2em', height: '2.2em', fontSize: '.85em', background: p.cor || '#6B7280', boxShadow: '0 0 0 2px #12B76A' }}>{iniciais(p.nome)}</span>)}</div>}
          <div style={{ fontSize: '1.8em', fontWeight: 800 }}>{dataLonga(agora)}</div>
          <div style={{ background: '#151A21', color: '#fff', borderRadius: '.5em', padding: '.15em .5em', fontSize: '2.6em', fontWeight: 800 }}>{agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</div>
        </div>
      </div>

      {a && (
        <div className="alerta" style={{ borderRadius: '1.2em', padding: '1em 1.4em', fontSize: '1.2em' }}>
          <span className="tag" style={{ fontSize: '.8em' }}>{a.tag}</span>
          <div style={{ flex: 1 }}><b style={{ fontSize: '1.3em' }}>{a.titulo}</b><div style={{ opacity: .92 }}>{a.sub}</div></div>
          {alertas.length > 1 && <span style={{ fontWeight: 700 }}>{(i % alertas.length) + 1} de {alertas.length}</span>}
        </div>
      )}

      <div style={{ display: 'flex', gap: '1.2vw', flex: 1, minHeight: 0 }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1.2vh', minWidth: 0, minHeight: 0 }}>
          <div className="card" style={{ borderRadius: '1.4em', padding: '1.2em 1.4em' }}>
            <h2 style={{ fontSize: '1.4em' }}>Hoje no estúdio</h2>
            <div style={{ display: 'flex', paddingLeft: '9em', color: '#8A919C', fontWeight: 600, fontSize: '.85em' }}>
              {Array.from({ length: H1 - H0 }, (_, k) => <div key={k} style={{ flex: 1 }}>{H0 + k}h</div>)}
            </div>
            <div style={{ position: 'relative' }}>
              {espacos.map((e) => (
                <div key={e.id} style={{ display: 'flex', height: '3.3em', borderTop: '1px solid var(--line2)' }}>
                  <div style={{ width: '9em', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><b style={{ color: e.cor, fontSize: '1.1em' }}>{e.nome}</b><span style={{ color: '#6A7280', fontSize: '.8em' }}>{e.formacao_padrao || ''}</span></div>
                  <div style={{ position: 'relative', flex: 1 }}>
                    {hojeJobs.filter((j) => j.espaco_id === e.id || (j.salas_extras || []).includes(e.id)).map((j) => {
                      const ini = new Date(j.inicio) < hoje0 ? hoje0 : new Date(j.inicio)
                      const fim = new Date(j.fim) > addDias(hoje0, 1) ? addDias(hoje0, 1) : new Date(j.fim)
                      const l = pct(ini), w = Math.max(4, (fim.getDate() !== ini.getDate() ? 100 : pct(fim)) - l)
                      return (
                        <div key={j.id} style={{ position: 'absolute', top: '.45em', bottom: '.45em', left: l + '%', width: w + '%', borderRadius: '.7em', padding: '.4em .7em', background: tingir(e.cor, .16), border: '1px solid ' + tingir(e.cor, .5), overflow: 'hidden', zIndex: 2 }}>
                          <b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{j.titulo}</b>
                          <span style={{ fontSize: '.82em', color: 'var(--muted2)' }}>{hora(j.inicio)}–{hora(j.fim)}{j.local_externo ? ' · ' + j.local_externo : ''}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
              {agora.getHours() >= H0 && agora.getHours() < H1 && <div style={{ position: 'absolute', top: 0, bottom: 0, left: `calc(9em + (100% - 9em) * ${pct(agora) / 100})`, width: 3, background: '#D92D20', zIndex: 1 }} />}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.2vw' }}><Metas grande /><Conquistas grande limite={3} /></div>
          <div className="card" style={{ borderRadius: '1.4em', padding: '1em 1.4em', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <h2 style={{ fontSize: '1.4em' }}>Próximos dias</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: '.8em' }}>
              {proximos.map(({ d, jobs: js }) => (
                <div key={d} style={{ background: js.some((j) => j.equipe_toda) ? '#2A1E14' : 'var(--soft)', color: js.some((j) => j.equipe_toda) ? '#fff' : undefined, borderRadius: '1em', padding: '.9em' }}>
                  <div style={{ fontSize: '.8em', fontWeight: 800, letterSpacing: 1, color: js.some((j) => j.equipe_toda) ? '#F2B27A' : '#6A7280' }}>{DIAS[d.getDay()]} {d.getDate()}</div>
                  {!js.length && <div style={{ color: '#8A919C', marginTop: 6 }}>livre</div>}
                  {js.slice(0, 3).map((j) => <div key={j.id} style={{ marginTop: 6 }}><b>{j.titulo}</b><div style={{ fontSize: '.85em', opacity: .8 }}>{hora(j.inicio)}{j.equipe_toda ? ' · EQUIPE TODA' : ''}</div></div>)}
                  {js.length > 3 && <div style={{ fontSize: '.85em', opacity: .7, marginTop: 4 }}>+{js.length - 3}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ width: '30%', display: 'flex', flexDirection: 'column', gap: '1.2vh', minHeight: 0 }}>
          <div className="card" style={{ borderRadius: '1.4em', padding: '1em 1.4em', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <h2 style={{ fontSize: '1.4em' }}>Ordens do dia</h2>
            {!ordens.length && <div className="vazio">Tudo em dia.</div>}
            {ordens.map((t) => {
              const atrasada = new Date(t.prazo) < agora
              return (
                <div key={t.id} style={{ display: 'flex', gap: '.8em', padding: '.7em 0', borderTop: '1px solid var(--line2)' }}>
                  <span className="av" style={{ width: '2.4em', height: '2.4em', background: t.responsavel?.cor || '#9AA3AF', fontSize: '.95em' }}>{iniciais(t.responsavel?.nome || '?')}</span>
                  <div><b>{t.responsavel?.nome || 'Sem responsável'}</b><div><span className={'pill ' + (atrasada ? 'p-red' : 'p-amb')} style={{ marginRight: 6 }}>{atrasada ? 'ATRASADO' : 'HOJE'}</span>{t.titulo}</div><div style={{ color: '#6A7280', fontSize: '.85em' }}>prazo {dataCurta(t.prazo)} {hora(t.prazo)}</div></div>
                </div>
              )
            })}
          </div>
          <div className="card" style={{ borderRadius: '1.4em', padding: '1.2em 1.4em' }}>
            <h2 style={{ fontSize: '1.4em' }}>Cartões de memória</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '.5em' }}>
              {cartoes.map((c) => {
                const s = { livre: ['rgba(18,183,106,.14)', '#5FD3A8', 'livre'], em_uso: ['rgba(247,144,9,.16)', '#FDB462', 'em uso'], sem_backup: ['#D92D20', '#fff', 'sem backup'], backup_conferido: ['rgba(76,125,240,.18)', '#9DB8FF', 'liberar'] }[c.status] || ['#eee', '#333', c.status]
                return <div key={c.id} style={{ background: s[0], color: s[1], borderRadius: '.8em', padding: '.4em', textAlign: 'center' }}><b style={{ fontSize: '1.15em' }}>{c.numero}</b><div style={{ fontSize: '.75em', fontWeight: 700 }}>{s[2]}</div></div>
              })}
            </div>
            {!cartoes.length && <div className="vazio">Cadastre os cartões em Backups.</div>}
          </div>
        </div>
      </div>
    </div>
  )
}
