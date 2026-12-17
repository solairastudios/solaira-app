import { useSessao } from '../sessao'
import { Concluir, Delegar, NovaDemanda, usePessoas } from '../componentes/Delegar'
import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, hora, paraInput } from '../util'
import { useBase } from './Agenda'
import TarefaModal from '../componentes/TarefaModal'
import Icone from '../componentes/Icone'
import { usePosProducao, ETAPAS } from '../componentes/PosProducao'
import { motivoTrava } from '../travaTarefa'
import DataHora from '../componentes/DataHora'

// ordem em que o trabalho acontece, para ordenar por tipo
const ORDEM_TIPO = ['montagem', 'campo', 'job', 'backup', 'edicao', 'entrega', 'cobranca', 'limpeza', 'manutencao', 'social', 'geral']

const CATEGORIAS = { geral: 'Geral', job: 'Job', backup: 'Backup', edicao: 'Edição', entrega: 'Entrega ao cliente', montagem: 'Montagem', manutencao: 'Manutenção', campo: 'Em campo', limpeza: 'Limpeza', social: 'Social media', cobranca: 'Cobrança' }

export default function Tarefas() {
  const todas = usePessoas()
  const { pessoas } = useBase()
  const { perfil, gestao } = useSessao()
  const [filtro, setFiltro] = useState('abertas')
  const [ordem, setOrdem] = useState({ campo: 'prazo', dir: 'asc' })
  const ordenarPor = (campo) => setOrdem((o) => ({ campo, dir: o.campo === campo && o.dir === 'asc' ? 'desc' : 'asc' }))
  const [quem, setQuem] = useState('')
  const [nova, setNova] = useState(null)
  const [demanda, setDemanda] = useState(false)
  const [aberta, setAberta] = useState(null)
  const alvo = gestao ? quem : perfil.id
  const { dados } = useDados(() => {
    let q = supabase.from('tarefas').select('*, responsavel:responsavel_id(nome,cor), quem:delegado_por(nome), feitoPor:concluida_por(nome), jobs!tarefas_job_id_fkey(titulo,fim), bloqueio:depende_de(titulo,status)').order(filtro === 'abertas' ? 'prazo' : 'concluida_em', { ascending: filtro === 'abertas', nullsFirst: false })
    if (filtro === 'abertas') q = q.in('status', ['a_fazer', 'fazendo', 'aguardando'])
    else if (filtro === 'encerradas') q = q.eq('status', 'cancelada').limit(100)
    else q = q.eq('status', 'feita').limit(100)
    if (alvo === 'sem') q = q.is('responsavel_id', null)
    else if (alvo === 'delegadas') q = q.eq('delegado_por', perfil.id)
    else if (alvo) q = q.eq('responsavel_id', alvo)
    return q
  }, ['tarefas'], [filtro, alvo])
  const abertasTodas = useDados(() => gestao ? supabase.from('tarefas').select('responsavel_id,prazo').in('status', ['a_fazer', 'fazendo', 'aguardando']) : Promise.resolve({ data: [] }), ['tarefas'], [gestao]).dados || []
  const porPessoa = todas.map((p) => ({ ...p, n: abertasTodas.filter((t) => t.responsavel_id === p.id).length, atr: abertasTodas.filter((t) => t.responsavel_id === p.id && t.prazo && new Date(t.prazo) < new Date()).length })).filter((p) => p.n)
  const semDono = abertasTodas.filter((t) => !t.responsavel_id).length
  const tarefas = dados || []
  const comparar = (a, b) => {
    let r
    if (ordem.campo === 'nome') r = a.titulo.localeCompare(b.titulo, 'pt-BR', { sensitivity: 'base', numeric: true })
    else if (ordem.campo === 'tipo') { const i = (t) => { const k = ORDEM_TIPO.indexOf(t.categoria); return k < 0 ? 99 : k }; r = i(a) - i(b) || a.titulo.localeCompare(b.titulo, 'pt-BR') }
    else { // prazo: sem prazo sempre por último
      if (!a.prazo && !b.prazo) return 0
      if (!a.prazo) return 1
      if (!b.prazo) return -1
      r = new Date(a.prazo) - new Date(b.prazo)
    }
    return ordem.dir === 'asc' ? r : -r
  }
  const ordenadas = [...tarefas].sort(comparar)
  const livres = filtro === 'abertas' ? ordenadas.filter((t) => !motivoTrava(t)) : ordenadas
  const travadas = filtro === 'abertas' ? ordenadas.filter((t) => motivoTrava(t)) : []
  const seta = (campo) => ordem.campo === campo ? <Icone nome={ordem.dir === 'asc' ? 'setaCima' : 'setaBaixo'} tam={13} style={{ marginLeft: 4 }} /> : null
  const cab = (campo, nome) => <th><button type="button" className="th-ord" onClick={() => ordenarPor(campo)} title="Clique para ordenar; clique de novo para inverter" aria-label={`Ordenar por ${nome}`}>{nome}{seta(campo)}</button></th>

  async function status(t, s) {
    await supabase.from('tarefas').update({ status: s, concluida_em: s === 'feita' ? new Date().toISOString() : null }).eq('id', t.id)
  }

  const linha = (t) => {
                const atrasada = t.prazo && new Date(t.prazo) < new Date() && t.status !== 'feita'
                const trava = filtro === 'abertas' ? motivoTrava(t) : null
                return (
                  <tr key={t.id} className={trava ? 'tarefa-travada' : undefined}>
                    <td>{trava && <Icone nome="cadeado" tam={14} style={{ marginRight: 6 }} />}<button type="button" className="titulo-btn" onClick={() => setAberta(t.id)}><b>{t.titulo}</b></button>{trava && <div className="sub">{trava}{t.bloqueio && t.bloqueio.status !== 'feita' ? ': ' + t.bloqueio.titulo : ''}</div>}{t.quem && <div className="sub">delegada por {t.quem.nome.split(' ')[0]}{t.delegado_em ? ` em ${dataCurta(t.delegado_em)} ${hora(t.delegado_em)}` : ''}</div>}{t.status === 'feita' && <div className="sub">feita{t.feitoPor ? ' por ' + t.feitoPor.nome.split(' ')[0] : ''}{t.concluida_em ? ` em ${dataCurta(t.concluida_em)} ${hora(t.concluida_em)}` : ''}</div>}{t.status === 'feita' && (t.nota || t.link) && <div className="sub">✓ {t.nota || ''} {t.link && <a href={t.link} target="_blank" rel="noreferrer">link </a>}</div>}</td>
                    <td><span className={'pill ' + (t.categoria === 'backup' ? 'p-red' : 'p-gry')}>{CATEGORIAS[t.categoria] || t.categoria}</span></td>
                    <td>{t.status !== 'feita' ? <Delegar t={t} pessoas={todas} /> : t.responsavel?.nome || '—'}</td>
                    <td>{t.prazo ? <span className={atrasada ? 'pill p-red' : ''}>{dataCurta(t.prazo)} {hora(t.prazo)}</span> : '—'}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {t.status !== 'feita'
                        ? (trava ? <button type="button" className="btn peq" disabled>Fazer</button> : <Concluir t={t} />)
                        : <button className="btn sec peq" onClick={() => status(t, 'a_fazer')}>Reabrir</button>}
                    </td>
                  </tr>
                )
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">Ordens do dia, rotinas e pendências</div><h1>Tarefas</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={'btn ' + (filtro === 'abertas' ? '' : 'sec')} onClick={() => setFiltro('abertas')}>Em aberto</button>
          <button className={'btn ' + (filtro === 'feitas' ? '' : 'sec')} onClick={() => setFiltro('feitas')}>Feitas</button>
          <button className={'btn ' + (filtro === 'encerradas' ? '' : 'sec')} onClick={() => setFiltro('encerradas')} title="Preparação de eventos que já passaram">Encerradas</button>
          {gestao && <button className="btn sec" onClick={() => setDemanda(true)}>+ Demanda</button>}
          <button className="btn" onClick={() => setNova({ titulo: '', categoria: 'geral', responsavel_id: '', prazo: paraInput(new Date(Date.now() + 86400000)), prioridade: 2 })}>+ Nova tarefa</button>
        </div>
      </div>
      {gestao && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
          <span className="sub" style={{ marginRight: 4 }}>Ver:</span>
          <button className={'btn peq ' + (quem === '' ? '' : 'sec')} onClick={() => setQuem('')}>Todos</button>
          {porPessoa.map((p) => <button key={p.id} className={'btn peq ' + (quem === p.id ? '' : 'sec')} onClick={() => setQuem(p.id)}>{p.nome.split(' ')[0]} <span style={{ opacity: .6 }}>{p.n}</span>{p.atr ? <span style={{ color: 'var(--red-ink)', marginLeft: 4 }}>· {p.atr} atras.</span> : ''}</button>)}
          {!!semDono && <button className={'btn peq ' + (quem === 'sem' ? '' : 'sec')} onClick={() => setQuem('sem')}>Sem responsável <span style={{ opacity: .6 }}>{semDono}</span></button>}
          <button className={'btn peq ' + (quem === 'delegadas' ? '' : 'sec')} onClick={() => setQuem('delegadas')}>Delegadas por mim</button>
          <select value={porPessoa.some((p) => p.id === quem) || ['', 'sem', 'delegadas'].includes(quem) ? '' : quem} onChange={(e) => setQuem(e.target.value)} aria-label="Outra pessoa" className="delegar"><option value="">outra pessoa…</option>{todas.filter((p) => !porPessoa.some((x) => x.id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
        </div>
      )}
      <div className="card" style={{ overflowX: 'auto' }}>
        {!tarefas.length && <div className="vazio">Nenhuma tarefa aqui.</div>}
        {!!tarefas.length && (
          <table className="tabela">
            <thead><tr>{cab('nome', 'Tarefa')}{cab('tipo', 'Tipo')}<th>Responsável</th>{cab('prazo', 'Prazo')}<th></th></tr></thead>
            <tbody>
              {livres.map(linha)}
              {!!travadas.length && <tr className="tarefa-sep"><td colSpan={5}><Icone nome="cadeado" tam={13} style={{ marginRight: 6 }} />Ainda não dá para fazer · {travadas.length}</td></tr>}
              {travadas.map(linha)}
            </tbody>
          </table>
        )}
      </div>
      {aberta && <TarefaModal id={aberta} onFechar={() => setAberta(null)} />}
      {demanda && <NovaDemanda pessoas={todas} onFechar={() => setDemanda(false)} />}
      {nova && <NovaTarefa t={nova} pessoas={pessoas} abertas={tarefas} onFechar={() => setNova(null)} />}
    </>
  )
}

function NovaTarefa({ t, pessoas, abertas, onFechar }) {
  const { perfil } = useSessao()
  const [f, setF] = useState({ ...t, depende_de: '', job_id: '' })
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const posProducoes = usePosProducao().filter((g) => g.aberta)
  const etapas = ETAPAS.map((e) => e[0])
  // ao ligar a uma pós-produção, a tarefa precisa ser de uma das etapas (backup, edição ou entrega)
  const escolheProjeto = (e) => { const job_id = e.target.value; setF({ ...f, job_id, categoria: job_id && !etapas.includes(f.categoria) ? 'edicao' : f.categoria }) }
  async function salvar(e) {
    e.preventDefault()
    await supabase.from('tarefas').insert({ ...f, delegado_por: f.responsavel_id && f.responsavel_id !== perfil.id ? perfil.id : null, delegado_em: f.responsavel_id ? new Date().toISOString() : null, responsavel_id: f.responsavel_id || null, depende_de: f.depende_de || null, job_id: f.job_id || null, prazo: f.prazo ? new Date(f.prazo).toISOString() : null, prioridade: Number(f.prioridade) })
    onFechar()
  }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>Nova tarefa</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>O que precisa ser feito<input required value={f.titulo} onChange={muda('titulo')} placeholder="Ex.: Renderizar áudio do jingle" /></label>
          <label className="campo">Tipo<select value={f.categoria} onChange={muda('categoria')}>{Object.entries(CATEGORIAS).filter(([k]) => !f.job_id || etapas.includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="campo">Responsável<select value={f.responsavel_id} onChange={muda('responsavel_id')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label className="campo">Prazo<DataHora value={f.prazo} onChange={muda('prazo')} /></label>
          <label className="campo">Prioridade<select value={f.prioridade} onChange={muda('prioridade')}><option value={1}>Alta</option><option value={2}>Normal</option><option value={3}>Baixa</option></select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Relacionar a uma pós-produção (opcional)
            <select value={f.job_id} onChange={escolheProjeto}><option value="">Não relacionar</option>{posProducoes.map((g) => <option key={g.job.id} value={g.job.id}>{g.job.titulo}{g.job.clientes?.nome && !g.job.titulo.includes(g.job.clientes.nome) ? ' · ' + g.job.clientes.nome : ''}</option>)}</select>
            {f.job_id && <span className="sub" style={{ whiteSpace: 'normal' }}>A tarefa aparece na pós-produção, na etapa do tipo escolhido (backup, edição ou entrega).</span>}
          </label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Depende de outra tarefa (trava até ela ser feita)
            <select value={f.depende_de} onChange={muda('depende_de')}><option value="">—</option>{abertas.map((a) => <option key={a.id} value={a.id}>{a.titulo}</option>)}</select>
          </label>
        </div>
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button className="btn">Criar tarefa</button></div>
      </form>
    </div>
  )
}
