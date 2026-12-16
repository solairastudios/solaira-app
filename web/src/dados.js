import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

// Carrega dados com uma função de consulta e recarrega quando algo muda no banco.
export function useDados(consulta, tabelas = [], deps = []) {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)

  const carregar = useCallback(async () => {
    const { data, error } = await consulta()
    if (error) setErro(error.message)
    else { setDados(data); setErro(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    carregar()
    if (!tabelas.length) return
    const canal = supabase.channel('mudancas-' + tabelas.join('-') + Math.random())
    tabelas.forEach((t) => canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, carregar))
    canal.subscribe()
    return () => { supabase.removeChannel(canal) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregar])

  return { dados, erro, recarregar: carregar }
}

// Cria as tarefas automáticas de um job a partir das regras de rotina.
export async function gerarRotinas(job) {
  const { data: regras } = await supabase.from('regras_rotina').select('*').eq('ativa', true)
  if (!regras) return
  // sem filmagem/foto/gravação não há material para fazer backup
  const semCaptura = job.captura === false
  const aplicaveis = regras.filter((r) => !(semCaptura && /backup/i.test(r.tarefa_titulo))).filter((r) => (r.quando_tipo && r.quando_tipo === job.tipo) || (r.quando_espaco && r.quando_espaco === job.espaco_id))
  if (!aplicaveis.length) return
  const linhas = aplicaveis.map((r) => {
    const base = r.horas_relativas < 0 ? new Date(job.inicio) : new Date(job.fim)
    const prazo = new Date(base.getTime() + r.horas_relativas * 3600000)
    const backup = /backup/i.test(r.tarefa_titulo)
    return {
      titulo: `${r.tarefa_titulo} · ${job.titulo}`,
      categoria: backup ? 'backup' : 'job',
      job_id: job.id,
      responsavel_id: (backup && job.responsavel_backup) || r.responsavel_padrao || null,
      prazo: prazo.toISOString(),
      prioridade: backup ? 1 : 2,
      regra_id: r.id,
    }
  })
  await supabase.from('tarefas').insert(linhas)
}
