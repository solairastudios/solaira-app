import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, hora } from '../util'

const TABELAS = {
  jobs: 'Agendamento', tarefas: 'Tarefa', cartoes: 'Cartão', checklist_itens: 'Checklist', materiais: 'Material',
  equipamentos: 'Equipamento', clientes: 'Cliente', cliente_contatos: 'Contato', orcamentos: 'Orçamento', orcamento_itens: 'Item de orçamento',
  lancamentos: 'Lançamento', perfis: 'Pessoa', job_equipe: 'Equipe do job', servicos: 'Serviço',
}
const CAMPOS = {
  status: 'status', feito: 'marcado', titulo: 'título', inicio: 'início', fim: 'fim', montagem_inicio: 'chegada', responsavel_id: 'responsável',
  job_id: 'job', camera: 'câmera', conteudo: 'conteúdo', situacao: 'situação', fora_destino: 'destino', papel: 'acesso', link: 'link', prazo: 'prazo',
  texto: 'texto', espaco_id: 'sala/local', local_externo: 'local', observacoes: 'observações', necessidades: 'equipamentos', valor: 'valor',
}
const STATUS = { livre: 'livre', em_uso: 'em uso', sem_backup: 'sem backup', backup_conferido: 'backup conferido', a_fazer: 'a fazer', feita: 'feita', confirmado: 'confirmado', cancelado: 'cancelado', aguardando_aprovacao: 'aguardando aprovação' }

const nomeDo = (r) => r && (r.titulo || r.texto || (r.numero ? `nº ${r.numero}` : '') || r.nome || r.descricao || '')
const valor = (v) => v === true ? 'sim' : v === false ? 'não' : v == null || v === '' ? '—' : STATUS[v] || (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? `${dataCurta(v)} ${hora(v)}` : typeof v === 'string' && v.length > 40 ? v.slice(0, 40) + '…' : String(v))

export function descrever(h) {
  const tipo = TABELAS[h.tabela] || h.tabela
  const alvo = nomeDo(h.depois) || nomeDo(h.antes)
  if (h.acao === 'insert') return { tipo, alvo, texto: 'criou' }
  if (h.acao === 'delete') return { tipo, alvo, texto: 'apagou' }
  if (h.tabela === 'checklist_itens' && h.mudou?.includes('feito')) return { tipo, alvo, texto: h.depois.feito ? 'marcou ✓' : 'desmarcou' }
  if (h.tabela === 'tarefas' && h.mudou?.includes('status')) return { tipo, alvo, texto: h.depois.status === 'feita' ? 'concluiu' : `mudou para ${valor(h.depois.status)}` }
  const partes = (h.mudou || []).filter((c) => !['concluida_em', 'feito_em', 'feito_por', 'aprovado_em'].includes(c)).slice(0, 3)
    .map((c) => (c === 'status' || c === 'situacao') ? `${CAMPOS[c]}: ${valor(h.antes?.[c])} → ${valor(h.depois?.[c])}` : CAMPOS[c] || c)
  return { tipo, alvo, texto: 'alterou ' + (partes.join(', ') || 'dados') }
}

export function LinhaHistorico({ h, pessoas, mostrarTipo }) {
  const p = pessoas.find((x) => x.id === h.quem)
  const d = descrever(h)
  return (
    <div className="linha" style={{ alignItems: 'flex-start', gap: 10 }}>
      <span className="av" style={{ background: p?.cor || '#4A5160', width: 24, height: 24, fontSize: 9.5, flex: 'none' }}>{p ? p.nome.split(' ').map((x) => x[0]).slice(0, 2).join('') : 'S'}</span>
      <span style={{ flex: 1, fontSize: 13.5 }}>
        <b>{p?.nome?.split(' ')[0] || 'Sistema'}</b> {d.texto}{mostrarTipo ? <> · <span className="sub">{d.tipo}</span></> : ''} {d.alvo && <span style={{ color: 'var(--muted2)' }}>“{d.alvo.length > 60 ? d.alvo.slice(0, 60) + '…' : d.alvo}”</span>}
      </span>
      <span className="sub" style={{ whiteSpace: 'nowrap' }}>{dataCurta(h.quando)} {hora(h.quando)}</span>
    </div>
  )
}

// Últimas alterações de um registro (e, para um job, também do checklist e das tarefas dele)
export function UltimasAlteracoes({ tabela, id, jobId, limite = 6 }) {
  const [todas, setTodas] = useState(false)
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor'), ['perfis']).dados || []
  const lista = useDados(() => {
    let q = supabase.from('historico').select('*').order('quando', { ascending: false }).limit(todas ? 60 : limite)
    q = jobId ? q.or(`and(tabela.eq.jobs,registro_id.eq.${jobId}),depois->>job_id.eq.${jobId},antes->>job_id.eq.${jobId}`) : q.eq('tabela', tabela).eq('registro_id', id)
    return q
  }, ['historico'], [tabela, id, jobId, todas]).dados || []
  if (!lista.length) return null
  return (
    <div>
      <div className="rotulo" style={{ fontSize: 11, margin: '6px 0 2px' }}>QUEM MEXEU</div>
      {lista.map((h) => <LinhaHistorico key={h.id} h={h} pessoas={pessoas} mostrarTipo={!!jobId} />)}
      {!todas && lista.length >= limite && <button type="button" className="link-btn sub" onClick={() => setTodas(true)}>ver mais</button>}
    </div>
  )
}

// Quando o agendamento foi criado e quando foi alterado pela última vez (e por quem)
export function CarimboAgendamento({ job }) {
  const [ver, setVer] = useState(false)
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome,cor'), ['perfis']).dados || []
  const hist = useDados(() => supabase.from('historico').select('id,acao,quem,quando,mudou').eq('tabela', 'jobs').eq('registro_id', job.id).order('quando', { ascending: false }).limit(200), ['historico'], [job.id]).dados || []
  const nome = (id) => pessoas.find((p) => p.id === id)?.nome?.split(' ')[0]
  const criacao = hist.find((h) => h.acao === 'insert')
  const criadoEm = job.criado_em || criacao?.quando
  const criadoPor = nome(job.criado_por) || nome(criacao?.quem)
  const alts = hist.filter((h) => h.acao === 'update' && (h.mudou || []).some((c) => !['aprovado_em', 'google_event_id', 'destaque'].includes(c)))
  const ult = alts[0]
  const q = (d) => `${dataCurta(d)} às ${hora(d)}`
  return (
    <div className="carimbo">
      <button type="button" className="carimbo-btn" onClick={() => setVer(!ver)} title="Quem agendou e quem alterou">
        ⓘ agendado {criadoEm ? `${q(criadoEm)}` : ''}{criadoPor ? ` · ${criadoPor}` : ''}{ult ? ' · alterado' : ''}
      </button>
      {ver && <div className="carimbo-det">
        <div>📅 Agendado {criadoPor ? `por ${criadoPor} ` : ''}{criadoEm ? `em ${q(criadoEm)}` : ''}</div>
        <div>{ult ? <>✏️ Última alteração {nome(ult.quem) ? `por ${nome(ult.quem)} ` : ''}em {q(ult.quando)}{alts.length > 1 ? ` · ${alts.length} alterações` : ''}</> : 'Sem alterações desde o agendamento'}</div>
        {!!alts.length && <UltimasAlteracoes tabela="jobs" id={job.id} limite={20} />}
      </div>}
    </div>
  )
}
