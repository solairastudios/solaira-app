import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'

export const EQUIP_LUZ = ['Elipsoidal', 'PAR LED', 'PAR 64', 'Fresnel', 'Ribalta LED', 'Moving head', 'Set light', 'Strobo', 'Mini brute', 'Canhão seguidor', 'Máquina de fumaça']
const NATUREZA = { publico: 'Evento público', privado: 'Evento privado', particular: 'Evento particular' }
const simNao = (v) => (v === true ? 'Sim' : v === false ? 'Não' : 'A definir')
const VAZIA = { natureza: null, contratante: '', pagante: '', cliente: '', resp_som: '', resp_luz: '', precisa_eletricista: null, eletricista: '', precisa_gerador: null, gerador_empresa: '', gerador_contato: '', gerador_contratado_por: '', limpeza: '', abre: '', fecha: '', obs: '', mapa_luz: [] }

export function useFicha(jobId) {
  return (useDados(() => supabase.from('teatro_fichas').select('*').eq('job_id', jobId), ['teatro_fichas'], [jobId]).dados || [])[0]
}

// Resumo do mapa: total por tipo de refletor
export function totaisLuz(mapa = []) {
  const t = {}
  mapa.forEach((m) => { if (m.equipamento) t[m.equipamento] = (t[m.equipamento] || 0) + (Number(m.qtd) || 1) })
  return Object.entries(t).sort((a, b) => b[1] - a[1])
}

// Leitura da ficha (portal do teatro e equipe)
export function FichaVer({ ficha, compacta }) {
  if (!ficha) return <div className="sub">Ficha do evento ainda não preenchida.</div>
  const linhas = [
    ['Tipo', NATUREZA[ficha.natureza]], ['Cliente', ficha.cliente], ['Quem contrata', ficha.contratante], ['Quem paga', ficha.pagante],
    ['Responsável pelo som', ficha.resp_som], ['Responsável pela luz', ficha.resp_luz],
    ['Precisa de eletricista', ficha.precisa_eletricista == null ? null : simNao(ficha.precisa_eletricista) + (ficha.eletricista ? ' · ' + ficha.eletricista : '')],
    ['Precisa de gerador', ficha.precisa_gerador == null ? null : simNao(ficha.precisa_gerador) + (ficha.precisa_gerador ? [ficha.gerador_empresa, ficha.gerador_contato, ficha.gerador_contratado_por && 'contratado por ' + ficha.gerador_contratado_por].filter(Boolean).map((x) => ' · ' + x).join('') : '')],
    ['Limpeza', ficha.limpeza], ['Quem abre o teatro', ficha.abre], ['Quem fecha o teatro', ficha.fecha], ['Observações', ficha.obs],
  ].filter(([, v]) => v)
  const mapa = [...(ficha.mapa_luz || [])].sort((a, b) => (Number(a.canal) || 9999) - (Number(b.canal) || 9999))
  const tot = totaisLuz(mapa)
  return <div className="ficha">
    <div className="ficha-grade">{linhas.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
    {!!mapa.length && <div className="ficha-luz">
      <div className="pt-rotulo">Mapa de luz · {mapa.length} canal(is)</div>
      <div className="ptt-chips">{tot.map(([e, n]) => <span key={e}>{n} × {e}</span>)}</div>
      {!compacta && <div style={{ overflowX: 'auto' }}><table className="tabela ficha-tabela"><thead><tr><th>Canal</th><th>Vara</th><th>Refletor</th><th>Qtd</th><th>Obs.</th></tr></thead>
        <tbody>{mapa.map((m, i) => <tr key={i}><td><b>{m.canal}</b></td><td>{m.vara}</td><td>{m.equipamento}</td><td>{m.qtd || 1}</td><td className="sub">{m.obs}</td></tr>)}</tbody></table></div>}
    </div>}
  </div>
}

// Edição pela equipe da Solaira
export function FichaEditar({ job, onFechar }) {
  const { perfil } = useSessao()
  const atual = useFicha(job.id)
  const varas = useDados(() => supabase.from('teatro_varas').select('*').order('ordem').order('numero'), ['teatro_varas']).dados || []
  const [f, setF] = useState(null)
  const [msg, setMsg] = useState('')
  const [novaVara, setNovaVara] = useState({ numero: '', posicao: '' })
  const d = f || { ...VAZIA, ...(atual || {}), cliente: atual?.cliente ?? (job.clientes?.nome || '') }
  const m = (k) => (e) => setF({ ...d, [k]: e.target.value })
  const linha = (i, k, v) => setF({ ...d, mapa_luz: d.mapa_luz.map((x, j) => (j === i ? { ...x, [k]: v } : x)) })
  async function copiarAnterior() {
    const { data } = await supabase.from('teatro_fichas').select('mapa_luz,atualizado_em').neq('job_id', job.id).order('atualizado_em', { ascending: false }).limit(10)
    const ant = (data || []).find((x) => (x.mapa_luz || []).length)
    if (!ant) return setMsg('Nenhum evento anterior com mapa de luz ainda.')
    setF({ ...d, mapa_luz: ant.mapa_luz.map((x) => ({ ...x })) }); setMsg('Mapa do evento anterior copiado. Ajuste o que mudou e salve.')
  }
  async function salvar() {
    const r = await supabase.from('teatro_fichas').upsert({ ...d, job_id: job.id, atualizado_em: new Date().toISOString(), atualizado_por: perfil?.id })
    if (r.error) return setMsg(r.error.message)
    onFechar()
  }
  async function addVara() {
    if (!novaVara.numero.trim()) return
    await supabase.from('teatro_varas').insert({ numero: novaVara.numero.trim(), posicao: novaVara.posicao.trim() || null, ordem: varas.length })
    setNovaVara({ numero: '', posicao: '' })
  }
  const SN = ({ k }) => <div style={{ display: 'flex', gap: 6 }}>{[[true, 'Sim'], [false, 'Não'], [null, 'A definir']].map(([v, n]) => <button type="button" key={n} className={'btn peq ' + (d[k] === v ? '' : 'sec')} onClick={() => setF({ ...d, [k]: v })}>{n}</button>)}</div>
  return <div className="modal-fundo" onClick={onFechar}>
    <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 'min(860px, 100%)' }}>
      <h2>Ficha do evento no teatro</h2>
      <div className="sub" style={{ marginBottom: 6 }}>{job.titulo} · o teatro vê esta ficha no portal</div>
      <div className="form">
        <div className="campo" style={{ gridColumn: '1 / -1' }}>Tipo de evento
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{Object.entries(NATUREZA).map(([k, n]) => <button type="button" key={k} className={'btn peq ' + (d.natureza === k ? '' : 'sec')} onClick={() => setF({ ...d, natureza: k })}>{({ publico: 'Público', privado: 'Privado', particular: 'Particular' })[k]}</button>)}</div>
        </div>
        <label className="campo">Cliente<input value={d.cliente || ''} onChange={m('cliente')} /></label>
        <label className="campo">Quem contrata<input value={d.contratante || ''} onChange={m('contratante')} placeholder="Ex.: Secretaria Municipal de Cultura" /></label>
        <label className="campo">Quem paga<input value={d.pagante || ''} onChange={m('pagante')} placeholder="Ex.: SESC" /></label>
        <label className="campo">Responsável pelo som<input value={d.resp_som || ''} onChange={m('resp_som')} /></label>
        <label className="campo">Responsável pela luz<input value={d.resp_luz || ''} onChange={m('resp_luz')} /></label>
        <div className="campo">Precisa de eletricista?<SN k="precisa_eletricista" /></div>
        {d.precisa_eletricista && <label className="campo">Eletricista (nome / contato)<input value={d.eletricista || ''} onChange={m('eletricista')} /></label>}
        <div className="campo" style={{ gridColumn: '1 / -1' }}>Precisa de gerador?<SN k="precisa_gerador" /></div>
        {d.precisa_gerador && <>
          <label className="campo">Empresa do gerador<input value={d.gerador_empresa || ''} onChange={m('gerador_empresa')} /></label>
          <label className="campo">Contato<input value={d.gerador_contato || ''} onChange={m('gerador_contato')} /></label>
          <label className="campo">Quem contratou o gerador<input value={d.gerador_contratado_por || ''} onChange={m('gerador_contratado_por')} placeholder="Ex.: Secretaria Municipal de Cultura" /></label>
        </>}
        <label className="campo">Limpeza<input value={d.limpeza || ''} onChange={m('limpeza')} placeholder="Ex.: teatro estava limpo · limpeza depois às 23h" /></label>
        <label className="campo">Quem abre o teatro<input value={d.abre || ''} onChange={m('abre')} /></label>
        <label className="campo">Quem fecha o teatro<input value={d.fecha || ''} onChange={m('fecha')} placeholder="Ex.: Daniel, turno da noite" /></label>
        <label className="campo" style={{ gridColumn: '1 / -1' }}>Observações<input value={d.obs || ''} onChange={m('obs')} /></label>
      </div>

      <div className="ficha-luz-edit">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <b style={{ flex: 1 }}>Mapa de luz</b>
          <button type="button" className="btn sec peq" onClick={copiarAnterior}>Copiar do evento anterior</button>
          <button type="button" className="btn peq" onClick={() => setF({ ...d, mapa_luz: [...d.mapa_luz, { canal: String((Math.max(0, ...d.mapa_luz.map((x) => Number(x.canal) || 0)) + 1)), vara: '', equipamento: '', qtd: 1, obs: '' }] })}>+ Canal</button>
        </div>
        <datalist id="equip-luz">{EQUIP_LUZ.map((e) => <option key={e} value={e} />)}</datalist>
        <datalist id="varas-teatro">{varas.map((v) => <option key={v.id} value={v.numero}>{v.posicao}</option>)}</datalist>
        {!d.mapa_luz.length && <div className="sub">Nenhum canal ainda. Toque em “+ Canal” ou copie o mapa do evento anterior.</div>}
        {d.mapa_luz.map((x, i) => <div key={i} className="ficha-luz-linha">
          <input aria-label="Canal" value={x.canal} onChange={(e) => linha(i, 'canal', e.target.value)} style={{ width: 64 }} placeholder="Canal" />
          <input aria-label="Vara" list="varas-teatro" value={x.vara} onChange={(e) => linha(i, 'vara', e.target.value)} style={{ width: 110 }} placeholder="Vara" />
          <input aria-label="Refletor" list="equip-luz" value={x.equipamento} onChange={(e) => linha(i, 'equipamento', e.target.value)} style={{ flex: '1 1 140px' }} placeholder="Refletor" />
          <input aria-label="Quantidade" type="number" min="1" value={x.qtd} onChange={(e) => linha(i, 'qtd', e.target.value)} style={{ width: 64 }} />
          <input aria-label="Observação" value={x.obs || ''} onChange={(e) => linha(i, 'obs', e.target.value)} style={{ flex: '1 1 140px' }} placeholder="Obs. (cor, foco…)" />
          <button type="button" className="btn sec peq" aria-label="Tirar canal" onClick={() => setF({ ...d, mapa_luz: d.mapa_luz.filter((_, j) => j !== i) })}>✕</button>
        </div>)}
        {!!d.mapa_luz.length && <div className="ptt-chips">{totaisLuz(d.mapa_luz).map(([e, n]) => <span key={e}>{n} × {e}</span>)}</div>}
        <details style={{ marginTop: 4 }}>
          <summary className="sub" style={{ cursor: 'pointer' }}>Varas do teatro ({varas.length})</summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
            {varas.map((v) => <div key={v.id} className="sub" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><b style={{ color: 'var(--ink)' }}>{v.numero}</b><span style={{ flex: 1 }}>{v.posicao}</span><button type="button" className="btn sec peq" onClick={() => supabase.from('teatro_varas').delete().eq('id', v.id)} aria-label={'Apagar vara ' + v.numero}>✕</button></div>)}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><input value={novaVara.numero} onChange={(e) => setNovaVara({ ...novaVara, numero: e.target.value })} placeholder="Vara (ex.: V1)" style={{ width: 110 }} /><input value={novaVara.posicao} onChange={(e) => setNovaVara({ ...novaVara, posicao: e.target.value })} placeholder="Onde fica (ex.: proscênio)" style={{ flex: 1, minWidth: 160 }} /><button type="button" className="btn sec peq" onClick={addVara}>+ Vara</button></div>
          </div>
        </details>
      </div>
      {msg && <div className="sub" style={{ marginTop: 8 }}>{msg}</div>}
      <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button type="button" className="btn" onClick={salvar}>Salvar ficha</button></div>
    </div>
  </div>
}
