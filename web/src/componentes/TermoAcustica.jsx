import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora } from '../util'

export const TEXTO_TERMO = 'Declaro que fui avisado(a) pela Solaira Audiovisual de que, sem proteção acústica nas janelas, o uso da bateria não é permitido neste espaço, por causa do horário de silêncio e da vizinhança. Ao confirmar, assumo a responsabilidade de providenciar a proteção antes do uso, ou de não usar a bateria. Reconheço que, se a atividade for realizada mesmo assim, qualquer penalidade, multa, notificação ou reclamação decorrente de ruído recairá sobre a minha produtora, que arcará com todas as consequências.'

// ids dos equipamentos que são bateria
export function useBateriaIds() {
  const d = useDados(() => supabase.from('equipamentos').select('id,nome').ilike('nome', '%bateria%'), ['equipamentos']).dados || []
  return d.map((e) => e.id)
}

export const termoVazio = { opcao: '', data: '', nome: '', ok: false }

export function erroTermo(t, diaEvento) {
  if (!t.opcao) return 'Escolha se vai providenciar a proteção acústica ou não vai usar a bateria.'
  if (t.opcao === 'providenciar') {
    if (!t.data) return 'Escreva a data em que a proteção acústica das janelas estará pronta.'
    if (diaEvento && t.data > diaEvento) return 'A proteção acústica precisa estar pronta até o dia do agendamento.'
  }
  if (!t.nome.trim()) return 'Digite seu nome completo para assinar o aviso.'
  if (!t.ok) return 'Marque que leu e concorda com o termo.'
  return ''
}

export async function gravarTermo(jobId, t) {
  return supabase.from('termos_acustica').insert({ job_id: jobId, opcao: t.opcao, data_prevista: t.opcao === 'providenciar' ? t.data : null, assinatura: t.nome.trim(), texto: TEXTO_TERMO })
}

// Campos do termo (usados no agendamento novo e na janela de confirmação)
export function CamposTermo({ t, setT, diaEvento }) {
  const hoje = new Date().toLocaleDateString('sv-SE')
  return (
    <div className="aviso-acustica" role="alert" style={{ marginTop: 12, padding: 12, borderRadius: 12, border: '1px solid var(--red-ink)', background: 'var(--red-bg, rgba(220,60,60,.10))' }}>
      <b>Atenção: bateria e vizinhança</b>
      <div className="sub" style={{ marginTop: 4, whiteSpace: 'normal' }}>Sem proteção acústica nas janelas, não será possível realizar essa atividade, para evitar problemas com os vizinhos. Essa proteção ainda não foi providenciada e precisa ser resolvida por você antes do dia.</div>
      <div className="campo" style={{ marginTop: 10 }}>O que você vai fazer?
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="radio" name="ac-op" checked={t.opcao === 'providenciar'} onChange={() => setT({ ...t, opcao: 'providenciar' })} style={{ minHeight: 0, width: 18, height: 18 }} /> Vou providenciar a proteção acústica das janelas</label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="radio" name="ac-op" checked={t.opcao === 'nao_usar'} onChange={() => setT({ ...t, opcao: 'nao_usar', data: '' })} style={{ minHeight: 0, width: 18, height: 18 }} /> Não vou usar a bateria neste agendamento</label>
      </div>
      {t.opcao === 'providenciar' && <label className="campo" style={{ marginTop: 8 }}>Em que dia a proteção estará pronta?<input type="date" value={t.data} min={hoje} max={diaEvento || undefined} onChange={(e) => setT({ ...t, data: e.target.value })} /></label>}
      <div className="sub" style={{ marginTop: 10, whiteSpace: 'normal' }}>{TEXTO_TERMO}</div>
      <label className="campo" style={{ marginTop: 8 }}>Seu nome completo, para assinar<input value={t.nome} onChange={(e) => setT({ ...t, nome: e.target.value })} placeholder="Nome e sobrenome" /></label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}><input type="checkbox" checked={t.ok} onChange={(e) => setT({ ...t, ok: e.target.checked })} style={{ minHeight: 0, width: 18, height: 18 }} /> Li e concordo com o termo acima</label>
      <div className="sub" style={{ marginTop: 6 }}>A data e a hora desta confirmação ficam registradas.</div>
    </div>
  )
}

// Mostra o termo já aceito (parceiro e gestão)
export function TermoAceito({ termo }) {
  return (
    <div className="card" style={{ marginTop: 12, padding: 12 }}>
      <b>Termo de proteção acústica · bateria</b>
      <div className="sub" style={{ whiteSpace: 'normal' }}>
        Aceito por {termo.assinatura} em {dataCurta(termo.aceito_em)} às {hora(termo.aceito_em)}. {termo.opcao === 'providenciar' ? `Vai providenciar a proteção das janelas até ${new Date(termo.data_prevista + 'T12:00').toLocaleDateString('pt-BR')}.` : 'Não vai usar a bateria neste agendamento.'}
      </div>
    </div>
  )
}

export function useTermos(jobId) {
  return (useDados(() => jobId ? supabase.from('termos_acustica').select('*').eq('job_id', jobId).order('aceito_em', { ascending: false }) : Promise.resolve({ data: [] }), ['termos_acustica'], [jobId]).dados || [])
}

// Janela para quem já tem agendamento com bateria e ainda não aceitou
export function JanelaTermo({ job, onFechar }) {
  const [t, setT] = useState(termoVazio)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const dia = new Date(job.inicio).toLocaleDateString('sv-SE')
  async function salvar() {
    const e = erroTermo(t, dia)
    if (e) return setErro(e)
    setSalvando(true)
    const r = await gravarTermo(job.id, t)
    setSalvando(false)
    if (r.error) return setErro(r.error.message)
    onFechar(true)
  }
  return (
    <div className="modal-fundo" onClick={() => onFechar(false)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{job.titulo}</h2>
        <div className="sub">{dataCurta(job.inicio)} às {hora(job.inicio)}</div>
        <CamposTermo t={t} setT={setT} diaEvento={dia} />
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 8 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={() => onFechar(false)}>Depois</button><button type="button" className="btn" disabled={salvando} onClick={salvar}>Confirmar</button></div>
      </div>
    </div>
  )
}

// Pendência do termo: some só quando o parceiro confirma. Vira advertência a 48h do agendamento ou depois dele.
const JANELA_DIAS = 60
const VIGENCIA = '2026-12-16T00:00:00-03:00' // o termo vale para agendamentos a partir daqui
const desde = () => new Date(Date.now() - JANELA_DIAS * 864e5).toISOString()
export function situacao(j) {
  const ms = new Date(j.inicio).getTime() - Date.now()
  if (new Date(j.fim).getTime() < Date.now()) return 'passou'
  return ms <= 48 * 36e5 ? 'urgente' : 'pendente'
}

function usePendenciasAcustica(parceiroId) {
  const bat = useBateriaIds()
  const jobs = useDados(() => {
    if (!bat.length) return Promise.resolve({ data: [] })
    let q = supabase.from('jobs').select('id,titulo,inicio,fim,equipamentos,criado_por').eq('de_parceiro', true).neq('status', 'cancelado').gte('fim', desde()).gte('inicio', VIGENCIA).overlaps('equipamentos', bat).order('inicio')
    if (parceiroId) q = q.eq('criado_por', parceiroId)
    return q
  }, ['jobs'], [parceiroId, bat.join()]).dados || []
  const termos = useDados(() => supabase.from('termos_acustica').select('job_id'), ['termos_acustica']).dados || []
  return jobs.filter((j) => !termos.some((x) => x.job_id === j.id))
}

const TIPO_ADV = { menos_48h: 'a menos de 48 h do agendamento', realizado_sem_termo: 'agendamento realizado sem o termo' }
const quando = (d) => new Date(d).toLocaleDateString('pt-BR') + ' às ' + new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
function useVistas() {
  return useDados(() => supabase.from('advertencia_vistas').select('advertencia_id,visto_em').order('visto_em'), ['advertencia_vistas']).dados || []
}
function useAdvertencias() {
  return useDados(() => supabase.from('advertencias_acustica').select('*').order('registrada_em', { ascending: false }).limit(200), ['advertencias_acustica']).dados || []
}

// Faixa na tela do parceiro: agendamentos com bateria e sem termo (fica até regularizar)
export default function AvisoAcustica() {
  const { perfil } = useSessao()
  const pend = usePendenciasAcustica(perfil?.id || 'sem-perfil')
  const [abrir, setAbrir] = useState(null)
  const regs = useAdvertencias()
  const adv = pend.some((j) => situacao(j) !== 'pendente')
  const temReg = regs.some((r) => pend.some((j) => j.id === r.job_id))
  // cada abertura do app com a advertência na tela fica registrada (no máximo uma vez a cada 30 min)
  useEffect(() => { if (temReg) supabase.rpc('marcar_advertencias_vistas').then(() => {}) }, [temReg])
  if (!perfil?.id || !pend.length) return null
  return (
    <>
      <div className="card" role="alert" style={{ border: '2px solid var(--red-ink)', marginBottom: 12 }}>
        <b>{adv ? 'ADVERTÊNCIA: termo de proteção acústica não confirmado' : 'Pendência: falta confirmar a proteção acústica para usar a bateria'}</b>
        <div className="sub" style={{ whiteSpace: 'normal' }}>Sem proteção acústica nas janelas, não será possível realizar a atividade. Este aviso continua aparecendo até você confirmar cada agendamento abaixo.</div>
        {pend.map((j) => {
          const st = situacao(j)
          return <div key={j.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}><span style={{ flex: 1 }}><b>{j.titulo}</b><div className="sub">{dataCurta(j.inicio)} às {hora(j.inicio)}{st === 'passou' ? ' · já aconteceu sem o termo' : st === 'urgente' ? ' · em menos de 48 horas' : ''}</div>{regs.filter((r) => r.job_id === j.id).map((r) => <div key={r.id} className="sub" style={{ color: 'var(--red-ink)' }}>Advertência registrada em {quando(r.registrada_em)}</div>)}</span><button className="btn peq" onClick={() => setAbrir(j)}>Ler e confirmar</button></div>
        })}
      </div>
      {abrir && <JanelaTermo job={abrir} onFechar={() => setAbrir(null)} />}
    </>
  )
}

// Dashboard da gestão: termos pendentes e advertências registradas
export function PendenciasAcustica() {
  const pend = usePendenciasAcustica(null)
  const regs = useAdvertencias()
  const termos = useDados(() => supabase.from('termos_acustica').select('job_id,aceito_em'), ['termos_acustica']).dados || []
  const vistas = useVistas()
  const nomes = useDados(() => supabase.from('perfis').select('id,nome,empresa').eq('papel', 'parceiro'), ['perfis']).dados || []
  if (!pend.length && !regs.length) return null
  const quem = (id) => { const p = nomes.find((x) => x.id === id); return p ? (p.empresa || p.nome) : 'Parceiro' }
  return (
    <div className="card" style={{ border: '1px solid var(--red-ink)', marginBottom: 12 }}>
      {!!pend.length && <>
        <b>Proteção acústica sem confirmação · {pend.length}</b>
        <div className="sub" style={{ whiteSpace: 'normal' }}>O parceiro vê o aviso até confirmar o termo.</div>
        {pend.map((j) => {
          const st = situacao(j)
          return <div key={j.id} style={{ marginTop: 6 }}><b>{j.titulo}</b> <span className="sub">{quem(j.criado_por)} · {dataCurta(j.inicio)} às {hora(j.inicio)}{st === 'passou' ? ' · já aconteceu' : st === 'urgente' ? ' · em menos de 48 h' : ''}</span></div>
        })}
      </>}
      {!!regs.length && <>
        <b style={{ display: 'block', marginTop: pend.length ? 14 : 0 }}>Advertências registradas · {regs.length}</b>
        <div className="sub" style={{ whiteSpace: 'normal' }}>Ficam guardadas: não podem ser editadas nem apagadas.</div>
        {regs.map((r) => {
          const t = termos.find((x) => x.job_id === r.job_id)
          const v = vistas.filter((x) => x.advertencia_id === r.id)
          return (
            <div key={r.id} style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
              <b>{r.titulo}</b>
              <div className="sub" style={{ whiteSpace: 'normal' }}>
                {quem(r.parceiro_id)} · agendamento de {quando(r.inicio)}{r.fim ? ' até ' + new Date(r.fim).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}, usando bateria
              </div>
              <div className="sub" style={{ whiteSpace: 'normal' }}>
                Advertência registrada em {quando(r.registrada_em)} ({TIPO_ADV[r.tipo]}) · mostrada ao parceiro {v.length} {v.length === 1 ? 'vez' : 'vezes'}{v.length ? ' (a última em ' + quando(v[v.length - 1].visto_em) + ')' : ''} · {t ? 'regularizada: termo confirmado em ' + quando(t.aceito_em) : 'termo não confirmado'}
              </div>
            </div>
          )
        })}
      </>}
    </div>
  )
}

// Para a gestão: mostra o termo aceito, ou avisa que falta
export function TermoDoJob({ job }) {
  const bat = useBateriaIds()
  const termos = useTermos(job?.id)
  const regs = useAdvertencias().filter((r) => r.job_id === job?.id)
  const vistas = useVistas()
  if (!job?.de_parceiro || !(job.equipamentos || []).some((id) => bat.includes(id))) return null
  const advs = regs.map((r) => <div key={r.id} className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 8 }}>Advertência registrada em {quando(r.registrada_em)} ({TIPO_ADV[r.tipo]}). {(() => { const v = vistas.filter((x) => x.advertencia_id === r.id); return v.length ? 'Mostrada ao parceiro ' + v.length + (v.length === 1 ? ' vez' : ' vezes') + ' (a última em ' + quando(v[v.length - 1].visto_em) + ').' : 'O parceiro ainda não viu.' })()}</div>)
  if (termos.length) return <><TermoAceito termo={termos[0]} />{advs}</>
  return <><div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 12 }}>Usa bateria e o parceiro ainda não confirmou o termo de proteção acústica das janelas.</div>{advs}</>
}
