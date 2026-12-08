import { supabase } from '../supabase'
import { useDados } from '../dados'
import { hora, iniciais } from '../util'
import Checklist from './Checklist'

const ST = { livre: ['livre', 'p-grn'], em_uso: ['em uso', 'p-amb'], sem_backup: ['NÃO FORMATAR', 'p-red'], backup_conferido: ['liberar', 'p-blu'] }
const MAT = { pendente: ['sem backup', 'p-red'], hd: ['no HD', 'p-blu'], drive: ['HD + Drive', 'p-grn'], entregue: ['entregue', 'p-gry'] }

export default function Hoje({ onJob }) {
  const ini = new Date(); ini.setHours(0, 0, 0, 0)
  const fim = new Date(ini); fim.setDate(fim.getDate() + 1)
  const jobs = useDados(() => supabase.from('jobs')
    .select('*, clientes(nome), espacos(nome,cor), job_equipe(perfil_id, perfis(nome,cor)), cartoes(numero,camera,status,responsavel_id), materiais(titulo,status,cartoes(numero))')
    .neq('status', 'cancelado').lt('inicio', fim.toISOString()).gt('fim', ini.toISOString()).order('inicio'),
  ['jobs', 'cartoes', 'materiais', 'job_equipe'], [ini.toDateString()]).dados || []

  const pessoais = jobs.filter((j) => j.tipo === 'pessoal')
  const trabalho = jobs.filter((j) => j.tipo !== 'pessoal')
  const linhaPessoal = pessoais.length > 0 && (
    <div className="sub" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <span style={{ fontWeight: 700 }}>Compromissos pessoais hoje:</span>
      {pessoais.map((j) => <button key={j.id} className="pill p-gry" style={{ border: 0, cursor: 'pointer', font: 'inherit', fontSize: 12 }} onClick={() => onJob?.(j)}>{j.titulo} · {hora(j.inicio)}–{hora(j.fim)}</button>)}
    </div>
  )
  if (!trabalho.length) return linhaPessoal || null

  return [linhaPessoal, ...trabalho.map((j) => {
    const cor = j.espacos?.cor || '#D9488A'
    const linhas = (j.necessidades || '').split('\n').filter(Boolean)
    return (
      <div key={j.id} className="card" style={{ padding: 0, overflow: 'hidden', borderColor: cor }}>
        <div style={{ background: 'linear-gradient(120deg, #1B1F27, #0E1015)', borderBottom: '1px solid var(--line)', color: '#fff', padding: '18px 22px', display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 12, letterSpacing: 2, fontWeight: 700, opacity: .7 }}>HOJE · {j.local_externo || j.espacos?.nome}</div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>{j.titulo}</div>
            {j.clientes?.nome && <div style={{ opacity: .8 }}>Cliente: {j.clientes.nome}</div>}
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {j.montagem_inicio && <div style={{ background: 'rgba(255,255,255,.1)', borderRadius: 12, padding: '8px 14px', textAlign: 'center' }}><div style={{ fontSize: 11, opacity: .7, fontWeight: 700 }}>CHEGADA / MONTAGEM</div><b style={{ fontSize: 22 }}>{hora(j.montagem_inicio)}</b></div>}
            <div style={{ background: '#F4F2EE', color: '#151A21', borderRadius: 12, padding: '8px 14px', textAlign: 'center' }}><div style={{ fontSize: 11, opacity: .7, fontWeight: 700 }}>INÍCIO</div><b style={{ fontSize: 22 }}>{hora(j.inicio)}</b></div>
            <div style={{ background: 'rgba(255,255,255,.1)', borderRadius: 12, padding: '8px 14px', textAlign: 'center' }}><div style={{ fontSize: 11, opacity: .7, fontWeight: 700 }}>FIM PREVISTO</div><b style={{ fontSize: 22 }}>{hora(j.fim)}</b></div>
            <button className="btn peq" style={{ alignSelf: 'center', background: 'var(--card)', color: '#151A21' }} onClick={() => onJob?.(j)}>Abrir</button>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18, padding: 20 }}>
          <div>
            <h2>O que vai acontecer</h2>
            {linhas.map((l, i) => <div key={i} style={{ fontSize: 13.5, padding: '5px 0', borderTop: i ? '1px solid var(--line2)' : 0 }}>{l}</div>)}
            {j.observacoes && <div className="sub" style={{ marginTop: 8 }}>{j.observacoes}</div>}
          </div>
          <div>
            <h2>Câmeras e cartões</h2>
            {!j.cartoes?.length && <div className="vazio">Nenhum cartão ligado a este evento.</div>}
            {(j.cartoes || []).sort((a, b) => a.numero.localeCompare(b.numero)).map((c) => (
              <div className="linha" key={c.numero}>
                <span className="pill p-gry" style={{ fontSize: 13 }}>{c.numero}</span>
                <span style={{ flex: 1, fontSize: 13.5 }}>{c.camera}</span>
                <span className={'pill ' + ST[c.status][1]}>{ST[c.status][0]}</span>
              </div>
            ))}
            {!!j.job_equipe?.length && <>
              <h2 style={{ marginTop: 14 }}>Equipe</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {j.job_equipe.map((e) => <span key={e.perfil_id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}><span className="av" style={{ width: 26, height: 26, fontSize: 11, background: e.perfis?.cor || '#9AA3AF' }}>{iniciais(e.perfis?.nome)}</span>{e.perfis?.nome}</span>)}
              </div>
            </>}
          </div>
          <div>
            <Checklist jobId={j.id} compacto />
          </div>
          <div>
            <h2>Material e backup</h2>
            {!j.materiais?.length && <div className="vazio">Nenhum material registrado.</div>}
            {(j.materiais || []).map((m, i) => (
              <div className="linha" key={i}>
                <span style={{ flex: 1, fontSize: 13.5 }}>{m.titulo}{m.cartoes?.numero ? ` · cartão ${m.cartoes.numero}` : ''}</span>
                <span className={'pill ' + MAT[m.status][1]}>{MAT[m.status][0]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  })]
}
