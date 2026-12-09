import { supabase } from '../supabase'

// Linha de pós-produção gerada pelo cadastro do evento:
// foto: backup → decupagem → edição → entrega (por produto/sessão)
// vídeo: backup → edição → entrega (por produto/sessão)
export async function gerarLinhas(job, { foto, video, produtos = [], quemVideo }) {
  const fim = new Date(job.fim)
  const dia = (n, h = 18) => { const x = new Date(fim); x.setDate(x.getDate() + n); x.setHours(h, 0, 0, 0); return x.toISOString() }
  const prods = produtos.length ? produtos : [null]
  const nome = job.titulo
  const sufixo = (p) => (p ? ` do ${p}` : '')
  const nova = async (t) => (await supabase.from('tarefas').insert({ job_id: job.id, status: 'a_fazer', prioridade: 2, ...t }).select('id').single()).data?.id

  if (foto) {
    const { data: fot } = await supabase.from('perfis').select('id').ilike('funcao', '%foto%').eq('ativo', true).limit(1)
    const quem = fot?.[0]?.id || quemVideo || null
    const bk = await nova({ titulo: `Backup das fotos · ${nome}`, categoria: 'backup', responsavel_id: quem, prazo: dia(1, 12), descricao: 'Copiar para o HD e o Drive antes de formatar o cartão.' })
    const dec = await nova({ titulo: `Decupagem das fotos · ${nome}`, categoria: 'edicao', responsavel_id: quem, prazo: dia(1), depende_de: bk, descricao: prods[0] ? `Separar por ${prods.join(' / ')} e escolher as fotos.` : 'Escolher as fotos que vão para edição.' })
    for (const [k, p] of prods.entries()) {
      const ed = await nova({ titulo: `Editar as fotos${sufixo(p)} · ${nome}`, categoria: 'edicao', responsavel_id: quem, prazo: dia(2 + k), depende_de: dec, produto: p })
      await nova({ titulo: `Enviar ao cliente: as fotos${sufixo(p)} · ${nome}`, categoria: 'entrega', responsavel_id: quem, prazo: dia(3 + k, 12), depende_de: ed, produto: p, descricao: 'Registrar como foi enviado e o link.' })
    }
  }
  if (video) {
    const bk = await nova({ titulo: `Backup dos cartões de vídeo · ${nome}`, categoria: 'backup', responsavel_id: quemVideo || null, prazo: dia(1, 12), descricao: 'Câmeras e áudio para o HD e o Drive.' })
    for (const [k, p] of prods.entries()) {
      const ed = await nova({ titulo: `Editar o vídeo${sufixo(p)} · ${nome}`, categoria: 'edicao', responsavel_id: quemVideo || null, prazo: dia(7 + 2 * k), depende_de: bk, produto: p })
      await nova({ titulo: `Enviar ao cliente: o vídeo${sufixo(p)} · ${nome}`, categoria: 'entrega', responsavel_id: quemVideo || null, prazo: dia(8 + 2 * k, 12), depende_de: ed, produto: p, descricao: 'Registrar como foi enviado e o link.' })
    }
  }
}
