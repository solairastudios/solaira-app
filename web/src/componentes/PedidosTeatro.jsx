import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { ConversaPedido, DIA_ANTES_TXT, textoCarga } from './PortalTeatro'

const dia = (s) => s.split('-').reverse().slice(0, 2).join('/')
const quando = (p, campo) => new Date(`${p.dia}T${(p[campo] || (campo === 'inicio' ? '08:00' : '23:00')).slice(0, 5)}:00-03:00`)

// Pedido do teatro chega com prioridade no dashboard da gestão
export default function PedidosTeatro({ onCriar, onAbrirJob }) {
  const { gestao } = useSessao()
  const lista = useDados(() => gestao ? supabase.from('pedidos_teatro').select('*, cliente:cliente_id(id,nome,portal_local), quem:criado_por(nome)').or('status.in.(recebido,em_analise),alteracao_pendente.eq.true').order('dia') : Promise.resolve({ data: [] }), ['pedidos_teatro'], [gestao]).dados || []
  const dias = [...new Set(lista.map((p) => p.dia))]
  const jobs = useDados(() => dias.length ? supabase.from('jobs').select('id,titulo,inicio,fim,montagem_inicio,status').neq('status', 'cancelado').gte('fim', dias[0] + 'T00:00:00-03:00').lte('inicio', dias[dias.length - 1] + 'T23:59:59-03:00') : Promise.resolve({ data: [] }), ['jobs'], [dias.join(',')]).dados || []
  const [aberto, setAberto] = useState(null)
  const [confirmando, setConfirmando] = useState(null)
  const espacos = useDados(() => supabase.from('espacos').select('id,nome'), ['espacos']).dados || []
  const { perfil } = useSessao()
  // confirma com um toque: cria um agendamento por dia (horário a confirmar) e avisa o teatro
  async function confirmar(p) {
    setConfirmando(p.id)
    const externo = espacos.find((e) => e.nome === 'Externo')
    const dias = (p.dias || []).length ? p.dias : [p.dia]
    let primeiro = null
    for (const d of dias) {
      const base = jobDoPedido({ ...p, dia: d, inicio: p.inicio || '08:00', fim: p.fim || '22:00' }, espacos)
      const r = await supabase.from('jobs').insert({ ...base, espaco_id: externo?.id, status: 'confirmado', criado_por: perfil?.id, montagem_inicio: null, equipamentos: [], produtos: [], apoio: [], salas_extras: [],
        observacoes: base.observacoes + (p.inicio ? '' : ' · HORÁRIO A CONFIRMAR com o teatro.') }).select('id').single()
      if (r.error) { alert('Não deu para confirmar: ' + r.error.message); setConfirmando(null); return }
      primeiro = primeiro || r.data.id
    }
    if (p.dia_antes === 'sim') {
      const v = new Date([...dias].sort()[0] + 'T12:00:00'); v.setDate(v.getDate() - 1)
      const vd = v.toISOString().slice(0, 10)
      await supabase.from('jobs').insert({ titulo: `Montagem da luz (véspera) · ${p.evento}`, tipo: 'evento_externo', captura: false, status: 'confirmado', cliente_id: p.cliente_id, espaco_id: externo?.id,
        local_externo: p.local || 'Teatro Municipal Maestro Franklin', inicio: new Date(vd + 'T14:00:00-03:00').toISOString(), fim: new Date(vd + 'T22:00:00-03:00').toISOString(), criado_por: perfil?.id,
        sem_captacao: true, necessidades: 'MONTAGEM DA ILUMINAÇÃO na véspera · o teatro confirmou que estará liberado.', observacoes: 'Criado ao confirmar o pedido do teatro. Ajuste o horário se precisar.', equipamentos: [], produtos: [], apoio: [], salas_extras: [] })
    }
    await supabase.from('pedidos_teatro').update({ status: 'confirmado', job_id: primeiro, resposta: 'Evento confirmado pela equipe Solaira Audiovisual. Os detalhes vamos completando por aqui.' }).eq('id', p.id)
    await supabase.rpc('demandas_do_pedido', { p_pedido: p.id })
    setConfirmando(null)
  }
  if (!gestao || !lista.length) return null
  const novos = lista.filter((p) => p.status !== 'confirmado'), alterados = lista.filter((p) => p.status === 'confirmado')
  async function status(p, s, resposta) { await supabase.from('pedidos_teatro').update({ status: s, ...(resposta !== undefined ? { resposta } : {}) }).eq('id', p.id) }
  return <div className="pedidos-teatro">
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <span className="tag-pt">PRIORIDADE · TEATRO</span>
      <b>{[novos.length ? (novos.length === 1 ? '1 evento para confirmar' : `${novos.length} eventos para confirmar`) : '', alterados.length ? (alterados.length === 1 ? '1 evento confirmado foi alterado pelo teatro' : `${alterados.length} eventos confirmados foram alterados pelo teatro`) : ''].filter(Boolean).join(' · ')}</b>
    </div>
    {lista.map((p) => {
      const ini = quando(p, 'inicio'), fim = quando(p, 'fim')
      const batem = jobs.filter((j) => new Date(j.montagem_inicio || j.inicio) < fim && new Date(j.fim) > ini)
      return <div key={p.id} className="pedido-teatro">
        <div style={{ flex: 1, minWidth: 240, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <b style={{ fontSize: 15.5 }}>{p.evento}{p.cliente_final ? ` · ${p.cliente_final}` : ''}</b>
          <span className="sub">{(p.dias || []).length > 1 ? p.dias.map(dia).join(', ') : dia(p.dia)}{p.pagante_nome ? ` · pagamento: ${p.pagante_nome}` : ''}{p.inicio ? ` · ${p.inicio.slice(0, 5)}${p.fim ? '–' + p.fim.slice(0, 5) : ''}` : ''}{p.local ? ` · ${p.local}` : ''} · pedido por {p.quem?.nome?.split(' ')[0] || p.cliente?.nome}</span>
          {!!p.servicos?.length && <span style={{ fontSize: 13.5 }}>{p.servicos.join(' · ')}</span>}
          {p.carregadores && <span style={{ fontSize: 13.5 }}>{textoCarga(p.carregadores)}</span>}
          {p.dia_antes && <span className={'pill ' + (p.dia_antes === 'sim' ? 'p-grn' : p.dia_antes === 'nao' ? 'p-red' : 'p-amb')} style={{ alignSelf: 'flex-start', whiteSpace: 'normal' }}>{DIA_ANTES_TXT[p.dia_antes]}{p.dia_antes === 'sim' && p.status !== 'confirmado' ? ' · ao confirmar, a montagem da véspera entra na agenda' : ''}</span>}
          {p.detalhes && (aberto === p.id ? <span className="sub" style={{ whiteSpace: 'pre-wrap' }}>{p.detalhes}</span> : <button type="button" className="link-mini" onClick={() => setAberto(p.id)}>ver detalhes</button>)}
          {batem.length ? <span className="pill p-amb" style={{ whiteSpace: 'normal', alignSelf: 'flex-start' }}>Nesse horário já temos: {batem.map((j) => j.titulo).join(' · ')}</span> : <span className="pill p-grn" style={{ alignSelf: 'flex-start' }}>Agenda livre nesse horário</span>}
          {p.status === 'confirmado' && p.alteracao_pendente && <span className="pill p-red" style={{ whiteSpace: 'normal', alignSelf: 'flex-start' }}>Evento já confirmado e o teatro alterou o pedido · confira o agendamento</span>}
          {p.status === 'em_analise' && <span className="sub">Marcado como em análise · o teatro está vendo isso</span>}
          <ConversaPedido pedido={p} lado="solaira" />
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {p.status === 'confirmado' ? <>
            {p.job_id && <button className="btn sec peq" onClick={() => onAbrirJob?.(p.job_id)}>Abrir o agendamento</button>}
            <button className="btn peq confirmar-ev" onClick={async () => {
              await supabase.from('demandas').delete().eq('pedido_id', p.id).eq('status', 'a_escalar')
              await supabase.rpc('demandas_do_pedido', { p_pedido: p.id })
              await supabase.from('pedidos_teatro').update({ alteracao_pendente: false }).eq('id', p.id)
            }}>✓ Ciente, já ajustei</button>
          </> : <>
          <button className="btn peq confirmar-ev" disabled={confirmando === p.id} onClick={() => confirmar(p)}>{confirmando === p.id ? 'Confirmando…' : '✓ Confirmar evento'}</button>
          <button className="btn sec peq" onClick={() => onCriar(p)}>Confirmar já com horários</button>
          {p.status === 'recebido' && <button className="btn sec peq" onClick={() => status(p, 'em_analise')}>Em análise</button>}
          <button className="btn sec peq" onClick={() => { const r = prompt('Motivo para o teatro (aparece para eles):', 'Infelizmente não temos equipe disponível nesse horário.'); if (r !== null) status(p, 'recusado', r) }}>Não podemos</button>
          </>}
        </div>
      </div>
    })}
  </div>
}

// Monta o agendamento a partir do pedido
export function jobDoPedido(p, espacos) {
  const externo = espacos.find((e) => e.nome === 'Externo')
  const ini = quando(p, 'inicio'), fim = p.fim ? quando(p, 'fim') : new Date(ini.getTime() + 3 * 3600000)
  return {
    titulo: `${p.evento}${p.cliente_final ? ' · ' + p.cliente_final : ''} · Teatro`,
    tipo: 'evento_externo', captura: false, cliente_id: p.cliente_id, espaco_id: externo?.id || '', local_externo: p.local || 'Teatro Municipal Maestro Franklin',
    inicio: ini.toISOString(), fim: fim.toISOString(), montagem_inicio: new Date(ini.getTime() - 2 * 3600000).toISOString(),
    necessidades: [(p.servicos || []).length ? 'SERVIÇOS: ' + p.servicos.join(' · ') : '', p.dia_antes ? 'MONTAGEM: ' + DIA_ANTES_TXT[p.dia_antes].replace(/^\S+ /, '') : '', p.carregadores ? 'CARREGADORES: ' + textoCarga(p.carregadores) : '', p.detalhes ? 'PEDIDO DO TEATRO: ' + p.detalhes : ''].filter(Boolean).join('\n'),
    observacoes: `Pedido feito pelo Portal Teatro Municipal${p.pagante_nome ? ' · quem paga: ' + p.pagante_nome : ''}${(p.dias || []).length > 1 ? ' · dias pedidos: ' + p.dias.map(dia).join(', ') + ' (crie um agendamento para cada dia ou use Repetir)' : ''}.`,
  }
}
