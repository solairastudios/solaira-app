// Tarefa que ainda não dá para fazer. Devolve o motivo, ou null se já está liberada.
// 1) depende de outra tarefa que ainda não foi feita
// 2) é de backup, edição ou entrega e o evento ainda não aconteceu (não há material)
const DEPOIS_DO_EVENTO = ['backup', 'edicao', 'entrega']

export function motivoTrava(t) {
  if (!t || t.status === 'feita' || t.status === 'cancelada') return null
  if (t.bloqueio && t.bloqueio.status !== 'feita') return 'libera depois da etapa anterior'
  const fim = t.jobs?.fim
  if (DEPOIS_DO_EVENTO.includes(t.categoria) && fim && new Date(fim) > new Date()) {
    return `libera depois da gravação · ${new Date(fim).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
  }
  return null
}

export const travada = (t) => !!motivoTrava(t)
