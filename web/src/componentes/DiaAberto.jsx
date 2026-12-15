import { supabase } from '../supabase'
import { useDados } from '../dados'
import { DIAS, MESES, hora } from '../util'

const mesmoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

// Janela com tudo o que acontece em um dia: eventos e tarefas, em ordem de horário
export default function DiaAberto({ dia, jobs = [], espacos = [], parceiro, onJob, onNovo, onSemana, onFechar }) {
  const ini = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate())
  const fim = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1)
  const tarefas = useDados(
    () => parceiro ? Promise.resolve({ data: [] }) : supabase.from('tarefas').select('id,titulo,prazo,status,perfis:responsavel_id(nome)').gte('prazo', ini.toISOString()).lt('prazo', fim.toISOString()).not('status', 'in', '(feita,cancelada)').order('prazo'),
    ['tarefas'], [ini.getTime(), !!parceiro]).dados || []

  const eventos = jobs
    .filter((j) => !j.especial && j.tipo !== 'pessoal' && new Date(j.inicio) < fim && new Date(j.fim) > ini)
    .sort((a, b) => new Date(a.inicio) - new Date(b.inicio))
  const marcos = jobs.filter((j) => j.especial && new Date(j.inicio) < fim && new Date(j.fim) > ini)
  const nada = !eventos.length && !marcos.length && !tarefas.length

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" role="dialog" aria-label="Compromissos do dia" style={{ width: 'min(520px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="sub">{DIAS[dia.getDay()]}{mesmoDia(dia, new Date()) ? ' · hoje' : ''}</div>
        <h2 style={{ marginTop: 0 }}>{dia.getDate()} de {MESES[dia.getMonth()]}</h2>
        {nada && <div className="vazio">Nada marcado para este dia.</div>}
        {marcos.map((m) => <button type="button" key={m.id} className="dia-item" onClick={() => onJob?.(m)}><span className="dia-hora">dia todo</span><span style={{ flex: 1 }}><b>{m.titulo}</b></span></button>)}
        {eventos.map((j) => {
          const esp = espacos.find((e) => e.id === j.espaco_id)
          const extras = (j.salas_extras || []).map((x) => espacos.find((e) => e.id === x)?.nome).filter(Boolean)
          const comecaAntes = new Date(j.inicio) < ini
          const terminaDepois = new Date(j.fim) > fim
          return (
            <button type="button" key={j.id} className="dia-item" style={{ borderLeft: `4px solid ${esp?.cor || '#D9488A'}` }} onClick={() => { onFechar(); onJob?.(j) }}>
              <span className="dia-hora">{comecaAntes ? 'desde ontem' : hora(j.inicio)}{terminaDepois ? '' : <><br /><small>até {hora(j.fim)}</small></>}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b>{j.titulo}</b>
                <span className="sub" style={{ display: 'block' }}>{j.local_externo || esp?.nome || ''}{extras.length ? ` · também usa ${extras.join(' e ')}` : ''}</span>
                {j.montagem_inicio && mesmoDia(new Date(j.montagem_inicio), dia) && <span className="sub" style={{ display: 'block' }}>Montagem a partir das {hora(j.montagem_inicio)}</span>}
                {j.equipe_toda && <span className="pill" style={{ background: '#D9488A', color: '#fff', marginTop: 4 }}>EQUIPE TODA</span>}
              </span>
            </button>
          )
        })}
        {!!tarefas.length && <div className="sub" style={{ marginTop: 12, fontWeight: 700 }}>Tarefas com prazo neste dia</div>}
        {tarefas.map((t) => (
          <div key={t.id} className="dia-item dia-tarefa">
            <span className="dia-hora">{hora(t.prazo)}</span>
            <span style={{ flex: 1, minWidth: 0 }}><b>{t.titulo}</b>{t.perfis?.nome && <span className="sub" style={{ display: 'block' }}>{t.perfis.nome}</span>}</span>
          </div>
        ))}
        <div className="acoes">
          <button type="button" className="btn sec" onClick={onFechar}>Fechar</button>
          <button type="button" className="btn sec" onClick={() => { onFechar(); onSemana(dia) }}>Ver a semana</button>
          <button type="button" className="btn" onClick={() => { onFechar(); const x = new Date(dia); x.setHours(9, 0, 0, 0); onNovo(x) }}>+ Agendar neste dia</button>
        </div>
      </div>
    </div>
  )
}
