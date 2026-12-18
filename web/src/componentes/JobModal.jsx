import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import Estudio3, { ILUMINACAO } from './Estudio3'
import { gerarRotinas } from '../dados'
import { paraInput, TIPOS_JOB, dataCurta, hora, regra22h, MSG_BARULHO_22H, MSG_APROVACAO_22H } from '../util'
import { useSessao } from '../sessao'
import Checklist from './Checklist'
import { UltimasAlteracoes, CarimboAgendamento } from './Historico'
import { gerarLinhas } from './linhas'
import ConflitoSala, { useConflitos } from './ConflitoSala'
import RegistroTeatro from './RegistroTeatro'
import { DemandasDoJob } from './Demandas'
import { TermoDoJob } from './TermoAcustica'
import DataHora from './DataHora'

export const APOIO = { camarim: 'Camarim pronto', cafe: 'Café', coffee_break: 'Coffee break', agua: 'Água', recepcao: 'Recepção do cliente' }
const GRANDES = ['podcast', 'evento_externo', 'transmissao']
// minutos de antecedência padrão (a equipe ajusta quando precisar)
export function antecedencia(tipo, onde, cenario) {
  if (onde === 'pessoal' || tipo === 'pessoal') return 0
  if (cenario) return 30
  if (onde === 'externo' || ['podcast', 'evento_externo', 'transmissao'].includes(tipo)) return 120
  if (['gravacao_video', 'gravacao_audio', 'foto'].includes(tipo)) return 60
  return 0
}

// equipamentos de banda (amplificadores, bateria, retorno) só aparecem nesses tipos
// tipos que, por padrão, gravam/filmam/fotografam (geram material, cartão e backup)
export const CAPTURA = ['gravacao_audio', 'gravacao_video', 'foto', 'podcast', 'transmissao']
export const MUSICA = ['gravacao_audio', 'ensaio']
export const PADRAO_ENSAIO = ['JBL 1', 'JBL 2', 'Bateria', 'Amplificador de guitarra', 'Amplificador de baixo', 'Caixa de retorno (antiga)']
const fmtDia = (d) => new Date(d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

export default function JobModal({ job, espacos = [], clientes = [], pessoas = [], onFechar, aoSalvar }) {
  const { admin, perfil, gestao } = useSessao()
  const novo = !job?.id
  const agora = new Date(); agora.setMinutes(0, 0, 0); agora.setHours(agora.getHours() + 1)
  const [f, setF] = useState({
    titulo: job?.titulo || '',
    tipo: job?.tipo || 'gravacao_video',
    cliente_id: job?.cliente_id || '',
    contato_id: job?.contato_id || '',
    espaco_id: job?.espaco_id || espacos[0]?.id || '',
    local_externo: job?.local_externo || '',
    inicio: paraInput(job?.inicio || agora),
    fim: paraInput(job?.fim || new Date(Math.min(agora.getTime() + 3 * 3600000, Math.max(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 22).getTime(), agora.getTime() + 1800000)))), // novo: 3h, sem passar das 22h
    montagem_inicio: job?.montagem_inicio ? paraInput(job.montagem_inicio) : '',
    reuniao_em: job?.reuniao_em ? paraInput(job.reuniao_em) : '',
    equipe_toda: job?.equipe_toda || false,
    necessidades: job?.necessidades || '',
    observacoes: job?.observacoes || '',
    responsavel_backup: job?.responsavel_backup || '',
    destaque: job?.destaque || false,
    apoio: job?.apoio || [],
    cenario_montado: job?.cenario_montado || false,
    captura: job?.captura ?? CAPTURA.includes(job?.tipo || 'gravacao_video'),
    obs_parceiros: job?.obs_parceiros || '',
    fundo_infinito: job?.fundo_infinito || '', fundo_pintado: job?.fundo_pintado ?? null, fundo_pintor: job?.fundo_pintor || '', fundo_pintou_por: job?.fundo_pintou_por || '', fundo_motivo: job?.fundo_motivo || '',
    tem_foto: job?.tem_foto || false,
    salas_extras: job?.salas_extras || [],
    tem_video: job?.tem_video || false,
    equipamentos: job?.equipamentos || [],
    preparo_por: job?.preparo_por || '',
  })
  const [prontoOk, setProntoOk] = useState(!!job?.id)
  const [equips, setEquips] = useState([])
  const [avisoEquip, setAvisoEquip] = useState([])
  useEffect(() => { supabase.from('equipamentos').select('id,nome,categoria,situacao,fora_destino,alto_volume,de_banda').order('nome').then(({ data }) => setEquips(data || [])) }, [])
  const [produtosTxt, setProdutosTxt] = useState((job?.produtos || []).join(', '))
  const [chegadaManual, setChegadaManual] = useState(!!job?.montagem_inicio)
  const [equipe, setEquipe] = useState(job?.job_equipe?.map((e) => e.perfil_id) || [])
  // fornecedores que precisamos neste evento (só a gestão escreve; a equipe vê no detalhe)
  const [fornCad, setFornCad] = useState([])
  const [forns, setForns] = useState([])
  useEffect(() => {
    if (!gestao) return
    supabase.from('fornecedores').select('id,nome,funcoes').eq('ativo', true).order('nome').then(({ data }) => setFornCad(data || []))
    if (job?.id) supabase.from('job_fornecedores').select('*').eq('job_id', job.id).order('criado_em').then(({ data }) => setForns((data || []).map((x) => ({ fornecedor_id: x.fornecedor_id || '', nome: x.nome, funcao: x.funcao || '', observacao: x.observacao || '', confirmado: !!x.confirmado }))))
  }, [gestao, job?.id])
  const [contatos, setContatos] = useState([])
  useEffect(() => {
    if (!f.cliente_id) { setContatos([]); return }
    supabase.from('cliente_contatos').select('id,nome,cargo,demanda').eq('cliente_id', f.cliente_id).order('nome').then(({ data }) => setContatos(data || []))
  }, [f.cliente_id])
  const [cams, setCams] = useState([])
  const [cartoes, setCartoes] = useState([])
  useEffect(() => {
    supabase.from('cartoes').select('*').order('numero').then(({ data }) => {
      setCartoes(data || [])
      if (job?.id) setCams((data || []).filter((c) => c.job_id === job.id && c.status !== 'livre').map((c) => ({ cartao_id: c.id, camera: c.camera || '', responsavel_id: c.responsavel_id || '' })))
    })
  }, [job?.id])
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [novoCli, setNovoCli] = useState(null)
  const [criandoCli, setCriandoCli] = useState(false)
  const [criados, setCriados] = useState([])
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const tipoEspaco = espacos.find((e) => e.id === f.espaco_id)?.tipo || 'sala'
  const externo = tipoEspaco === 'externo'
  const pessoal = tipoEspaco === 'pessoal' || f.tipo === 'pessoal'
  const noEstudio = !pessoal && !externo // estúdio funciona das 7h às 22h
  const salas = espacos.filter((e) => e.tipo === 'sala')
  const [rep, setRep] = useState({ tipo: '', ate: '', dias: [] })
  const minAntes = antecedencia(f.tipo, tipoEspaco, f.cenario_montado)
  useEffect(() => {
    if (chegadaManual || !f.inicio) return
    const alvo = minAntes ? paraInput(new Date(new Date(f.inicio).getTime() - minAntes * 60000)) : ''
    if (alvo !== f.montagem_inicio) setF((x) => ({ ...x, montagem_inicio: alvo }))
  }, [f.inicio, minAntes, chegadaManual])
  const inteiro = espacos.find((e) => e.id === f.espaco_id)?.nome?.startsWith('Estúdio inteiro')
  const conflitos = useConflitos({ inicio: f.inicio, fim: f.fim, montagem: f.montagem_inicio, espacoId: f.espaco_id, extras: f.salas_extras || [], ignorar: job?.id, espacos })
  const pedidoTxt = (() => { try { return `${new Date(f.montagem_inicio || f.inicio).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} até ${hora(f.fim)}` } catch { return '' } })()
  const porNome = (n) => espacos.find((e) => e.nome === n)?.id
  const usaE3 = tipoEspaco === 'sala' && !!porNome('Estúdio 3') && (f.espaco_id === porNome('Estúdio 3') || (!inteiro && f.salas_extras.includes(porNome('Estúdio 3'))))
  // equipamentos reservados: avisa se estão em outro evento no mesmo horário ou fora do estúdio
  useEffect(() => {
    if (!f.equipamentos.length || !f.inicio || !f.fim) { setAvisoEquip([]); return }
    let q = supabase.from('jobs').select('id,titulo,inicio,equipamentos').overlaps('equipamentos', f.equipamentos).neq('status', 'cancelado')
      .lt('inicio', new Date(f.fim).toISOString()).gt('fim', new Date(f.montagem_inicio || f.inicio).toISOString())
    if (job?.id) q = q.neq('id', job.id)
    q.then(({ data }) => {
      const avisos = []
      for (const id of f.equipamentos) {
        const e = equips.find((x) => x.id === id); if (!e) continue
        const outro = (data || []).find((j) => (j.equipamentos || []).includes(id))
        if (outro) avisos.push(`${e.nome} está reservado para "${outro.titulo}" (${fmtDia(outro.inicio)})`)
        else if (e.situacao === 'fora') avisos.push(`${e.nome} está fora do estúdio agora${e.fora_destino ? ' (' + e.fora_destino + ')' : ''}`)
      }
      setAvisoEquip(avisos)
    })
  }, [f.equipamentos.join(','), f.inicio, f.fim, f.montagem_inicio, equips.length])
  function mudarTipo(t) {
    const x = { ...f, tipo: t, destaque: GRANDES.includes(t) ? true : f.destaque, captura: CAPTURA.includes(t) }
    if (!MUSICA.includes(t)) x.equipamentos = f.equipamentos.filter((id) => !equips.find((e) => e.id === id)?.de_banda)
    if (t === 'ensaio') {
      x.espaco_id = porNome('Estúdio 1') || x.espaco_id
      x.salas_extras = [porNome('Sala de mixagem')].filter(Boolean)
      x.equipamentos = equips.filter((e) => PADRAO_ENSAIO.includes(e.nome)).map((e) => e.id)
    }
    if ((t === 'edicao' || t === 'mixagem') && porNome('Sala de mixagem')) { x.espaco_id = porNome('Sala de mixagem'); x.salas_extras = [] }
    setF(x)
  }
  // Estúdio 1 + Sala de mixagem é o par padrão (ensaio, gravação de áudio): não precisa de aprovação
  const par = [porNome('Estúdio 1'), porNome('Sala de mixagem')]
  const varias = tipoEspaco === 'sala' && !inteiro && f.salas_extras.filter((x) => x !== f.espaco_id && !(par.includes(x) && par.includes(f.espaco_id))).length > 0
  const precisaPreparo = tipoEspaco === 'sala' && !pessoal
  const aguardando = job?.status === 'aguardando_aprovacao'
  function escolherOnde(t) {
    const alvo = t === 'sala' ? (salas.find((e) => e.id === f.espaco_id) || salas[0]) : espacos.find((e) => e.tipo === t)
    setF({ ...f, destaque: t === 'externo' ? true : f.destaque, espaco_id: alvo?.id || '', tipo: t === 'pessoal' ? 'pessoal' : (f.tipo === 'pessoal' ? 'outro' : f.tipo) })
  }

  async function criarCliente() {
    const nome = novoCli.nome.trim()
    if (!nome) return
    const igual = [...clientes, ...criados].find((c) => c.nome.trim().toLowerCase() === nome.toLowerCase())
    if (igual) { setNovoCli(null); setF({ ...f, cliente_id: igual.id, contato_id: '' }); return }
    setCriandoCli(true); setErro('')
    const r = await supabase.from('clientes').insert({ nome, telefone: novoCli.tel.trim() || null, categoria: 'avulso', recorrente: false }).select('id,nome').single()
    if (r.error) { setCriandoCli(false); setErro('Não deu para criar o cliente: ' + r.error.message); return }
    let contato_id = ''
    if (novoCli.contato.trim()) {
      const k = await supabase.from('cliente_contatos').insert({ cliente_id: r.data.id, nome: novoCli.contato.trim(), telefone: novoCli.tel.trim() || null, principal: true }).select('id').single()
      if (!k.error) contato_id = k.data.id
    }
    setCriados([...criados, r.data])
    setF({ ...f, cliente_id: r.data.id, contato_id })
    setNovoCli(null); setCriandoCli(false)
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true); setErro('')
    const dados = {
      ...f,
      tipo: tipoEspaco === 'pessoal' ? 'pessoal' : f.tipo,
      destaque: tipoEspaco === 'pessoal' ? false : f.destaque,
      salas_extras: tipoEspaco === 'sala' && !inteiro ? f.salas_extras.filter((x) => x !== f.espaco_id) : [],
      produtos: produtosTxt.split(',').map((x) => x.trim()).filter(Boolean),
      cliente_id: f.cliente_id || null,
      contato_id: f.contato_id || null,
      espaco_id: f.espaco_id || null,
      responsavel_backup: pessoal ? null : f.responsavel_backup || null,
      inicio: new Date(f.inicio).toISOString(),
      fim: new Date(f.fim).toISOString(),
      montagem_inicio: f.montagem_inicio && !pessoal ? new Date(f.montagem_inicio).toISOString() : null,
      reuniao_em: f.reuniao_em ? new Date(f.reuniao_em).toISOString() : null,
      obs_parceiros: f.obs_parceiros.trim() || null,
      fundo_infinito: usaE3 && f.fundo_infinito ? f.fundo_infinito : null,
      fundo_pintado: usaE3 && f.fundo_infinito ? f.fundo_pintado : null,
      fundo_pintor: usaE3 && f.fundo_infinito && f.fundo_pintado === false ? f.fundo_pintor || null : null,
      fundo_pintou_por: usaE3 && f.fundo_infinito && f.fundo_pintado === true ? f.fundo_pintou_por.trim() || null : null,
      fundo_motivo: usaE3 && !f.fundo_infinito ? f.fundo_motivo.trim() || null : null,
    }
    const bloqueado = cams.map((c) => cartoes.find((x) => x.id === c.cartao_id)).find((x) => x && x.status === 'sem_backup' && x.job_id !== job?.id)
    if (bloqueado) { setErro(`O cartão ${bloqueado.numero} tem material sem backup (${bloqueado.conteudo || ''}). Faça o backup antes de usar.`); setSalvando(false); return }
    if (new Date(dados.fim) <= new Date(dados.inicio)) { setErro('O fim precisa ser depois do início.'); setSalvando(false); return }
    if (dados.fundo_infinito && dados.fundo_pintado == null) { setErro('Estúdio 3: diga se o fundo infinito já está pintado.'); setSalvando(false); return }
    if (dados.fundo_infinito && dados.fundo_pintado === false && !dados.fundo_pintor) { setErro('Estúdio 3: escolha quem vai pintar o fundo infinito.'); setSalvando(false); return }
    if (usaE3 && !dados.fundo_infinito && !dados.fundo_motivo) { setErro('Estúdio 3: explique por que não vai usar o fundo infinito (não precisa pintar).'); setSalvando(false); return }
    if (dados.fundo_infinito && dados.fundo_pintado === true && !dados.fundo_pintou_por) { setErro('Estúdio 3: diga quem pintou o fundo infinito.'); setSalvando(false); return }
    const r22 = regra22h(dados, espacos, equips)
    if (r22 === 'bloqueio') { setErro(MSG_BARULHO_22H); setSalvando(false); return }

    if (precisaPreparo && !prontoOk && !f.montagem_inicio) { setErro('Confirme quando a sala vai ser preparada: escolha "Já está pronta" ou quanto tempo antes vai montar.'); setSalvando(false); return }
    dados.preparo_por = f.preparo_por || (precisaPreparo ? perfil.id : null)
    if (inteiro && !admin && !f.reuniao_em) { setErro('Evento com o estúdio inteiro precisa de uma reunião de alinhamento marcada.'); setSalvando(false); return }
    if (novo) dados.status = (inteiro && !admin) || (varias && !gestao) || (r22 === 'aprovacao' && !gestao) ? 'aguardando_aprovacao' : 'confirmado'

    if (conflitos.length) { setErro(`Esse horário bate com "${conflitos[0].titulo}". Mude o horário ou a sala, ou peça para negociar no aviso vermelho lá em cima.`); setSalvando(false); return }
    // conflito de sala (estúdio inteiro conflita com qualquer sala)
    if (tipoEspaco === 'sala' && dados.espaco_id) {
      const idInteiro = espacos.find((e) => e.nome?.startsWith('Estúdio inteiro'))?.id
      const alvo = inteiro ? salas.map((e) => e.id) : [dados.espaco_id, idInteiro].filter(Boolean)
      let q = supabase.from('jobs').select('id,titulo,inicio,fim,criado_em,autor:criado_por(nome)').in('espaco_id', alvo).neq('status', 'cancelado')
        .lt('inicio', dados.fim).gt('fim', dados.inicio)
      if (!novo) q = q.neq('id', job.id)
      const { data: conflito } = await q
      const todas = [...alvo, ...(dados.salas_extras || [])]
      let q2 = supabase.from('jobs').select('id,titulo,inicio,fim,criado_em,autor:criado_por(nome)').overlaps('salas_extras', todas).neq('status', 'cancelado').lt('inicio', dados.fim).gt('fim', dados.inicio)
      if (!novo) q2 = q2.neq('id', job.id)
      let q3 = supabase.from('jobs').select('id,titulo,inicio,fim,criado_em,autor:criado_por(nome)').in('espaco_id', (dados.salas_extras || []).length ? dados.salas_extras : ['00000000-0000-0000-0000-000000000000']).neq('status', 'cancelado').lt('inicio', dados.fim).gt('fim', dados.inicio)
      if (!novo) q3 = q3.neq('id', job.id)
      const [{ data: c2 }, { data: c3 }] = await Promise.all([q2, q3])
      const choque = [...(conflito || []), ...(c2 || []), ...(c3 || [])][0]
      if (choque) { setErro(`Conflito de sala com "${choque.titulo}" (${hora(choque.inicio)}–${hora(choque.fim)}), agendado${choque.autor?.nome ? ' por ' + choque.autor.nome.split(' ')[0] : ''} em ${dataCurta(choque.criado_em)} às ${hora(choque.criado_em)}.`); setSalvando(false); return }
    }

    const r = novo
      ? await supabase.from('jobs').insert(dados).select().single()
      : await supabase.from('jobs').update(dados).eq('id', job.id).select().single()
    if (r.error) { setErro(r.error.message); setSalvando(false); return }
    const salvo = r.data
    if (novo && aoSalvar) await aoSalvar(salvo)
    await supabase.from('job_equipe').delete().eq('job_id', salvo.id)
    if (equipe.length) await supabase.from('job_equipe').insert(equipe.map((p) => ({ job_id: salvo.id, perfil_id: p })))
    if (gestao) {
      await supabase.from('job_fornecedores').delete().eq('job_id', salvo.id)
      const linhas = forns.filter((x) => x.nome?.trim()).map((x) => ({ job_id: salvo.id, fornecedor_id: x.fornecedor_id || null, nome: x.nome.trim(), funcao: x.funcao?.trim() || null, observacao: x.observacao?.trim() || null, confirmado: !!x.confirmado }))
      if (linhas.length) await supabase.from('job_fornecedores').insert(linhas)
    }
    // câmeras e cartões
    const usados = cams.filter((c) => c.cartao_id)
    const antes = cartoes.filter((c) => c.job_id === salvo.id && c.status === 'em_uso' && !usados.some((u) => u.cartao_id === c.id))
    for (const c of antes) await supabase.from('cartoes').update({ status: 'livre', job_id: null, camera: null, conteudo: null, responsavel_id: null }).eq('id', c.id)
    for (const u of usados) {
      const atual = cartoes.find((c) => c.id === u.cartao_id)
      const status = atual?.status === 'sem_backup' && atual.job_id === salvo.id ? 'sem_backup' : 'em_uso'
      await supabase.from('cartoes').update({ status, job_id: salvo.id, camera: u.camera, conteudo: salvo.titulo, responsavel_id: u.responsavel_id || null, atualizado_em: new Date().toISOString() }).eq('id', u.cartao_id)
    }
    if (novo && !pessoal) await gerarRotinas(salvo)
    // ao terminar, quem usou deixa a sala pronta na formação padrão
    if (precisaPreparo && salvo.espaco_id) {
      const nomes = [salvo.espaco_id, ...(salvo.salas_extras || [])].map((id) => espacos.find((e) => e.id === id)?.nome).filter(Boolean)
      const fimJ = new Date(salvo.fim)
      const prazo = fimJ.getHours() >= 21 || fimJ.getHours() < 7 ? (() => { const x = new Date(fimJ); if (fimJ.getHours() >= 21) x.setDate(x.getDate() + 1); x.setHours(10, 0, 0, 0); return x })() : new Date(fimJ.getTime() + 3600000)
      const tarefaSala = { titulo: `Deixar ${nomes.join(' e ')} pronto para o próximo · ${salvo.titulo}`, descricao: `Depois de "${salvo.titulo}": arrumar, limpar e voltar ${nomes.join(', ')} para a formação padrão. Ao concluir, o sistema marca a sala como pronta com seu nome e horário.`, categoria: 'limpeza', job_id: salvo.id, espaco_id: salvo.espaco_id, responsavel_id: dados.preparo_por || perfil.id, prazo: prazo.toISOString() }
      const { data: ja } = await supabase.from('tarefas').select('id,status').eq('job_id', salvo.id).not('espaco_id', 'is', null).limit(1)
      if (ja?.[0]) { if (ja[0].status !== 'feita') await supabase.from('tarefas').update(tarefaSala).eq('id', ja[0].id) }
      else await supabase.from('tarefas').insert({ ...tarefaSala, status: 'a_fazer', prioridade: 2 })
    }
    if (!pessoal) {
      const foto = f.tem_foto && !job?.tem_foto, video = f.tem_video && !job?.tem_video
      if (foto || video) await gerarLinhas(salvo, { foto, video, produtos: salvo.produtos || [], quemVideo: f.responsavel_backup || perfil?.id })
    }
    if (tipoEspaco === 'sala' && f.apoio.length) {
      const { data: ja } = await supabase.from('checklist_itens').select('texto').eq('job_id', salvo.id).eq('grupo', 'Recepção e apoio')
      const faltam = f.apoio.map((k) => APOIO[k]).filter((t) => !(ja || []).some((x) => x.texto === t))
      if (faltam.length) await supabase.from('checklist_itens').insert(faltam.map((texto, k) => ({ job_id: salvo.id, grupo: 'Recepção e apoio', texto, ordem: 100 + k })))
    }

    // repetição: cria as próximas ocorrências
    if (novo && rep.tipo && rep.ate) {
      const limite = new Date(rep.ate + 'T23:59')
      const serie = crypto.randomUUID()
      const ini0 = new Date(dados.inicio), dur = new Date(dados.fim) - ini0
      const antesMont = dados.montagem_inicio ? ini0 - new Date(dados.montagem_inicio) : null
      const dias = rep.tipo === 'mensal' ? [] : (rep.dias.length ? rep.dias : [ini0.getDay()])
      await supabase.from('jobs').update({ serie_id: serie, repeticao: rep.tipo, dias_semana: dias.length ? dias : null }).eq('id', salvo.id)
      const datas = []
      if (rep.tipo === 'mensal') {
        for (let n = 1; n <= 36; n++) { const x = new Date(ini0); x.setMonth(x.getMonth() + n); if (x > limite) break; datas.push(x) }
      } else {
        const semana0 = Math.floor((ini0 - new Date(2026, 0, 4)) / (7 * 86400000))
        for (let n = 1; n <= 400; n++) {
          const x = new Date(ini0); x.setDate(x.getDate() + n)
          if (x > limite) break
          const semana = Math.floor((x - new Date(2026, 0, 4)) / (7 * 86400000))
          if (dias.includes(x.getDay()) && (rep.tipo !== 'quinzenal' || (semana - semana0) % 2 === 0)) datas.push(x)
        }
      }
      const copias = datas.map((x) => ({ ...dados, inicio: x.toISOString(), fim: new Date(x.getTime() + dur).toISOString(), montagem_inicio: antesMont !== null ? new Date(x.getTime() - antesMont).toISOString() : null, serie_id: serie, repeticao: rep.tipo, dias_semana: dias.length ? dias : null }))
      if (copias.length) {
        const { data: criados } = await supabase.from('jobs').insert(copias).select()
        for (const c of criados || []) {
          if (equipe.length) await supabase.from('job_equipe').insert(equipe.map((p) => ({ job_id: c.id, perfil_id: p })))
          if (!pessoal) await gerarRotinas(c)
        }
      }
    }
    onFechar(true)
  }

  async function decidir(ok) {
    await supabase.from('jobs').update(ok ? { status: 'confirmado', aprovado_por: perfil.id, aprovado_em: new Date().toISOString() } : { status: 'cancelado' }).eq('id', job.id)
    onFechar(true)
  }

  async function cancelar() {
    if (!confirm('Cancelar este job?')) return
    await supabase.from('jobs').update({ status: 'cancelado' }).eq('id', job.id)
    onFechar(true)
  }

  return (
    <div className="modal-fundo" onClick={() => onFechar(false)}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>{novo ? 'Novo agendamento' : 'Editar agendamento'}</h2>
        {!novo && <CarimboAgendamento job={job} />}
        {aguardando && <div className="alerta" style={{ background: '#B54708' }}><span className="tag" style={{ color: '#B54708' }}>AGUARDANDO APROVAÇÃO</span><b style={{ flex: 1 }}>{(job.salas_extras || []).length ? 'Pré-reserva usando mais de uma sala' : 'Uso do estúdio inteiro'}{job.reuniao_em ? ` · reunião ${new Date(job.reuniao_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}</b>
          {(job.espaco_id && espacos.find((e) => e.id === job.espaco_id)?.nome?.startsWith('Estúdio inteiro') ? admin : gestao) && <><button type="button" className="btn peq" onClick={() => decidir(true)}>Aprovar</button><button type="button" className="btn sec peq" onClick={() => decidir(false)}>Recusar</button></>}</div>}
        {job?.de_parceiro
          ? <div className="parc-produtora parceiro"><span className="sub">Agendamento de parceiro · parceria de utilização do espaço</span><b>Produção: {job.produtora}</b><span className="sub">{[job.produtora_cnpj && 'CNPJ ' + job.produtora_cnpj, job.cliente_parceiro && 'Cliente do parceiro: ' + job.cliente_parceiro].filter(Boolean).join(' · ') || 'Não faz parte da produção da Solaira Audiovisual.'}</span></div>
          : <div className="parc-produtora"><span className="sub">Produção</span><b>{job?.produtora || 'Solaira Produções Artísticas e Musicais Ltda'}</b></div>}
        {job?.de_parceiro && <TermoDoJob job={job} />}
        <div className="form">
          <div className="form-secao">1 · Quando e onde</div>
          <label className="campo">Início<DataHora required value={f.inicio} onChange={muda('inicio')} {...(noEstudio ? { de: '07:00', ate: '21:30' } : {})} /></label>
          <label className="campo">Fim<DataHora required value={f.fim} onChange={muda('fim')} {...(noEstudio ? { de: '07:30', ate: '22:00' } : {})} /></label>
          {!pessoal && <label className="campo">Chegada / montagem<DataHora value={f.montagem_inicio} {...(noEstudio ? { de: '07:00', ate: '21:30' } : {})} onChange={(e) => { setChegadaManual(true); setF({ ...f, montagem_inicio: e.target.value }) }} />
            <span className="sub">{chegadaManual ? <>ajustada à mão · <button type="button" className="link-btn" onClick={() => setChegadaManual(false)}>voltar ao padrão</button></> : minAntes ? `automático: ${minAntes >= 60 ? minAntes / 60 + 'h' : minAntes + ' min'} antes do início` : 'sem chegada antecipada'}</span></label>}
          {novo && <label className="campo">Repetir
            <select value={rep.tipo} onChange={(e) => setRep({ ...rep, tipo: e.target.value })}>
              <option value="">Não repete</option><option value="semanal">Toda semana</option><option value="quinzenal">A cada 2 semanas</option><option value="mensal">Todo mês</option>
            </select>
          </label>}
          {novo && (rep.tipo === 'semanal' || rep.tipo === 'quinzenal') && <div className="campo" style={{ gridColumn: '1 / -1' }}>Em quais dias
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d, i) => {
                const on = rep.dias.includes(i) || (!rep.dias.length && new Date(f.inicio).getDay() === i)
                return <button type="button" key={d} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => { const base = rep.dias.length ? rep.dias : [new Date(f.inicio).getDay()]; setRep({ ...rep, dias: base.includes(i) ? base.filter((x) => x !== i) : [...base, i] }) }}>{d}</button>
              })}
            </div>
          </div>}
          {novo && rep.tipo === 'mensal' && <div className="campo">Repete<span className="sub">todo dia {new Date(f.inicio).getDate()} de cada mês</span></div>}
          {novo && rep.tipo && <label className="campo">Repetir até<input type="date" required value={rep.ate} onChange={(e) => setRep({ ...rep, ate: e.target.value })} /></label>}
          {!novo && job?.repeticao && <div className="campo">Repetição<span className="pill p-blu" style={{ alignSelf: 'flex-start' }}>evento recorrente · {job.repeticao}</span></div>}
          <div className="campo" style={{ gridColumn: '1 / -1' }}>Onde
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[['sala', 'Estúdio'], ['externo', 'Externo'], ['pessoal', 'Pessoal']].map(([k, v]) => (
                <button type="button" key={k} className={'btn peq ' + (tipoEspaco === k ? '' : 'sec')} onClick={() => escolherOnde(k)}>{v}</button>
              ))}
            </div>
          </div>
          {tipoEspaco === 'sala' && <label className="campo">Qual sala
            <select value={f.espaco_id} onChange={muda('espaco_id')}>{salas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select>
            {!inteiro && <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}><span className="sub">Também usa:</span>
              {salas.filter((s) => s.id !== f.espaco_id && !s.nome?.startsWith('Estúdio inteiro')).map((s) => { const on = f.salas_extras.includes(s.id); return <button type="button" key={s.id} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => setF({ ...f, salas_extras: on ? f.salas_extras.filter((x) => x !== s.id) : [...f.salas_extras, s.id] })}>{on ? '✓ ' : '+ '}{s.nome}</button> })}
            </span>}
          </label>}
          {conflitos.length > 0 && <div className="campo" style={{ gridColumn: '1 / -1' }}><ConflitoSala conflitos={conflitos} pedido={pedidoTxt} /></div>}
          <div className="form-secao">2 · Sobre o evento</div>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Título
            <input required value={f.titulo} onChange={muda('titulo')} placeholder="Ex.: Podcast Carlitos ep. 13" />
          </label>
          <label className="campo">Tipo
            <select value={f.tipo} onChange={(e) => mudarTipo(e.target.value)}>{Object.entries(TIPOS_JOB).filter(([k]) => k !== 'evento_externo' || f.tipo === k).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label className="campo">Cliente
            <select value={novoCli ? '__novo' : f.cliente_id} onChange={(e) => { if (e.target.value === '__novo') { setNovoCli({ nome: '', contato: '', tel: '' }); return } setNovoCli(null); setF({ ...f, cliente_id: e.target.value, contato_id: '' }) }}>
              <option value="">—</option>
              <option value="__novo">+ Criar novo cliente…</option>
              {[...clientes, ...criados.filter((c) => !clientes.some((x) => x.id === c.id))].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          {novoCli && (
            <div className="cli-rapido" style={{ gridColumn: '1 / -1' }}>
              <b>Novo cliente rápido</b><span className="sub"> · o resto do cadastro (CNPJ, endereço) dá para completar depois em Clientes</span>
              <div className="cli-rapido-campos">
                <input aria-label="Nome do cliente" autoFocus placeholder="Cliente ou empresa *" value={novoCli.nome} onChange={(e) => setNovoCli({ ...novoCli, nome: e.target.value })} />
                <input aria-label="Contato" placeholder="Quem é o contato (opcional)" value={novoCli.contato} onChange={(e) => setNovoCli({ ...novoCli, contato: e.target.value })} />
                <input aria-label="WhatsApp" inputMode="tel" placeholder="WhatsApp (opcional)" value={novoCli.tel} onChange={(e) => setNovoCli({ ...novoCli, tel: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" className="btn peq" disabled={!novoCli.nome.trim() || criandoCli} onClick={criarCliente}>{criandoCli ? 'Criando…' : 'Criar e usar'}</button>
                <button type="button" className="btn sec peq" onClick={() => setNovoCli(null)}>Cancelar</button>
              </div>
            </div>
          )}
          {contatos.length > 0 && <label className="campo">Contato (quem pediu)
            <select value={f.contato_id} onChange={muda('contato_id')}><option value="">—</option>{contatos.map((k) => <option key={k.id} value={k.id}>{k.nome}{k.cargo ? ` · ${k.cargo}` : ''}{k.demanda ? ` · ${k.demanda}` : ''}</option>)}</select>
          </label>}
          {usaE3 && <Estudio3 f={f} setF={setF} pessoas={pessoas} equips={equips} />}
          {inteiro && <div className="campo" style={{ gridColumn: '1 / -1' }}><div className="pill p-amb" style={{ whiteSpace: 'normal', padding: 10 }}>Usa todas as salas: {admin ? 'como você é administrador, fica confirmado direto.' : 'precisa da autorização do Henrique. Marque a reunião de alinhamento; o pedido aparece para ele aprovar.'}</div></div>}
          {inteiro && <label className="campo">Reunião de alinhamento<DataHora value={f.reuniao_em} onChange={muda('reuniao_em')} /></label>}
          {externo && <label className="campo">Endereço / local externo<input value={f.local_externo} onChange={muda('local_externo')} placeholder="Ex.: Teatro Maestro Franklin" /></label>}
          {pessoal && <label className="campo">Onde (opcional)<input value={f.local_externo} onChange={muda('local_externo')} placeholder="Ex.: médico, escola do filho" /></label>}
          {tipoEspaco === 'sala' && !inteiro && f.salas_extras.filter((x) => x !== f.espaco_id).length > 0 && <div className="campo" style={{ gridColumn: '1 / -1' }}><div className="pill p-amb" style={{ whiteSpace: 'normal', padding: 10, display: 'block' }}>Este agendamento ocupa <b>{1 + f.salas_extras.filter((x) => x !== f.espaco_id).length} salas</b>: {[f.espaco_id, ...f.salas_extras.filter((x) => x !== f.espaco_id)].map((id) => espacos.find((e) => e.id === id)?.nome).filter(Boolean).join(', ')}. Confira se todas são mesmo necessárias, porque elas ficam bloqueadas para os outros nesse horário.</div></div>}
          {tipoEspaco === 'sala' && !gestao && <div className="campo" style={{ gridColumn: '1 / -1' }}><div className="aviso-controle">A Sala de controle é de acesso exclusivo da equipe e da direção da Solaira.</div></div>}
          {varias && !gestao && <div className="campo" style={{ gridColumn: '1 / -1' }}><div className="pill p-amb" style={{ whiteSpace: 'normal', padding: 10 }}>Usa mais de uma sala: vai como <b>pré-reserva</b> e precisa da aprovação da gestão (Henrique, Débora ou Rafaela).</div></div>}
          {(f.tipo === 'edicao' || f.tipo === 'mixagem') && tipoEspaco === 'sala' && porNome('Estúdio 1') && f.espaco_id !== porNome('Estúdio 1') && (
            <div className="campo" style={{ gridColumn: '1 / -1' }}>Essa edição vai ter gravação ou precisa de silêncio no Estúdio 1?
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={'btn peq ' + (f.salas_extras.includes(porNome('Estúdio 1')) ? '' : 'sec')} onClick={() => setF({ ...f, salas_extras: [...new Set([...f.salas_extras, porNome('Estúdio 1')])] })}>Sim, reservar o Estúdio 1 junto</button>
                <button type="button" className={'btn peq ' + (!f.salas_extras.includes(porNome('Estúdio 1')) ? '' : 'sec')} onClick={() => setF({ ...f, salas_extras: f.salas_extras.filter((x) => x !== porNome('Estúdio 1')) })}>Não, só a Sala de mixagem</button>
              </div>
            </div>
          )}
          {precisaPreparo && (
            <div className="campo" style={{ gridColumn: '1 / -1' }}>A sala vai estar pronta para começar?
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[[0, 'Já está pronta'], [30, '30 min antes'], [60, '1h antes'], [120, '2h antes']].map(([m, r]) => (
                  <button type="button" key={m} className="btn sec peq" onClick={() => { setChegadaManual(true); setProntoOk(true); setF({ ...f, montagem_inicio: m ? paraInput(new Date(new Date(f.inicio).getTime() - m * 60000)) : f.inicio }) }}>{r}</button>
                ))}
                <select className="delegar" value={f.preparo_por} onChange={muda('preparo_por')} aria-label="Quem prepara e depois deixa a sala pronta"><option value="">quem prepara: eu</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
              </div>
              <span className="sub">Quem prepara também deixa a sala pronta na formação padrão quando terminar (vira uma tarefa com prazo).</span>
            </div>
          )}
          {!pessoal && <label className="campo">Responsável pelo backup
            <select value={f.responsavel_backup} onChange={muda('responsavel_backup')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          </label>}
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={f.equipe_toda} onChange={muda('equipe_toda')} style={{ minHeight: 0, width: 18, height: 18 }} /> Equipe toda
          </label>
          {!pessoal && <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, gridColumn: '1 / -1' }}>
            <input type="checkbox" checked={f.cenario_montado} onChange={muda('cenario_montado')} style={{ minHeight: 0, width: 18, height: 18 }} /> <span><b>{['gravacao_audio', 'mixagem', 'ensaio'].includes(f.tipo) ? 'Estúdio já configurado para receber a gravação' : 'Equipamentos e cenário já montados'}</b> <span className="sub">· continuidade de outro dia, chegada de 30 min</span></span>
          </label>}
          {!pessoal && <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, gridColumn: '1 / -1' }}>
            <input type="checkbox" checked={!!f.captura} onChange={muda('captura')} style={{ minHeight: 0, width: 18, height: 18 }} /> <span><b>Vai ter filmagem, foto ou gravação</b> <span className="sub">· só assim a Torre pede câmera e cartão e o backup entra nas tarefas</span></span>
          </label>}
          {!pessoal && <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, gridColumn: '1 / -1' }}>
            <input type="checkbox" checked={f.destaque} onChange={muda('destaque')} style={{ minHeight: 0, width: 18, height: 18 }} /> <span><b>Em destaque no dashboard</b> <span className="sub">· externo, podcast ou gravação grande que pede mais cuidado</span></span>
          </label>}
          {!pessoal && !!equips.length && <div className="campo" style={{ gridColumn: '1 / -1' }}>Equipamentos reservados
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {equips.filter((e) => (MUSICA.includes(f.tipo) || !e.de_banda || f.equipamentos.includes(e.id)) && !(usaE3 && ILUMINACAO.includes(e.nome))).map((e) => { const on = f.equipamentos.includes(e.id); return <button type="button" key={e.id} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => setF({ ...f, equipamentos: on ? f.equipamentos.filter((x) => x !== e.id) : [...f.equipamentos, e.id] })}>{on ? '✓ ' : '+ '}{e.nome}</button> })}
            </div>
            {avisoEquip.map((a) => <div key={a} className="pill p-red" style={{ whiteSpace: 'normal', padding: '8px 10px', marginTop: 4 }}>{a}. Esse equipamento não vai estar disponível.</div>)}
          </div>}
          {!pessoal && <div className="campo" style={{ gridColumn: '1 / -1' }}>Entregas deste evento
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className={'btn peq ' + (f.tem_foto ? '' : 'sec')} disabled={job?.tem_foto} onClick={() => setF({ ...f, tem_foto: !f.tem_foto })}>{f.tem_foto ? '✓ ' : '+ '}Tem foto</button>
              <button type="button" className={'btn peq ' + (f.tem_video ? '' : 'sec')} disabled={job?.tem_video} onClick={() => setF({ ...f, tem_video: !f.tem_video })}>{f.tem_video ? '✓ ' : '+ '}Tem vídeo</button>
            </div>
            <input value={produtosTxt} onChange={(e) => setProdutosTxt(e.target.value)} placeholder="Produtos / sessões, separados por vírgula (ex.: Infantil, Fundamental, Aftermovie)" style={{ marginTop: 6 }} />
            <span className="sub">Ao salvar, a pós-produção é criada: foto (com a fotógrafa) backup → decupagem → edição → entrega; vídeo backup → edição → entrega. Uma edição e uma entrega para cada produto.</span>
          </div>}
          {tipoEspaco === 'sala' && <div className="campo" style={{ gridColumn: '1 / -1' }}>Recepção e apoio
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {Object.entries(APOIO).map(([k, v]) => { const on = f.apoio.includes(k); return <button type="button" key={k} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => setF({ ...f, apoio: on ? f.apoio.filter((x) => x !== k) : [...f.apoio, k] })}>{v}</button> })}
            </div>
            <span className="sub">Vira item no checklist do evento e aparece no dashboard.</span>
          </div>}
        </div>
        <div className="campo">Equipe escalada
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {pessoas.map((p) => {
              const on = equipe.includes(p.id)
              return <button type="button" key={p.id} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => setEquipe(on ? equipe.filter((x) => x !== p.id) : [...equipe, p.id])}>{p.nome}</button>
            })}
            {!pessoas.length && <span className="vazio">Libere a equipe em "Equipe e acessos" para escalar pessoas.</span>}
          </div>
        </div>
        {gestao && !pessoal && <div className="campo">Fornecedores que precisamos neste evento
          {forns.map((x, i) => {
            const muda = (c) => setForns(forns.map((y, k) => (k === i ? { ...y, ...c } : y)))
            const cad = fornCad.find((c) => c.id === x.fornecedor_id)
            return <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr)', gap: 6, margin: '6px 0', padding: 8, border: '1px solid var(--line)', borderRadius: 10 }}>
              <select value={x.fornecedor_id || (x.nome ? '_outro' : '')} onChange={(e) => { const v = e.target.value; if (v === '_outro') return muda({ fornecedor_id: '', nome: x.fornecedor_id ? '' : x.nome }); const c = fornCad.find((k) => k.id === v); muda({ fornecedor_id: v, nome: c?.nome || '', funcao: x.funcao || c?.funcoes?.[0] || '' }) }}>
                <option value="">— escolha o fornecedor —</option>
                {fornCad.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.funcoes?.length ? ' · ' + c.funcoes.join(', ') : ''}</option>)}
                <option value="_outro">Outra pessoa (digitar o nome)</option>
              </select>
              <input value={x.funcao} onChange={(e) => muda({ funcao: e.target.value })} placeholder="Função (ex.: drone, iluminação)" list="funcoes-forn" />
              {!x.fornecedor_id && <input style={{ gridColumn: '1 / -1' }} value={x.nome} onChange={(e) => muda({ nome: e.target.value })} placeholder="Nome (se não está no cadastro)" />}
              <input style={{ gridColumn: '1 / -1' }} value={x.observacao} onChange={(e) => muda({ observacao: e.target.value })} placeholder="Preciso de… (ex.: chegar às 18h, trazer a bateria extra)" />
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={x.confirmado} onChange={(e) => muda({ confirmado: e.target.checked })} style={{ minHeight: 0, width: 18, height: 18 }} /> Já confirmou presença</label>
              <button type="button" className="btn sec peq" style={{ justifySelf: 'end' }} onClick={() => setForns(forns.filter((_, k) => k !== i))}>Tirar</button>
            </div>
          })}
          <datalist id="funcoes-forn">{['Drone', 'Iluminação', 'Brigadista', 'Eletricista', 'Carregador', 'Consultoria de áudio'].map((n) => <option key={n} value={n} />)}</datalist>
          <div><button type="button" className="btn sec peq" onClick={() => setForns([...forns, { fornecedor_id: '', nome: '', funcao: '', observacao: '', confirmado: false }])}>+ Adicionar fornecedor</button></div>
          <span className="sub">Quem de fora precisamos neste evento. Aparece no detalhe do evento para a equipe. O pagamento continua em Fornecedores e despesas.</span>
        </div>}
        {!pessoal && (f.captura || cams.length > 0) && <div className="campo">Câmeras e cartões
          {cams.map((c, i) => {
            const opcoes = cartoes.filter((x) => x.status === 'livre' || x.job_id === job?.id || x.id === c.cartao_id)
            return (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) minmax(0,1fr) minmax(0,1.3fr) auto', gap: 8 }}>
                <input placeholder="Câmera e lente (ex.: A6400 · 18-135)" value={c.camera} onChange={(e) => setCams(cams.map((x, j) => j === i ? { ...x, camera: e.target.value } : x))} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px' }} />
                <select value={c.cartao_id} onChange={(e) => setCams(cams.map((x, j) => j === i ? { ...x, cartao_id: e.target.value } : x))} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 8px' }} aria-label="Cartão">
                  <option value="">Cartão…</option>
                  {opcoes.map((x) => <option key={x.id} value={x.id}>{x.numero}{x.status === 'sem_backup' ? ' (sem backup!)' : ''}</option>)}
                </select>
                <select value={c.responsavel_id} onChange={(e) => setCams(cams.map((x, j) => j === i ? { ...x, responsavel_id: e.target.value } : x))} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 8px' }} aria-label="Quem opera">
                  <option value="">Quem opera…</option>
                  {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
                <button type="button" className="btn sec peq" onClick={() => setCams(cams.filter((_, j) => j !== i))} aria-label="Remover câmera">×</button>
              </div>
            )
          })}
          <button type="button" className="btn sec peq" style={{ alignSelf: 'flex-start' }} onClick={() => setCams([...cams, { camera: '', cartao_id: '', responsavel_id: '' }])}>+ Câmera / cartão</button>
        </div>}
        {!pessoal && <label className="campo">Outros equipamentos e checklist
          <textarea value={f.necessidades} onChange={muda('necessidades')} placeholder="Ex.: A6400 nº3 + 17-135, Blackmagic, laptop, 2 tripés, cartões livres" />
        </label>}
        {!novo && !pessoal && <div className="card" style={{ background: 'var(--soft)' }}><Checklist jobId={job.id} /></div>}
        <label className="campo">Observações<textarea value={f.observacoes} onChange={muda('observacoes')} /></label>
        {!pessoal && !job?.de_parceiro && <label className="campo">Nota para os parceiros (opcional)<textarea value={f.obs_parceiros} onChange={muda('obs_parceiros')} placeholder="Opcional" style={{ minHeight: 60 }} /><span className="sub">Os parceiros veem o nome do agendamento, o cliente, o horário, as salas, os equipamentos e esta nota. As observações internas ficam escondidas.</span></label>}
        {!novo && <UltimasAlteracoes jobId={job.id} limite={5} />}
        {novo && !pessoal && <div className="sub">Ao salvar, as rotinas automáticas deste tipo de job (backup, fundo infinito, checklist…) são criadas sozinhas.</div>}
        {!erro && regra22h(f, espacos, equips) === 'bloqueio' && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{MSG_BARULHO_22H}</div>}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        {!novo && <div style={{ marginTop: 12 }}><DemandasDoJob job={job} /></div>}
        {!novo && <div style={{ marginTop: 12 }}><RegistroTeatro job={{ ...job, local_externo: f.local_externo }} /></div>}
        <div className="acoes">
          {!novo && admin && <button type="button" className="btn sec" onClick={cancelar} style={{ marginRight: 'auto', color: '#B42318' }}>Cancelar job</button>}
          <button type="button" className="btn sec" onClick={() => onFechar(false)}>Fechar</button>
          <button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}
