import { useSessao } from '../sessao'
import { Concluir, Delegar, NovaDemanda, usePessoas } from '../componentes/Delegar'
import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, hora, paraInput } from '../util'
import { useBase } from './Agenda'

const CATEGORIAS = { geral: 'Geral', job: 'Job', backup: 'Backup', edicao: 'Edição', entrega: 'Entrega ao cliente', montagem: 'Montagem', manutencao: 'Manutenção', limpeza: 'Limpeza', social: 'Social media', cobranca: 'Cobrança' }

export default function Tarefas() {
  const todas = usePessoas()
  const { pessoas } = useBase()
  const [filtro, setFiltro] = useState('abertas')
  const [nova, setNova] = useState(null)
  const { dados } = useDados(() => {
    let q = supabase.from('tarefas').select('*, responsavel:responsavel_id(nome,cor), bloqueio:depende_de(titulo,status)').order('prazo', { nullsFirst: false })
    if (filtro === 'abertas') q = q.in('status', ['a_fazer', 'fazendo', 'aguardando'])
    else q = q.eq('status', 'feita').limit(50)
    return q
  }, ['tarefas'], [filtro])
  const tarefas = dados || []

  async function status(t, s) {
    await supabase.from('tarefas').update({ status: s, concluida_em: s === 'feita' ? new Date().toISOString() : null }).eq('id', t.id)
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">Ordens do dia, rotinas e pendências</div><h1>Tarefas</h1></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={'btn ' + (filtro === 'abertas' ? '' : 'sec')} onClick={() => setFiltro('abertas')}>Em aberto</button>
          <button className={'btn ' + (filtro === 'feitas' ? '' : 'sec')} onClick={() => setFiltro('feitas')}>Feitas</button>
          <button className="btn" onClick={() => setNova({ titulo: '', categoria: 'geral', responsavel_id: '', prazo: paraInput(new Date(Date.now() + 86400000)), prioridade: 2 })}>+ Nova tarefa</button>
        </div>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        {!tarefas.length && <div className="vazio">Nenhuma tarefa aqui.</div>}
        {!!tarefas.length && (
          <table className="tabela">
            <thead><tr><th>Tarefa</th><th>Tipo</th><th>Responsável</th><th>Prazo</th><th></th></tr></thead>
            <tbody>
              {tarefas.map((t) => {
                const atrasada = t.prazo && new Date(t.prazo) < new Date() && t.status !== 'feita'
                const travada = t.bloqueio && t.bloqueio.status !== 'feita'
                return (
                  <tr key={t.id}>
                    <td><b>{t.titulo}</b>{t.status === 'feita' && (t.nota || t.link) && <div className="sub">✓ {t.nota || ''} {t.link && <a href={t.link} target="_blank" rel="noreferrer">link ↗</a>}</div>}{travada && <div className="sub" style={{ color: '#B42318' }}>aguardando: {t.bloqueio.titulo}</div>}</td>
                    <td><span className={'pill ' + (t.categoria === 'backup' ? 'p-red' : 'p-gry')}>{CATEGORIAS[t.categoria] || t.categoria}</span></td>
                    <td>{t.status !== 'feita' ? <Delegar t={t} pessoas={todas} /> : t.responsavel?.nome || '—'}</td>
                    <td>{t.prazo ? <span className={atrasada ? 'pill p-red' : ''}>{dataCurta(t.prazo)} {hora(t.prazo)}</span> : '—'}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {t.status !== 'feita'
                        ? <Concluir t={t} rotulo="Feita" />
                        : <button className="btn sec peq" onClick={() => status(t, 'a_fazer')}>Reabrir</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      {nova && <NovaTarefa t={nova} pessoas={pessoas} abertas={tarefas} onFechar={() => setNova(null)} />}
    </>
  )
}

function NovaTarefa({ t, pessoas, abertas, onFechar }) {
  const { perfil } = useSessao()
  const [f, setF] = useState({ ...t, depende_de: '' })
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    await supabase.from('tarefas').insert({ ...f, delegado_por: f.responsavel_id && f.responsavel_id !== perfil.id ? perfil.id : null, delegado_em: f.responsavel_id ? new Date().toISOString() : null, responsavel_id: f.responsavel_id || null, depende_de: f.depende_de || null, prazo: f.prazo ? new Date(f.prazo).toISOString() : null, prioridade: Number(f.prioridade) })
    onFechar()
  }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>Nova tarefa</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>O que precisa ser feito<input required value={f.titulo} onChange={muda('titulo')} placeholder="Ex.: Renderizar áudio do jingle" /></label>
          <label className="campo">Tipo<select value={f.categoria} onChange={muda('categoria')}>{Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="campo">Responsável<select value={f.responsavel_id} onChange={muda('responsavel_id')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
          <label className="campo">Prazo<input type="datetime-local" value={f.prazo} onChange={muda('prazo')} /></label>
          <label className="campo">Prioridade<select value={f.prioridade} onChange={muda('prioridade')}><option value={1}>Alta</option><option value={2}>Normal</option><option value={3}>Baixa</option></select></label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Depende de outra tarefa (trava até ela ser feita)
            <select value={f.depende_de} onChange={muda('depende_de')}><option value="">—</option>{abertas.map((a) => <option key={a.id} value={a.id}>{a.titulo}</option>)}</select>
          </label>
        </div>
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button className="btn">Criar tarefa</button></div>
      </form>
    </div>
  )
}
