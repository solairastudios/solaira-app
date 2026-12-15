import { useState } from 'react'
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

// Faixa na tela do parceiro: agendamentos futuros com bateria e sem termo
export default function AvisoAcustica() {
  const { perfil } = useSessao()
  const bat = useBateriaIds()
  const jobs = useDados(() => perfil?.id ? supabase.from('jobs').select('id,titulo,inicio,fim,equipamentos').eq('criado_por', perfil.id).eq('de_parceiro', true).gte('fim', new Date().toISOString()).neq('status', 'cancelado').order('inicio') : Promise.resolve({ data: [] }), ['jobs'], [perfil?.id]).dados || []
  const termos = useDados(() => perfil?.id ? supabase.from('termos_acustica').select('job_id').eq('parceiro_id', perfil.id) : Promise.resolve({ data: [] }), ['termos_acustica'], [perfil?.id]).dados || []
  const [abrir, setAbrir] = useState(null)
  const pend = jobs.filter((j) => (j.equipamentos || []).some((id) => bat.includes(id)) && !termos.some((x) => x.job_id === j.id))
  if (!pend.length) return null
  return (
    <>
      <div className="card" style={{ border: '1px solid var(--red-ink)', marginBottom: 12 }}>
        <b>Falta confirmar a proteção acústica para usar a bateria</b>
        <div className="sub" style={{ whiteSpace: 'normal' }}>Sem proteção acústica nas janelas, não será possível realizar a atividade. Confirme cada agendamento abaixo.</div>
        {pend.map((j) => <div key={j.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}><span style={{ flex: 1 }}><b>{j.titulo}</b><div className="sub">{dataCurta(j.inicio)} às {hora(j.inicio)}</div></span><button className="btn peq" onClick={() => setAbrir(j)}>Ler e confirmar</button></div>)}
      </div>
      {abrir && <JanelaTermo job={abrir} onFechar={() => setAbrir(null)} />}
    </>
  )
}

// Para a gestão: mostra o termo aceito, ou avisa que falta
export function TermoDoJob({ job }) {
  const bat = useBateriaIds()
  const termos = useTermos(job?.id)
  if (!job?.de_parceiro || !(job.equipamentos || []).some((id) => bat.includes(id))) return null
  if (termos.length) return <TermoAceito termo={termos[0]} />
  return <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 12 }}>Usa bateria e o parceiro ainda não confirmou o termo de proteção acústica das janelas.</div>
}
