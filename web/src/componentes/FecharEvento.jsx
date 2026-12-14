import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { useAliquota } from './imposto'
import DespesaModal from './Despesa'
import { useFornecedores } from './Demandas'
import { usePessoas } from './Delegar'

const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const num = (v) => Number(String(v).replace(',', '.')) || 0
const dia = (d) => d ? new Date(d).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) : ''

// Eventos que já terminaram e ninguém fechou
export function usePendentes() {
  return useDados(() => supabase.from('jobs')
    .select('id,titulo,inicio,fim,cliente_id,clientes!jobs_cliente_id_fkey(nome)')
    .lt('fim', new Date().toISOString()).eq('status', 'confirmado').neq('tipo', 'pessoal')
    .is('fechado_em', null).order('fim', { ascending: false }).limit(30), ['jobs', 'clientes']).dados || []
}

// Aviso no início: os eventos esperando fechamento
export function AvisoFechamento({ onAbrir }) {
  const { gestao } = useSessao()
  const pend = usePendentes()
  if (!gestao || !pend.length) return null
  return <div className="card fechar-aviso">
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
      <span className="tag-pt" style={{ background: '#0E7A5F' }}>💰 FECHAR O EVENTO</span>
      <b>{pend.length === 1 ? '1 evento terminou e ainda não foi fechado' : `${pend.length} eventos terminaram e ainda não foram fechados`}</b>
    </div>
    <div className="sub" style={{ marginBottom: 8 }}>Dois minutos por evento: quanto entrou, quanto saiu. É o que faz o resultado por evento existir.</div>
    {pend.slice(0, 5).map((j) => <div key={j.id} className="fechar-linha">
      <div style={{ flex: 1, minWidth: 160 }}><b>{j.titulo}</b><div className="sub">{dia(j.fim)}{j.clientes?.nome ? ' · ' + j.clientes.nome : ''}</div></div>
      <button type="button" className="btn peq" onClick={() => onAbrir(j)}>Fechar</button>
    </div>)}
    {pend.length > 5 && <div className="sub">e mais {pend.length - 5}…</div>}
  </div>
}

export default function FecharEvento({ job, onFechar }) {
  const { perfil } = useSessao()
  const aliq = useAliquota()
  const verbas = useDados(() => supabase.from('verbas').select('*').eq('job_id', job.id), ['verbas'], [job.id]).dados || []
  const pagos = useDados(() => supabase.from('fornecedor_pagamentos').select('id,valor,imposto_repasse,demanda_id,status').eq('job_id', job.id), ['fornecedor_pagamentos'], [job.id]).dados || []
  const vagas = useDados(() => supabase.from('demandas').select('*').eq('job_id', job.id).neq('status', 'cancelado'), ['demandas'], [job.id]).dados || []
  const fornecedores = useFornecedores()
  const pessoas = usePessoas()
  const quem = (v) => fornecedores.find((f) => f.id === v.fornecedor_id)?.nome || pessoas.find((p) => p.id === v.perfil_id)?.nome || v.funcao

  const jaTemEntrada = verbas.length > 0
  const [cobrou, setCobrou] = useState(true)
  const [e, setE] = useState({ pagador: job.clientes?.nome || '', valor_nota: '', retido: '', recebido_em: new Date().toISOString().slice(0, 10), descricao: '' })
  const [linhas, setLinhas] = useState(null)
  const [desp, setDesp] = useState(false)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  // vagas escaladas que ainda não viraram pagamento
  const aPagar = vagas.filter((v) => (v.fornecedor_id || v.perfil_id) && !pagos.some((p) => p.demanda_id === v.id))
  const estado = linhas || Object.fromEntries(aPagar.map((v) => [v.id, { on: true, valor: v.valor ?? '', status: 'pago' }]))
  const mexer = (id, k, val) => setLinhas({ ...estado, [id]: { ...estado[id], [k]: val } })

  const entrou = jaTemEntrada ? verbas.reduce((s, v) => s + Number(v.valor_nota || v.valor), 0) : (cobrou ? num(e.valor_nota) : 0)
  const jaGasto = pagos.reduce((s, p) => s + Number(p.valor) + Number(p.imposto_repasse || 0), 0)
  const novoGasto = aPagar.reduce((s, v) => s + (estado[v.id]?.on ? num(estado[v.id].valor) : 0), 0)
  const imposto = entrou * aliq / 100
  const resultado = entrou - jaGasto - novoGasto - imposto

  async function fechar(semMovimento) {
    setErro(''); setSalvando(true)
    try {
      if (!semMovimento) {
        if (cobrou && !jaTemEntrada && num(e.valor_nota) > 0) {
          if (!e.pagador.trim()) { setErro('Escreva quem pagou.'); setSalvando(false); return }
          const r = await supabase.from('verbas').insert({
            job_id: job.id, cliente_id: job.cliente_id || null, pagador: e.pagador.trim(),
            valor_nota: num(e.valor_nota), retido: num(e.retido), valor: num(e.valor_nota) - num(e.retido),
            recebido_em: e.recebido_em, descricao: e.descricao.trim() || job.titulo, encerrada: true,
          })
          if (r.error) throw r.error
        }
        for (const v of aPagar) {
          const l = estado[v.id]
          if (!l?.on || num(l.valor) <= 0) continue
          const r = await supabase.from('fornecedor_pagamentos').insert({
            job_id: job.id, demanda_id: v.id, fornecedor_id: v.fornecedor_id || null, pago_por: v.perfil_id || null,
            valor: num(l.valor), funcao: v.funcao, referente: `${v.funcao} · ${job.titulo}`, categoria: 'Serviço de terceiro',
            pago_em: new Date().toISOString().slice(0, 10), forma: 'Pix',
            origem: v.perfil_id ? 'Conta pessoal de quem pagou (reembolsar)' : 'Conta da Solaira',
            status: l.status, quando: new Date().toISOString(),
          })
          if (r.error) throw r.error
          await supabase.from('demandas').update({ valor: num(l.valor) }).eq('id', v.id)
        }
      }
      const r = await supabase.from('jobs').update({ fechado_em: new Date().toISOString(), fechado_por: perfil?.id || null, sem_movimento: !!semMovimento }).eq('id', job.id)
      if (r.error) throw r.error
      onFechar()
    } catch (err) { setErro(err.message || 'Não deu para fechar.'); setSalvando(false) }
  }

  return <div className="modal-fundo" onClick={onFechar}>
    <div className="modal" style={{ width: 'min(680px, 100%)' }} onClick={(ev) => ev.stopPropagation()}>
      <h2>Fechar o evento</h2>
      <div className="sub" style={{ marginTop: -6 }}>{job.titulo} · {dia(job.fim)}</div>

      <div className="fechar-passo">
        <div className="rotulo">1 · ENTROU</div>
        {jaTemEntrada ? <div className="sub">Já lançado: {verbas.map((v) => `${v.pagador} ${brl(v.valor_nota || v.valor)}`).join(' · ')}</div> : <>
          <div className="pedido-opcoes">
            <button type="button" className={'btn peq ' + (cobrou ? '' : 'sec')} onClick={() => setCobrou(true)}>Teve cobrança</button>
            <button type="button" className={'btn peq ' + (!cobrou ? '' : 'sec')} onClick={() => setCobrou(false)}>Não cobramos nada</button>
          </div>
          {cobrou && <div className="form" style={{ marginTop: 8 }}>
            <label className="campo">Quem pagou<input value={e.pagador} onChange={(x) => setE({ ...e, pagador: x.target.value })} placeholder="Cliente ou empresa" /></label>
            <label className="campo">Valor da nota<input inputMode="decimal" value={e.valor_nota} onChange={(x) => setE({ ...e, valor_nota: x.target.value })} placeholder="0,00" /></label>
            <label className="campo">Retido na fonte<input inputMode="decimal" value={e.retido} onChange={(x) => setE({ ...e, retido: x.target.value })} placeholder="0,00" /></label>
            <label className="campo">Recebido em<input type="date" value={e.recebido_em} onChange={(x) => setE({ ...e, recebido_em: x.target.value })} /></label>
            {num(e.retido) > 0 && <div className="sub" style={{ gridColumn: '1 / -1' }}>Cai na conta: <b>{brl(num(e.valor_nota) - num(e.retido))}</b></div>}
          </div>}
        </>}
      </div>

      <div className="fechar-passo">
        <div className="rotulo">2 · SAIU</div>
        {!!pagos.length && <div className="sub" style={{ marginBottom: 6 }}>Já lançado: {pagos.length} despesa(s), {brl(jaGasto)}</div>}
        {!aPagar.length && !pagos.length && <div className="sub">Nenhuma despesa ligada a este evento ainda.</div>}
        {!!aPagar.length && <>
          <div className="sub" style={{ marginBottom: 6 }}>Quem você escalou. Confira o valor e marque se já pagou.</div>
          {aPagar.map((v) => <div key={v.id} className="fechar-vaga">
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1, minWidth: 170 }}>
              <input type="checkbox" checked={!!estado[v.id]?.on} onChange={(x) => mexer(v.id, 'on', x.target.checked)} />
              <span><b>{quem(v)}</b><span className="sub"> · {v.funcao}</span></span>
            </label>
            <input className="demanda-valor" inputMode="decimal" value={estado[v.id]?.valor ?? ''} onChange={(x) => mexer(v.id, 'valor', x.target.value)} placeholder="R$" aria-label={'Valor de ' + quem(v)} />
            <select value={estado[v.id]?.status || 'pago'} onChange={(x) => mexer(v.id, 'status', x.target.value)} aria-label={'Situação de ' + quem(v)}>
              <option value="pago">Já paguei</option>
              <option value="a_pagar">A pagar</option>
            </select>
          </div>)}
        </>}
        <button type="button" className="btn sec peq" style={{ marginTop: 8 }} onClick={() => setDesp(true)}>+ Outra despesa</button>
      </div>

      <div className="fechar-passo fechar-resultado">
        <div className="rotulo">3 · RESULTADO</div>
        <div className="sub">entrou {brl(entrou)} · saiu {brl(jaGasto + novoGasto)}{aliq ? ` · imposto ${brl(imposto)} (${String(aliq).replace('.', ',')}%)` : ''}</div>
        <b style={{ fontSize: 26, color: resultado < 0 ? '#D92D20' : '#0E7A5F' }}>{resultado < 0 ? '− ' + brl(-resultado) : brl(resultado)}</b>
      </div>

      {erro && <div className="erro">{erro}</div>}
      <div className="acoes">
        <button type="button" className="btn sec" onClick={onFechar}>Depois</button>
        <button type="button" className="btn sec" disabled={salvando} onClick={() => fechar(true)}>Não teve movimento</button>
        <button type="button" className="btn" disabled={salvando} onClick={() => fechar(false)}>{salvando ? 'Salvando…' : '✓ Fechar o evento'}</button>
      </div>
      {desp && <DespesaModal inicial={{ job_id: job.id }} onFechar={() => setDesp(false)} />}
    </div>
  </div>
}
