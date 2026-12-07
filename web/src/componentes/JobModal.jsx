import { useState } from 'react'
import { supabase } from '../supabase'
import { gerarRotinas } from '../dados'
import { paraInput, TIPOS_JOB } from '../util'
import { useSessao } from '../sessao'

export default function JobModal({ job, espacos = [], clientes = [], pessoas = [], onFechar }) {
  const { admin } = useSessao()
  const novo = !job?.id
  const agora = new Date(); agora.setMinutes(0, 0, 0); agora.setHours(agora.getHours() + 1)
  const [f, setF] = useState({
    titulo: job?.titulo || '',
    tipo: job?.tipo || 'gravacao_video',
    cliente_id: job?.cliente_id || '',
    espaco_id: job?.espaco_id || espacos[0]?.id || '',
    local_externo: job?.local_externo || '',
    inicio: paraInput(job?.inicio || agora),
    fim: paraInput(job?.fim || new Date(agora.getTime() + 3 * 3600000)),
    equipe_toda: job?.equipe_toda || false,
    necessidades: job?.necessidades || '',
    observacoes: job?.observacoes || '',
    responsavel_backup: job?.responsavel_backup || '',
  })
  const [equipe, setEquipe] = useState(job?.job_equipe?.map((e) => e.perfil_id) || [])
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const externo = espacos.find((e) => e.id === f.espaco_id)?.tipo === 'externo'

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true); setErro('')
    const dados = {
      ...f,
      cliente_id: f.cliente_id || null,
      espaco_id: f.espaco_id || null,
      responsavel_backup: f.responsavel_backup || null,
      inicio: new Date(f.inicio).toISOString(),
      fim: new Date(f.fim).toISOString(),
    }
    if (new Date(dados.fim) <= new Date(dados.inicio)) { setErro('O fim precisa ser depois do início.'); setSalvando(false); return }

    // conflito de sala
    if (!externo && dados.espaco_id) {
      let q = supabase.from('jobs').select('id,titulo').eq('espaco_id', dados.espaco_id).neq('status', 'cancelado')
        .lt('inicio', dados.fim).gt('fim', dados.inicio)
      if (!novo) q = q.neq('id', job.id)
      const { data: conflito } = await q
      if (conflito?.length) { setErro(`Conflito de sala com "${conflito[0].titulo}".`); setSalvando(false); return }
    }

    const r = novo
      ? await supabase.from('jobs').insert(dados).select().single()
      : await supabase.from('jobs').update(dados).eq('id', job.id).select().single()
    if (r.error) { setErro(r.error.message); setSalvando(false); return }
    const salvo = r.data
    await supabase.from('job_equipe').delete().eq('job_id', salvo.id)
    if (equipe.length) await supabase.from('job_equipe').insert(equipe.map((p) => ({ job_id: salvo.id, perfil_id: p })))
    if (novo) await gerarRotinas(salvo)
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
        <h2>{novo ? 'Novo job' : 'Editar job'}</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Título
            <input required value={f.titulo} onChange={muda('titulo')} placeholder="Ex.: Podcast Carlitos ep. 13" />
          </label>
          <label className="campo">Tipo
            <select value={f.tipo} onChange={muda('tipo')}>{Object.entries(TIPOS_JOB).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label className="campo">Cliente
            <select value={f.cliente_id} onChange={muda('cliente_id')}><option value="">—</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
          </label>
          <label className="campo">Sala ou local
            <select value={f.espaco_id} onChange={muda('espaco_id')}>{espacos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select>
          </label>
          {externo && <label className="campo">Endereço / local externo<input value={f.local_externo} onChange={muda('local_externo')} placeholder="Ex.: Teatro Maestro Franklin" /></label>}
          <label className="campo">Início<input type="datetime-local" required value={f.inicio} onChange={muda('inicio')} /></label>
          <label className="campo">Fim<input type="datetime-local" required value={f.fim} onChange={muda('fim')} /></label>
          <label className="campo">Responsável pelo backup
            <select value={f.responsavel_backup} onChange={muda('responsavel_backup')}><option value="">—</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          </label>
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={f.equipe_toda} onChange={muda('equipe_toda')} style={{ minHeight: 0, width: 18, height: 18 }} /> Equipe toda
          </label>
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
        <label className="campo">O que precisa (checklist, equipamentos, formação da sala)
          <textarea value={f.necessidades} onChange={muda('necessidades')} placeholder="Ex.: A6400 nº3 + 17-135, Blackmagic, laptop, 2 tripés, cartões livres" />
        </label>
        <label className="campo">Observações<textarea value={f.observacoes} onChange={muda('observacoes')} /></label>
        {novo && <div className="sub">Ao salvar, as rotinas automáticas deste tipo de job (backup, fundo infinito, checklist…) são criadas sozinhas.</div>}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes">
          {!novo && admin && <button type="button" className="btn sec" onClick={cancelar} style={{ marginRight: 'auto', color: '#B42318' }}>Cancelar job</button>}
          <button type="button" className="btn sec" onClick={() => onFechar(false)}>Fechar</button>
          <button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}
