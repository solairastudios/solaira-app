import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { dataCurta, hora } from '../util'
import { brl } from '../paginas/Fornecedores'

const DESDE = '2026-12-16T00:00:00-03:00' // só locações a partir daqui perguntam

// Quem recebe cada etapa: Débora emite a nota fiscal, Rafaela cobra.
export async function perfilPor(inicioNome) {
  const { data } = await supabase.from('perfis').select('id,nome').ilike('nome', inicioNome + '%').in('papel', ['financeiro', 'admin']).limit(1)
  return data?.[0]?.id || null
}

// Rotina da gestão: locação por hora terminou → "Gerar fatura?" (verde, com cifrão). Só gestão e admin.
export default function FaturaLocacao() {
  const tarifas = (useDados(() => supabase.from('configuracoes').select('valor').eq('chave', 'tarifas_hora'), ['configuracoes']).dados || [])[0]?.valor || { padrao: 150, ensaio: 60 }
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,tipo,inicio,fim,cliente_id,clientes(nome)')
    .eq('tipo', 'locacao').eq('de_parceiro', false).neq('status', 'cancelado').is('fatura_decisao', null).is('fatura_lancamento', null)
    .gte('inicio', DESDE).lt('fim', new Date().toISOString()).order('inicio'), ['jobs']).dados || []
  if (!jobs.length) return null
  return <>{jobs.map((j) => <Cartao key={j.id} j={j} tarifa={Number(tarifas.padrao) || 150} />)}</>
}

function Cartao({ j, tarifa }) {
  const horas = Math.max(0, (new Date(j.fim) - new Date(j.inicio)) / 3600000)
  const [valor, setValor] = useState(String(Math.round(horas * tarifa * 100) / 100))
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function sim() {
    const v = Number(String(valor).replace(/\./g, '').replace(',', '.')) || 0
    if (v <= 0) return setErro('Informe o valor da fatura.')
    setOcupado(true)
    const l = await supabase.from('lancamentos').insert({ tipo: 'receita', categoria: 'Locação', descricao: `Fatura · ${j.titulo} · ${dataCurta(j.inicio)}`, valor: v, vencimento: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), status: 'a_receber', job_id: j.id, cliente_id: j.cliente_id || null }).select('id').single()
    if (l.error) { setOcupado(false); return setErro(l.error.message) }
    const r = await supabase.from('jobs').update({ fatura_decisao: 'sim', fatura_lancamento: l.data.id }).eq('id', j.id)
    if (r.error) setErro(r.error.message)
    const debora = await perfilPor('Débora')
    await supabase.from('tarefas').insert({ titulo: `Emitir a nota fiscal · ${j.titulo} · ${brl(v)}`, descricao: `Cliente: ${j.clientes?.nome || '—'}. Depois de emitir, marque "Nota emitida" no Financeiro: a Rafaela recebe a tarefa de enviar e cobrar.`, categoria: 'fatura', job_id: j.id, responsavel_id: debora, prazo: new Date(Date.now() + 86400000).toISOString(), prioridade: 1, origem_id: l.data.id })
    setOcupado(false)
  }
  async function nao() {
    setOcupado(true)
    const r = await supabase.from('jobs').update({ fatura_decisao: 'nao' }).eq('id', j.id)
    if (r.error) setErro(r.error.message)
    setOcupado(false)
  }
  return (
    <div className="card" role="group" aria-label={'Gerar fatura? ' + j.titulo} style={{ border: '1px solid var(--green-ink)', background: 'var(--green-soft)', marginBottom: 12, display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
      <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: '50%', background: '#12B76A', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 22, flex: 'none' }}>$</span>
      <div style={{ flex: 1, minWidth: 200 }}>
        <b style={{ fontSize: 16 }}>Gerar fatura?</b>
        <div className="sub" style={{ whiteSpace: 'normal' }}>{j.titulo} · {j.clientes?.nome || 'sem cliente'} · {dataCurta(j.inicio)} {hora(j.inicio)}–{hora(j.fim)} ({horas.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h)</div>
        {erro && <div className="sub" style={{ color: 'var(--red-ink)' }}>{erro}</div>}
      </div>
      <label className="sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>R$ <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} style={{ width: 96 }} aria-label="Valor da fatura" /></label>
      <button className="btn" onClick={sim} disabled={ocupado}>Sim, gerar · {brl(Number(String(valor).replace(',', '.')) || 0)}</button>
      <button className="btn sec" onClick={nao} disabled={ocupado}>Não</button>
    </div>
  )
}
