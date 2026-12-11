import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta, hora } from '../util'

// Compromisso da Solaira visto pelo parceiro: só horário, salas, equipamentos e o aviso
export function CompromissoSolaira({ j, espacos, onFechar }) {
  const [equips, setEquips] = useState([])
  useEffect(() => { if ((j.equipamentos || []).length) supabase.from('equipamentos').select('id,nome').in('id', j.equipamentos).then(({ data }) => setEquips(data || [])) }, [j.id])
  const salas = [j.espaco_id, ...(j.salas_extras || [])].map((id) => espacos.find((e) => e.id === id)?.nome).filter(Boolean)
  const dia = new Date(j.inicio).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" style={{ width: 'min(480px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="sub">{j.titulo === 'Ocupado' ? 'Horário ocupado' : 'Compromisso da Solaira Audiovisual'}</div>
        {j.titulo !== 'Ocupado' && <h2 style={{ margin: 0 }}>{j.titulo}</h2>}
        <div className="sub" style={{ textTransform: 'capitalize', fontSize: 14 }}>{dia}{j.cliente_nome ? <span style={{ textTransform: 'none' }}> · cliente: <b style={{ color: 'var(--ink)' }}>{j.cliente_nome}</b></span> : ''}</div>
        <div className="tarefa-info">
          <div><span className="sub">Horário</span><b>{hora(j.inicio)} às {hora(j.fim)}</b>{j.montagem_inicio && new Date(j.montagem_inicio) < new Date(j.inicio) && <span className="sub">montagem a partir das {hora(j.montagem_inicio)}</span>}</div>
          <div><span className="sub">{salas.length > 1 ? 'Salas' : 'Sala'}</span><b>{salas.join(', ') || '—'}</b></div>
        </div>
        {j.titulo !== 'Ocupado' && <div className="campo">Equipamentos em uso<span className="sub" style={{ fontWeight: 500 }}>{equips.length ? equips.map((e) => e.nome).join(' · ') : 'Nenhum equipamento reservado.'}</span></div>}
        {j.obs_parceiros && <div className="aviso-taxa" style={{ marginTop: 0 }}>📝 Nota: {j.obs_parceiros}</div>}
        <div className="acoes"><button className="btn sec" onClick={onFechar}>Fechar</button></div>
      </div>
    </div>
  )
}

// Recados da gestão para o parceiro, em destaque no topo da agenda dele
export function RecadosParceiro() {
  const { perfil } = useSessao()
  const recados = useDados(() => supabase.from('recados').select('*').order('criado_em', { ascending: false }).limit(20), ['recados']).dados || []
  const lidos = useDados(() => supabase.from('recados_lidos').select('recado_id'), ['recados_lidos']).dados || []
  const abertos = recados.filter((r) => !lidos.some((l) => l.recado_id === r.id))
  if (!abertos.length) return null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {abertos.map((r) => (
        <div key={r.id} className="alerta" style={{ alignItems: 'center' }}>
          <span className="tag">RECADO DA DIREÇÃO</span>
          <div style={{ flex: 1 }}><b>{r.texto}</b><div style={{ fontSize: 12.5, opacity: .85 }}>{dataCurta(r.criado_em)} às {hora(r.criado_em)}</div></div>
          <button className="btn peq" style={{ background: '#fff', color: '#B42318' }} onClick={() => supabase.from('recados_lidos').insert({ recado_id: r.id, parceiro_id: perfil.id })}>Ok, li</button>
        </div>
      ))}
    </div>
  )
}

// Na gestão: mandar recado e ver quem leu
export function RecadosGestao({ parceiros }) {
  const recados = useDados(() => supabase.from('recados').select('*').order('criado_em', { ascending: false }).limit(15), ['recados']).dados || []
  const lidos = useDados(() => supabase.from('recados_lidos').select('*'), ['recados_lidos']).dados || []
  const [para, setPara] = useState('')
  const [txt, setTxt] = useState('')
  const [erro, setErro] = useState('')
  async function enviar(e) {
    e.preventDefault(); setErro('')
    if (!txt.trim()) return
    const r = await supabase.from('recados').insert({ parceiro_id: para || null, texto: txt.trim() })
    if (r.error) setErro(r.error.message); else setTxt('')
  }
  const nome = (id) => { const p = parceiros.find((x) => x.id === id); return p?.empresa || p?.nome || '—' }
  return (
    <section className="card">
      <h2>📣 Recados para parceiros</h2>
      <div className="sub" style={{ marginBottom: 10 }}>Aparece em destaque no topo da agenda do parceiro até ele tocar em "Ok, li".</div>
      <form className="qd-add" onSubmit={enviar} style={{ marginTop: 0 }}>
        <select value={para} onChange={(e) => setPara(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '9px 12px', background: 'var(--soft)', color: 'var(--ink)' }} aria-label="Para quem">
          <option value="">Todos os parceiros</option>{parceiros.map((p) => <option key={p.id} value={p.id}>{p.empresa || p.nome}</option>)}
        </select>
        <input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Ex.: Sexta o Estúdio 1 fica fechado para manutenção" aria-label="Recado" />
        <button className="btn peq">Enviar</button>
      </form>
      {erro && <div className="pill p-red" style={{ marginTop: 8 }}>{erro}</div>}
      {recados.map((r) => {
        const quem = lidos.filter((l) => l.recado_id === r.id).map((l) => nome(l.parceiro_id))
        return <div key={r.id} className="qd-acesso"><div style={{ flex: 1 }}><b>{r.texto}</b><div className="sub">{r.parceiro_id ? 'Para ' + nome(r.parceiro_id) : 'Para todos'} · {dataCurta(r.criado_em)} às {hora(r.criado_em)}</div></div><span className={'pill ' + (quem.length ? 'p-grn' : 'p-gry')}>{quem.length ? 'Lido por ' + quem.join(', ') : 'Ainda não lido'}</span></div>
      })}
    </section>
  )
}
