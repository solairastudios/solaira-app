import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useSessao } from '../sessao'
import { hora } from '../util'

const diaHora = (d) => new Date(d).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// Procura, ao vivo, o que já ocupa as salas escolhidas no horário (contando a montagem dos dois lados)
export function useConflitos({ inicio, fim, montagem, espacoId, extras = [], ignorar, espacos = [] }) {
  const [lista, setLista] = useState([])
  const chave = [inicio, fim, montagem, espacoId, extras.join(','), ignorar].join('|')
  useEffect(() => {
    const ini = new Date(montagem || inicio), f = new Date(fim)
    const sala = espacos.find((e) => e.id === espacoId)
    if (!espacoId || !sala || sala.tipo !== 'sala' || isNaN(ini) || isNaN(f) || f <= ini) { setLista([]); return }
    const inteiroId = espacos.find((e) => e.nome?.startsWith('Estúdio inteiro'))?.id
    const minhas = sala.nome?.startsWith('Estúdio inteiro') ? espacos.filter((e) => e.tipo === 'sala').map((e) => e.id) : [espacoId, ...extras]
    let vivo = true
    const t = setTimeout(async () => {
      const limite = new Date(f.getTime() + 24 * 3600 * 1000).toISOString()
      const { data } = await supabase.from('jobs')
        .select('id,titulo,inicio,fim,montagem_inicio,espaco_id,salas_extras,autor:criado_por(id,nome,papel),clientes(nome)')
        .neq('status', 'cancelado').gt('fim', ini.toISOString()).lt('inicio', limite)
      if (!vivo) return
      setLista((data || []).filter((j) => j.id !== ignorar)
        .filter((j) => new Date(j.montagem_inicio || j.inicio) < f && new Date(j.fim) > ini)
        .filter((j) => { const delas = [j.espaco_id, ...(j.salas_extras || [])]; return j.espaco_id === inteiroId || espacoId === inteiroId || delas.some((x) => minhas.includes(x)) })
        .map((j) => ({ ...j, salasBatendo: [j.espaco_id, ...(j.salas_extras || [])].filter((x) => minhas.includes(x) || j.espaco_id === inteiroId).map((x) => espacos.find((e) => e.id === x)?.nome).filter(Boolean) })))
    }, 350)
    return () => { vivo = false; clearTimeout(t) }
  }, [chave, espacos.length])
  return lista
}

// Aviso vermelho com quem está na sala e como pedir para negociar
export default function ConflitoSala({ conflitos, pedido }) {
  const { perfil } = useSessao()
  const [enviado, setEnviado] = useState({})
  if (!conflitos.length) return null
  async function pedir(j, paraDirecao) {
    let destino = paraDirecao || !j.autor || j.autor.papel === 'admin' ? null : j.autor
    if (!destino) {
      const { data } = await supabase.from('perfis').select('id,nome').eq('papel', 'admin').eq('ativo', true).order('nome')
      destino = (data || []).find((p) => /^henrique/i.test(p.nome)) || data?.[0]
    }
    if (!destino) return
    const r = await supabase.from('tarefas').insert({
      titulo: `Pedido de ajuste de horário · ${j.titulo}`,
      descricao: `${perfil?.nome || 'Alguém da equipe'} quer usar ${j.salasBatendo.join(', ') || 'a sala'} em ${pedido}, mas "${j.titulo}" está reservado (${diaHora(j.montagem_inicio || j.inicio)} até ${hora(j.fim)}). Dá para conversar e ajustar o horário?`,
      categoria: 'geral', responsavel_id: destino.id, delegado_por: perfil?.id, prioridade: 1, status: 'a_fazer', job_id: j.id,
      prazo: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    })
    setEnviado({ ...enviado, [j.id]: r.error ? 'erro' : destino.nome.split(' ')[0] })
  }
  return (
    <div className="conflito-sala">
      <b>⛔ Esse horário já está ocupado</b>
      {conflitos.map((j) => {
        const ehDirecao = !j.autor || j.autor.papel === 'admin'
        const mont = j.montagem_inicio && new Date(j.montagem_inicio) < new Date(j.inicio)
        return (
          <div key={j.id} className="conflito-item">
            <div><b>{j.titulo}</b>{j.clientes?.nome ? ` · ${j.clientes.nome}` : ''}</div>
            <div className="sub">{j.salasBatendo.join(', ')} · {mont ? <>bloqueado desde {diaHora(j.montagem_inicio)} (montagem), evento {hora(j.inicio)}–{hora(j.fim)}</> : <>{diaHora(j.inicio)} até {hora(j.fim)}</>}</div>
            <div className="sub">Responsável: {j.autor?.nome || 'Direção'}</div>
            {enviado[j.id]
              ? <span className="pill p-grn" style={{ alignSelf: 'flex-start' }}>{enviado[j.id] === 'erro' ? 'Não deu para enviar' : `Pedido enviado para ${enviado[j.id]}`}</span>
              : <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {!ehDirecao && j.autor?.id !== perfil?.id && <button type="button" className="btn peq" onClick={() => pedir(j, false)}>Pedir ajuste a {j.autor.nome.split(' ')[0]}</button>}
                <button type="button" className={'btn peq ' + (ehDirecao ? '' : 'sec')} onClick={() => pedir(j, true)}>Falar com a direção</button>
              </div>}
          </div>
        )
      })}
      <span className="sub">Escolha outro horário ou outra sala, ou peça para negociar. Enquanto bater, não dá para salvar.</span>
    </div>
  )
}
