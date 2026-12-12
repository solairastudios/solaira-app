import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta } from '../util'
import { PosCard, usePosProducao, VIAS, estagio, criadaEm, proxEntrega } from '../componentes/PosProducao'

export default function PosProducao() {
  const [aba, setAba] = useState('andamento')
  const grupos = usePosProducao()
  const [ordem, setOrdem] = useState(() => { try { return JSON.parse(localStorage.getItem('pos-ordem')) || { campo: 'entrega', asc: true } } catch { return { campo: 'entrega', asc: true } } })
  const [todas, setTodas] = useState(false)
  const ordenar = (campo) => { const o = { campo, asc: ordem.campo === campo ? !ordem.asc : true }; setOrdem(o); try { localStorage.setItem('pos-ordem', JSON.stringify(o)) } catch {} }
  const chave = { nome: (g) => g.job.titulo.toLocaleLowerCase('pt-BR'), data: criadaEm, entrega: proxEntrega, status: estagio }[ordem.campo]
  const abertos = grupos.filter((g) => g.aberta).sort((a, b) => { const x = chave(a), y = chave(b); const c = typeof x === 'string' ? x.localeCompare(y, 'pt-BR') : x - y; return (ordem.asc ? c : -c) || proxEntrega(a) - proxEntrega(b) })
  const agora = new Date()
  const feitos = abertos.filter((g) => !g.job.fim || new Date(g.job.fim) <= agora)
  const futuros = abertos.filter((g) => g.job.fim && new Date(g.job.fim) > agora).sort((a, b) => new Date(a.job.inicio) - new Date(b.job.inicio))
  const libera = (g) => new Date(g.job.fim).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return (
    <>
      <div className="topo">
        <div><div className="sub">Captação → backup → edição → entrega ao cliente</div><h1>Pós-produção</h1></div>
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        <button className={'btn peq ' + (aba === 'andamento' ? '' : 'sec')} onClick={() => setAba('andamento')}>Em andamento <span style={{ opacity: .6 }}>{feitos.length}</span></button>
        <button className={'btn peq ' + (aba === 'entregas' ? '' : 'sec')} onClick={() => setAba('entregas')}>Entregas feitas</button>
      </div>
      {aba === 'andamento' && <>
        {!feitos.length && <div className="card vazio">Nenhum evento em pós-produção agora.{futuros.length ? ' As próximas aparecem abaixo, em Produções futuras.' : ''}</div>}
        {!!feitos.length && <div className="pos-ordem">
          <span className="sub">Ordenar por</span>
          {[['nome', 'Nome'], ['data', 'Data'], ['entrega', 'Entrega'], ['status', 'Status']].map(([k, n]) => <button key={k} className={'btn peq ' + (ordem.campo === k ? '' : 'sec')} onClick={() => ordenar(k)} title={{ nome: 'Ordem alfabética', data: 'Ordem em que foi criada', entrega: 'Entrega mais próxima', status: 'Captação → backup → edição → entrega' }[k]}>{n}{ordem.campo === k ? (ordem.asc ? ' ↑' : ' ↓') : ''}</button>)}
          <span style={{ flex: 1 }} />
          <button className="btn sec peq" onClick={() => setTodas(!todas)}>{todas ? 'Minimizar todas' : 'Abrir todas'}</button>
        </div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{feitos.map((g) => <PosCard key={g.job.id} g={g} recolhivel expandido={todas} />)}</div>
        {!!futuros.length && <div className="pos-futuras">
          <div className="pos-futuras-cab"><b>🗓 Produções futuras</b><span className="sub">A gravação ainda não aconteceu. As etapas ficam visíveis, mas só liberam quando o evento terminar.</span></div>
          {futuros.map((g) => (
            <div key={g.job.id} className="pos-futura">
              <span className="pos-libera">🔒 Libera {libera(g)}</span>
              <div inert aria-disabled="true"><PosCard g={g} recolhivel expandido /></div>
            </div>
          ))}
        </div>}
        <div className="sub" style={{ marginTop: 14 }}>Toque numa pós-produção para abrir e ver todas as etapas. Toque de novo no mesmo campo de ordenação para inverter a ordem. Na entrega, informe como foi enviada (WhatsApp, e-mail, Drive) e o link.</div>
      </>}
      {aba === 'entregas' && <Entregas />}
    </>
  )
}

function Entregas() {
  const { perfil } = useSessao()
  const [busca, setBusca] = useState('')
  const [nova, setNova] = useState(null)
  const lista = useDados(() => supabase.from('tarefas').select('id,titulo,link,entregue_via,concluida_em,jobs!tarefas_job_id_fkey(titulo,inicio,clientes(nome)),entregador:entregue_por(nome),responsavel:responsavel_id(nome)')
    .eq('categoria', 'entrega').eq('status', 'feita').order('concluida_em', { ascending: false }).limit(300), ['tarefas']).dados || []
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio,clientes(nome)').neq('status', 'cancelado').neq('tipo', 'pessoal').order('inicio', { ascending: false }).limit(200), ['jobs']).dados || []
  const b = busca.trim().toLowerCase()
  const vis = lista.filter((t) => !b || [t.titulo, t.jobs?.titulo, t.jobs?.clientes?.nome].join(' ').toLowerCase().includes(b))
  const oque = (t) => t.titulo.replace(/^Enviar ao cliente: /, '').replace(/ · .*$/, '')

  async function registrar(e) {
    e.preventDefault()
    const job = jobs.find((j) => j.id === nova.job_id)
    await supabase.from('tarefas').insert({
      titulo: `Enviar ao cliente: ${nova.oque} · ${job?.titulo || ''}`, categoria: 'entrega', job_id: nova.job_id || null, status: 'feita',
      concluida_em: new Date(nova.data + 'T12:00').toISOString(), prazo: new Date(nova.data + 'T12:00').toISOString(),
      link: nova.link || null, entregue_via: nova.via, entregue_por: nova.quem || perfil.id, responsavel_id: nova.quem || perfil.id,
      descricao: 'Entrega registrada depois de feita.',
    })
    setNova(null)
  }

  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por cliente ou trabalho" aria-label="Buscar" style={{ flex: 1, minWidth: 200, background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px' }} />
        <button className="btn" onClick={() => setNova({ job_id: '', oque: '', data: new Date().toISOString().slice(0, 10), via: 'WhatsApp', link: '', quem: perfil.id })}>+ Registrar entrega já feita</button>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        {!vis.length && <div className="vazio">Nenhuma entrega registrada{b ? ' para essa busca' : ''}.</div>}
        {!!vis.length && (
          <table className="tabela">
            <thead><tr><th>Data</th><th>Cliente</th><th>O que foi entregue</th><th>Quem entregou</th><th>Como</th><th>Link</th></tr></thead>
            <tbody>{vis.map((t) => (
              <tr key={t.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{dataCurta(t.concluida_em)}</td>
                <td><b>{t.jobs?.clientes?.nome || '—'}</b><div className="sub">{t.jobs?.titulo}</div></td>
                <td>{oque(t)}</td>
                <td>{(t.entregador || t.responsavel)?.nome?.split(' ')[0] || '—'}</td>
                <td>{t.entregue_via || '—'}</td>
                <td>{t.link ? <a href={t.link} target="_blank" rel="noreferrer">abrir ↗</a> : '—'}</td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
      {nova && (
        <div className="modal-fundo" onClick={() => setNova(null)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={registrar}>
            <h2>Registrar entrega já feita</h2>
            <div className="form">
              <label className="campo" style={{ gridColumn: '1 / -1' }}>Trabalho<select required value={nova.job_id} onChange={(e) => setNova({ ...nova, job_id: e.target.value })}><option value="">—</option>{jobs.map((j) => <option key={j.id} value={j.id}>{dataCurta(j.inicio)} · {j.titulo}{j.clientes?.nome ? ' · ' + j.clientes.nome : ''}</option>)}</select></label>
              <label className="campo" style={{ gridColumn: '1 / -1' }}>O que foi entregue<input required value={nova.oque} onChange={(e) => setNova({ ...nova, oque: e.target.value })} placeholder="Ex.: episódio 3 completo, 5 cortes, fotos tratadas" /></label>
              <label className="campo">Data<input type="date" required value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} /></label>
              <label className="campo">Como<select value={nova.via} onChange={(e) => setNova({ ...nova, via: e.target.value })}>{VIAS.map((v) => <option key={v}>{v}</option>)}</select></label>
              <label className="campo" style={{ gridColumn: '1 / -1' }}>Link (opcional)<input value={nova.link} onChange={(e) => setNova({ ...nova, link: e.target.value })} placeholder="https://drive.google.com/…" /></label>
            </div>
            <div className="acoes"><button type="button" className="btn sec" onClick={() => setNova(null)}>Cancelar</button><button className="btn">Registrar</button></div>
          </form>
        </div>
      )}
    </>
  )
}
