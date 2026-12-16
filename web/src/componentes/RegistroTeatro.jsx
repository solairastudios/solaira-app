import { useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { REGISTRO } from './PortalTeatro'
import { FichaEditar, FichaVer, useFicha } from './FichaTeatro'
import { ConversaPedido } from './PortalTeatro'

const paraInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const PERGUNTA = { abertura: 'Quem do teatro abriu?', fechamento: 'Quem do teatro fechou?', limpeza: 'Como estava? (ex.: teatro limpo, camarim sujo)', ocorrencia: 'O que aconteceu? (ex.: lâmpada queimada na vara 3)', nota: 'Anotação', chegada: 'Quem chegou?', saida: 'Quem saiu?' }

// Registro do dia no teatro (lado da Solaira) — aparece no Portal Teatro Municipal
export default function RegistroTeatro({ job }) {
  const { perfil } = useSessao()
  const locais = useDados(() => supabase.from('clientes').select('portal_local').not('portal_local', 'is', null), ['clientes']).dados || []
  const noTeatro = locais.some((l) => (job.local_externo || '').toLowerCase().includes(l.portal_local.toLowerCase()))
  const regs = useDados(() => noTeatro ? supabase.from('teatro_registros').select('*').eq('job_id', job.id).order('quando') : Promise.resolve({ data: [] }), ['teatro_registros'], [job.id, noTeatro]).dados || []
  const [novo, setNovo] = useState(null)
  const [ficha, setFicha] = useState(false)
  const dadosFicha = useFicha(job.id)
  const pedido = (useDados(() => supabase.from('pedidos_teatro').select('*').eq('job_id', job.id), ['pedidos_teatro'], [job.id]).dados || [])[0]
  const [arq, setArq] = useState(null)
  const ref = useRef()
  if (!noTeatro) return null
  const abrir = (tipo) => setNovo({ tipo, quando: paraInput(new Date()), quem: ['chegada', 'saida'].includes(tipo) ? (perfil?.nome || '').split(' ')[0] : '', texto: '', para_teatro: tipo === 'ocorrencia' })
  async function salvar() {
    let foto = null
    if (arq) {
      const caminho = `teatro/${job.id}/${Date.now()}-${arq.name.replace(/[^\w.-]/g, '_')}`
      const up = await supabase.storage.from('anexos').upload(caminho, arq)
      if (!up.error) foto = caminho
    }
    await supabase.from('teatro_registros').insert({ job_id: job.id, tipo: novo.tipo, quando: new Date(novo.quando).toISOString(), quem: novo.quem || null, texto: novo.texto || null, para_teatro: !!novo.para_teatro, foto, perfil_id: perfil?.id })
    setNovo(null); setArq(null)
  }
  async function apagar(id) { if (confirm('Apagar este registro?')) await supabase.from('teatro_registros').delete().eq('id', id) }
  return <div className="reg-teatro">
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><div className="rotulo" style={{ fontSize: 11, flex: 1 }}>TEATRO · O TEATRO VÊ NO PORTAL</div><button type="button" className="btn peq" onClick={() => setFicha(true)}>Ficha do evento e mapa de luz</button></div>
    {dadosFicha && <FichaVer ficha={dadosFicha} compacta />}
    {pedido && <div><div className="rotulo" style={{ fontSize: 11, marginBottom: 4 }}>CONVERSA COM O TEATRO SOBRE ESTE PEDIDO</div>{pedido.alteracao_pendente && <div className="pill p-red" style={{ whiteSpace: 'normal', marginBottom: 6 }}>O teatro alterou o pedido. Confira data e horário deste agendamento.</div>}<ConversaPedido pedido={pedido} lado="solaira" /></div>}
    {ficha && <FichaEditar job={job} onFechar={() => setFicha(false)} />}
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {['chegada', 'saida', 'abertura', 'fechamento', 'limpeza', 'ocorrencia'].map((t) => <button key={t} type="button" className={'btn peq ' + (t === 'ocorrencia' ? '' : 'sec')} onClick={() => abrir(t)}>{REGISTRO[t][0]} {({ chegada: 'Chegamos', saida: 'Saímos', abertura: 'Teatro aberto', fechamento: 'Teatro fechado', limpeza: 'Limpeza', ocorrencia: 'Ocorrência' })[t]}</button>)}
    </div>
    {novo && <div className="reg-form">
      <b>{REGISTRO[novo.tipo][0]} {REGISTRO[novo.tipo][1]}</b>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label className="campo" style={{ flex: '1 1 160px' }}>Horário<input type="datetime-local" autoComplete="off" value={novo.quando} onChange={(e) => setNovo({ ...novo, quando: e.target.value })} /></label>
        {['chegada', 'saida', 'abertura', 'fechamento'].includes(novo.tipo) && <label className="campo" style={{ flex: '1 1 160px' }}>{PERGUNTA[novo.tipo]}<input value={novo.quem} onChange={(e) => setNovo({ ...novo, quem: e.target.value })} placeholder={novo.tipo === 'fechamento' ? 'Ex.: Daniel, turno da noite' : ''} /></label>}
      </div>
      {['limpeza', 'ocorrencia', 'nota', 'fechamento', 'abertura'].includes(novo.tipo) && <label className="campo">{['abertura', 'fechamento'].includes(novo.tipo) ? 'Observação (opcional)' : PERGUNTA[novo.tipo]}<input value={novo.texto} onChange={(e) => setNovo({ ...novo, texto: e.target.value })} /></label>}
      {novo.tipo === 'ocorrencia' && <>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={novo.para_teatro} onChange={(e) => setNovo({ ...novo, para_teatro: e.target.checked })} style={{ width: 18, height: 18, minHeight: 0 }} /> Para o teatro resolver (eles recebem o aviso)</label>
        <input ref={ref} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setArq(e.target.files?.[0] || null)} />
        <button type="button" className="btn sec peq" style={{ alignSelf: 'flex-start' }} onClick={() => ref.current?.click()}>{arq ? arq.name : 'Foto (opcional)'}</button>
      </>}
      <div style={{ display: 'flex', gap: 6 }}><button type="button" className="btn sec peq" onClick={() => setNovo(null)}>Cancelar</button><button type="button" className="btn peq" onClick={salvar} disabled={novo.tipo === 'ocorrencia' && !novo.texto.trim()}>Registrar</button></div>
    </div>}
    {regs.map((r) => <div key={r.id} className="reg-item">
      <span className="sub" style={{ minWidth: 44, fontWeight: 700 }}>{new Date(r.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
      <span style={{ flex: 1 }}>{REGISTRO[r.tipo]?.[0]} <b>{REGISTRO[r.tipo]?.[1]}</b>{r.quem ? ` · ${r.quem}` : ''}{r.texto ? ` · ${r.texto}` : ''}{r.tipo === 'ocorrencia' && r.para_teatro && <span className={'pill ' + (r.resolvido_em ? 'p-grn' : 'p-amb')} style={{ marginLeft: 6 }}>{r.resolvido_em ? 'teatro resolveu' : 'com o teatro'}</span>}</span>
      <button type="button" className="btn sec peq" onClick={() => apagar(r.id)} aria-label="Apagar registro">✕</button>
    </div>)}
  </div>
}
