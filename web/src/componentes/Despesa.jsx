import { useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta } from '../util'
import { useAliquota, repasse, custoTotal } from './imposto'
import Repasse from './Repasse'
import DataHora from './DataHora'

export const CATEGORIAS_DESPESA = ['Combustível', 'Alimentação', 'Material e manutenção', 'Transporte e pedágio', 'Hospedagem', 'Serviço de terceiro', 'Outros']
const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const paraInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

// Botão rápido (só gestão) — abre a despesa em qualquer tela
export function BotaoDespesa({ lateral }) {
  const { gestao } = useSessao()
  const [aberto, setAberto] = useState(false)
  if (!gestao) return null
  return <>
    {lateral
      ? <button className="atalho" onClick={() => setAberto(true)} title="Registrar despesa" aria-label="Registrar despesa" style={{ fontSize: 13, fontWeight: 700 }}>+ R$ Despesa</button>
      : <button className="btn sec" onClick={() => setAberto(true)}>+ Despesa</button>}
    {aberto && <DespesaModal onFechar={() => setAberto(false)} />}
  </>
}

export default function DespesaModal({ inicial = {}, onFechar }) {
  const { perfil } = useSessao()
  const agora = new Date()
  const desde = new Date(Date.now() - 60 * 86400000).toISOString(), ate = new Date(Date.now() + 30 * 86400000).toISOString()
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,inicio,fim,montagem_inicio').neq('status', 'cancelado').neq('tipo', 'pessoal').gte('inicio', desde).lte('inicio', ate).order('inicio', { ascending: false }), ['jobs']).dados || []
  const verbas = useDados(() => supabase.from('verbas').select('id,pagador,descricao,valor,recebido_em,encerrada').eq('encerrada', false).order('recebido_em', { ascending: false }), ['verbas']).dados || []
  const aliq = useAliquota()
  const usos = useDados(() => supabase.from('fornecedor_pagamentos').select('verba_id,valor,imposto_repasse').not('verba_id', 'is', null), ['fornecedor_pagamentos']).dados || []
  const servProprios = useDados(() => supabase.from('verba_servicos').select('verba_id,valor'), ['verba_servicos']).dados || []
  const fornecedores = useDados(() => supabase.from('fornecedores').select('id,nome').eq('ativo', true).order('nome'), ['fornecedores']).dados || []
  const pixes = useDados(() => supabase.from('pix_equipe').select('perfil_id,pix'), ['pix_equipe']).dados || []
  const pessoas = useDados(() => supabase.from('perfis').select('id,nome').eq('ativo', true).in('papel', ['admin', 'financeiro', 'equipe']).order('nome'), ['perfis']).dados || []
  const agoraJob = jobs.find((j) => new Date(j.montagem_inicio || j.inicio) <= new Date(agora.getTime() + 6 * 3600000) && new Date(j.fim) >= new Date(agora.getTime() - 6 * 3600000))
  const [d, setD] = useState({ valor: '', referente: '', categoria: '', quando: paraInput(agora), repasse: false, status: 'pago', saiu: 'Conta da Solaira', pago_por: perfil?.id || '', forma: 'Pix', job_id: inicial.job_id ?? null, fornecedor_id: '', ...inicial })
  const jobId = d.job_id === null && agoraJob ? agoraJob.id : d.job_id
  const [arq, setArq] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const ref = useRef()
  const pixDe = (id) => pixes.find((x) => x.perfil_id === id)?.pix || ''
  const saldo = (v) => Number(v.valor) - usos.filter((u) => u.verba_id === v.id).reduce((s, u) => s + custoTotal(u), 0) - servProprios.filter((u) => u.verba_id === v.id).reduce((s, u) => s + Number(u.valor), 0)

  async function salvar(e) {
    e.preventDefault()
    const valor = Number(String(d.valor).replace(/\./g, '').replace(',', '.'))
    if (!valor) return setErro('Coloque o valor.')
    if (!d.referente.trim()) return setErro('Diga o que foi (ex.: gasolina, almoço da equipe, interruptor).')
    if (!d.categoria) return setErro('Escolha o tipo de despesa.')
    setSalvando(true)
    let comprovante = null
    if (arq) {
      comprovante = `despesas/${Date.now()}-${arq.name.replace(/[^\w.-]/g, '_')}`
      const up = await supabase.storage.from('anexos').upload(comprovante, arq)
      if (up.error) { setSalvando(false); return setErro('Não consegui subir a foto: ' + up.error.message) }
    }
    const verba = d.saiu.startsWith('verba:') ? d.saiu.slice(6) : null
    if (d.saiu === 'Conta pessoal' && !d.pago_por) { setSalvando(false); return setErro('Diga quem pagou do próprio bolso.') }
    const quando = new Date(d.quando)
    if (d.saiu === 'Conta pessoal' && pixDe(d.pago_por) !== (d.pix ?? pixDe(d.pago_por)) && (d.pix || '').trim()) await supabase.from('pix_equipe').upsert({ perfil_id: d.pago_por, pix: d.pix.trim(), atualizado_em: new Date().toISOString() })
    const r = await supabase.from('fornecedor_pagamentos').insert({
      fornecedor_id: d.fornecedor_id || null, valor, categoria: d.categoria, referente: d.referente.trim(), quando: quando.toISOString(),
      pago_em: d.quando.slice(0, 10), forma: d.forma, origem: verba ? 'Verba recebida (abater)' : d.saiu, verba_id: verba,
      job_id: jobId || null, repasse: !!d.repasse, aliquota: d.repasse ? aliq : null, imposto_repasse: d.repasse ? repasse(valor, aliq).imposto : 0, status: d.status, comprovante, criado_por: perfil?.id, pago_por: d.saiu === 'Conta pessoal' ? d.pago_por : null,
    })
    setSalvando(false)
    if (r.error) return setErro(r.error.message)
    onFechar(true)
  }

  return <div className="modal-fundo" onClick={() => onFechar(false)}>
    <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar} style={{ width: 'min(560px, 100%)' }}>
      <h2>Nova despesa</h2>
      <div className="form">
        <label className="campo">Valor (R$)<input autoFocus inputMode="decimal" placeholder="0,00" value={d.valor} onChange={(e) => setD({ ...d, valor: e.target.value })} style={{ fontSize: 22, fontWeight: 700 }} /></label>
        <label className="campo">{d.status === 'pago' ? 'Quando' : 'Pagar até'}<DataHora value={d.quando} onChange={(e) => setD({ ...d, quando: e.target.value })} /></label>
        <div className="campo" style={{ gridColumn: '1 / -1' }}>Situação
          <div style={{ display: 'flex', gap: 6 }}>{[['pago', '✓ Já pago'], ['a_pagar', '⏳ A pagar']].map(([k, n]) => <button type="button" key={k} className={'btn peq ' + (d.status === k ? '' : 'sec')} onClick={() => setD({ ...d, status: k })}>{n}</button>)}</div>
        </div>
        <label className="campo" style={{ gridColumn: '1 / -1' }}>O que foi<input value={d.referente} onChange={(e) => setD({ ...d, referente: e.target.value })} placeholder="Ex.: interruptor para a luz do estúdio · almoço da equipe · 50 de gasolina" /></label>
        <div className="campo" style={{ gridColumn: '1 / -1' }}>Tipo
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{CATEGORIAS_DESPESA.map((c) => <button type="button" key={c} className={'btn peq ' + (d.categoria === c ? '' : 'sec')} onClick={() => setD({ ...d, categoria: c })}>{c}</button>)}</div>
        </div>
        <label className="campo" style={{ gridColumn: '1 / -1' }}>Evento (opcional)
          <select value={jobId || ''} onChange={(e) => setD({ ...d, job_id: e.target.value || '' })}>
            <option value="">Nenhum · despesa do estúdio</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>{dataCurta(j.inicio)} · {j.titulo}</option>)}
          </select>
          {agoraJob && d.job_id === null && <span className="sub">Sugerido: o evento que está acontecendo agora.</span>}
        </label>
        <label className="campo">Saiu de onde
          <select value={d.saiu} onChange={(e) => setD({ ...d, saiu: e.target.value, forma: e.target.value === 'Cartão de crédito do estúdio' ? 'Cartão' : d.forma })}>
            <option value="Conta da Solaira">Conta do estúdio</option>
            <option>Cartão de crédito do estúdio</option>
            <option value="Conta pessoal">Conta pessoal de quem pagou (reembolsar)</option>
            {verbas.map((v) => <option key={v.id} value={'verba:' + v.id}>Abater da verba: {v.descricao || v.pagador} · saldo {brl(saldo(v))}</option>)}
          </select>
        </label>
        {d.saiu === 'Conta pessoal' && <label className="campo">Quem pagou<select value={d.pago_por} onChange={(e) => setD({ ...d, pago_por: e.target.value, pix: undefined })}><option value="">— escolha —</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.id === perfil?.id ? ' (eu)' : ''}</option>)}</select><span className="sub">Fica em "A reembolsar" até alguém marcar que devolveu.</span></label>}
        {d.saiu === 'Conta pessoal' && d.pago_por && <label className="campo">Pix para devolver<input value={d.pix ?? pixDe(d.pago_por)} onChange={(e) => setD({ ...d, pix: e.target.value })} placeholder="Chave Pix de quem pagou" /><span className="sub">{pixDe(d.pago_por) ? 'Já cadastrado. Fica salvo para as próximas.' : 'Fica salvo para as próximas vezes.'}</span></label>}
        <label className="campo">Forma<select value={d.forma} onChange={(e) => setD({ ...d, forma: e.target.value })}>{['Pix', 'Cartão', 'Dinheiro', 'Transferência', 'Outro'].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="campo" style={{ gridColumn: '1 / -1' }}>Pago a um fornecedor cadastrado? (opcional)
          <select value={d.fornecedor_id} onChange={(e) => setD({ ...d, fornecedor_id: e.target.value })}><option value="">Não</option>{fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select>
        </label>
      </div>
      <Repasse ligado={!!d.repasse} onMudar={(x) => setD({ ...d, repasse: x })} valor={Number(String(d.valor).replace(/\./g, '').replace(',', '.')) || 0} aliquota={aliq} />
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
        <input ref={ref} type="file" accept="image/*,application/pdf" capture="environment" hidden onChange={(e) => setArq(e.target.files?.[0] || null)} />
        <button type="button" className="btn sec peq" onClick={() => ref.current?.click()}>{arq ? arq.name : 'Foto do comprovante / nota'}</button>
      </div>
      {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8, marginTop: 10 }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
        <button type="button" className="btn sec" onClick={() => onFechar(false)}>Cancelar</button>
        <button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Registrar despesa'}</button>
      </div>
    </form>
  </div>
}
